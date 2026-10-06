/* eslint-disable max-lines-per-function -- Processo externo mantém limite, timeout e cancelamento no mesmo fluxo. */
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import type { CredencialFirebird } from '@contracts/configuracao-consumer';
import type { BackupConsumerLocal } from './snapshot-drive-local';
import { encontrarFerramentasFirebird, type FerramentasFirebird } from './diagnostico-firebird';

const LIMITE_SAIDA_BYTES = 4 * 1024 * 1024;
const TEMPO_RESTAURACAO_MS = 10 * 60 * 1_000;

export class FalhaRestauracaoConsumer extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'FalhaRestauracaoConsumer';
  }
}

type RestauracaoConsumerValidada = Readonly<{
  formato: 'backup-firebird' | 'copia-banco-firebird';
  restauradoEm: string;
}>;

type BancoConsumerIsolado = Readonly<{
  caminhoArquivo: string;
  credencial: CredencialFirebird | undefined;
  destino: string;
  formato: RestauracaoConsumerValidada['formato'];
  ferramentas: FerramentasFirebird;
}>;

type ExecutarProcessoFirebird = (
  comando: string,
  argumentos: readonly string[],
  opcoes: Readonly<{ ambiente?: NodeJS.ProcessEnv; sinal: AbortSignal; tempoLimiteMs: number }>,
) => Promise<void>;

type EntradaRestauracao = Readonly<{
  backup: BackupConsumerLocal;
  alvo: string;
  ferramentas: FerramentasFirebird;
  sinal: AbortSignal;
  credenciais: readonly CredencialFirebird[];
}>;

export class RestauradorConsumerIsolado {
  constructor(
    private readonly executar: ExecutarProcessoFirebird = executarProcessoFirebird,
    private readonly raizTemporaria: string = tmpdir(),
    private readonly agora: () => Date = () => new Date(),
    private readonly localizar: () => FerramentasFirebird | null = () =>
      encontrarFerramentasFirebird(),
  ) {}

  async validar(
    backup: BackupConsumerLocal,
    sinal: AbortSignal,
    credenciais: readonly CredencialFirebird[] = [],
  ): Promise<RestauracaoConsumerValidada> {
    return this.comBancoRestaurado(
      backup,
      sinal,
      (banco) =>
        Promise.resolve({
          formato: banco.formato,
          restauradoEm: this.agora().toISOString(),
        }),
      credenciais,
    );
  }

  async comBancoRestaurado<T>(
    backup: BackupConsumerLocal,
    sinal: AbortSignal,
    usar: (banco: BancoConsumerIsolado) => Promise<T>,
    credenciais: readonly CredencialFirebird[] = [],
  ): Promise<T> {
    validarBackup(backup);
    if (sinal.aborted) throw cancelado();
    const ferramentas = this.localizar();
    if (ferramentas === null) {
      throw new FalhaRestauracaoConsumer(
        'FIREBIRD_AUSENTE',
        'Firebird 4 ou 5 não foi encontrado para restaurar a cópia isolada.',
      );
    }
    const diretorio = await mkdtemp(join(resolve(this.raizTemporaria), 'vhub-consumer-'));
    const banco = join(diretorio, 'consumer-somente-leitura.fdb');
    const alvo = `localhost:${banco}`;
    try {
      const restauracao = await this.restaurar({ backup, credenciais, ferramentas, alvo, sinal });
      return await usar({
        caminhoArquivo: banco,
        credencial: restauracao.credencial,
        destino: alvo,
        formato: restauracao.formato,
        ferramentas,
      });
    } finally {
      await rm(diretorio, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
    }
  }

  private async restaurar({
    backup,
    credenciais,
    ferramentas,
    alvo,
    sinal,
  }: EntradaRestauracao): Promise<
    Readonly<{
      credencial: CredencialFirebird | undefined;
      formato: RestauracaoConsumerValidada['formato'];
    }>
  > {
    const tentativas = credenciais.length === 0 ? [undefined] : credenciais;
    let ultimaFalha: unknown;
    for (const credencial of tentativas) {
      try {
        await this.executar(
          ferramentas.gbak,
          ['-create_database', '-mode', 'read_only', backup.caminhoArquivo, alvo],
          {
            ...(credencial === undefined
              ? {}
              : {
                  ambiente: {
                    ...process.env,
                    ISC_PASSWORD: credencial.senha,
                    ISC_USER: credencial.usuario,
                  },
                }),
            sinal,
            tempoLimiteMs: TEMPO_RESTAURACAO_MS,
          },
        );
        return { credencial, formato: 'backup-firebird' };
      } catch (erro) {
        ultimaFalha = erro;
      }
    }
    throw ultimaFalha;
  }
}

function validarBackup(backup: BackupConsumerLocal): void {
  if (
    !/^[a-f0-9]{64}$/.test(backup.sha256) ||
    backup.tamanhoBytes <= 0 ||
    !Number.isSafeInteger(backup.tamanhoBytes) ||
    basename(backup.caminhoArquivo) !== `${backup.sha256}.backup`
  ) {
    throw new FalhaRestauracaoConsumer('SNAPSHOT_INVALIDO', 'O snapshot Consumer não é válido.');
  }
}

function cancelado(): FalhaRestauracaoConsumer {
  return new FalhaRestauracaoConsumer('RESTAURACAO_CANCELADA', 'A restauração foi cancelada.');
}

function executarProcessoFirebird(
  comando: string,
  argumentos: readonly string[],
  opcoes: Readonly<{ ambiente?: NodeJS.ProcessEnv; sinal: AbortSignal; tempoLimiteMs: number }>,
): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    if (opcoes.sinal.aborted) {
      rejeitar(cancelado());
      return;
    }
    let saidaBytes = 0;
    let finalizado = false;
    let motivo: Error | null = null;
    const filho = spawn(comando, argumentos, {
      env: opcoes.ambiente,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const encerrar = (erro: Error): void => {
      motivo ??= erro;
      filho.kill();
    };
    const coletar = (bloco: Buffer): void => {
      saidaBytes += bloco.length;
      if (saidaBytes > LIMITE_SAIDA_BYTES) {
        encerrar(
          new FalhaRestauracaoConsumer(
            'SAIDA_EXCESSIVA',
            'A restauração excedeu o limite de saída.',
          ),
        );
      }
    };
    const aoCancelar = (): void => {
      encerrar(cancelado());
    };
    const temporizador = setTimeout(() => {
      encerrar(
        new FalhaRestauracaoConsumer(
          'RESTAURACAO_TIMEOUT',
          'A restauração excedeu o tempo limite.',
        ),
      );
    }, opcoes.tempoLimiteMs);
    const concluir = (erro: Error | null): void => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(temporizador);
      opcoes.sinal.removeEventListener('abort', aoCancelar);
      if (erro === null) resolver();
      else rejeitar(erro);
    };
    filho.stdout.on('data', coletar);
    filho.stderr.on('data', coletar);
    filho.once('error', () => {
      concluir(
        new FalhaRestauracaoConsumer(
          'RESTAURACAO_INDISPONIVEL',
          'Não foi possível iniciar a ferramenta de restauração Firebird.',
        ),
      );
    });
    filho.once('close', (codigo) => {
      if (motivo !== null) {
        concluir(motivo);
      } else if (codigo === 0) {
        concluir(null);
      } else {
        concluir(
          new FalhaRestauracaoConsumer(
            'RESTAURACAO_FALHOU',
            'Não foi possível restaurar a cópia isolada do Consumer.',
          ),
        );
      }
    });
    opcoes.sinal.addEventListener('abort', aoCancelar, { once: true });
  });
}
