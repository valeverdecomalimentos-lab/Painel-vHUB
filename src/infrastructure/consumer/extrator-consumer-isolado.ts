/* eslint-disable max-lines-per-function, @typescript-eslint/no-confusing-void-expression, @typescript-eslint/no-unused-expressions -- Processo externo limitado. */
import { spawn } from 'node:child_process';
import {
  criarConsultaInventarioSchemaConsumer,
  lerInventarioSchemaConsumer,
  validarCompatibilidadeSchemaConsumer,
  type GrupoConsumer,
  type TabelaSchemaConsumer,
} from './contrato-schema-consumer';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import { criarConsultaConsumer, lerSaidaIsql } from './leitor-saida-isql';

const LIMITE_SAIDA_BYTES = 16 * 1024 * 1024;
const TEMPO_EXTRACAO_MS = 2 * 60 * 1_000;

type ValorConsumer = boolean | number | string | null;
export type ExtracaoConsumer = Readonly<{
  grupos: Readonly<
    Partial<Record<GrupoConsumer, readonly Readonly<Record<string, ValorConsumer>>[]>>
  >;
  schema: readonly TabelaSchemaConsumer[];
}>;
type ExecutarIsql = (
  entrada: Readonly<{
    ambiente?: NodeJS.ProcessEnv;
    consulta: string;
    destino: string;
    isql: string;
    sinal: AbortSignal;
  }>,
) => Promise<string>;

export class FalhaExtracaoConsumer extends Error {
  constructor(
    readonly codigo: 'EXTRACAO_CANCELADA' | 'SCHEMA_INCOMPATIVEL' | 'ISQL_FALHOU',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'FalhaExtracaoConsumer';
  }
}

export class ExtratorConsumerIsolado {
  constructor(private readonly executar: ExecutarIsql = executarIsql) {}

  async extrair(
    entrada: Readonly<{
      ambiente?: NodeJS.ProcessEnv;
      destino: string;
      isql: string;
      sinal: AbortSignal;
    }>,
  ): Promise<ExtracaoConsumer> {
    const inventario = await this.executar({
      ...entrada,
      consulta: criarConsultaInventarioSchemaConsumer(),
    });
    const schema = lerInventarioSchemaConsumer(inventario);
    const compatibilidade = validarCompatibilidadeSchemaConsumer(schema);
    if (!compatibilidade.compativel) {
      throw new FalhaExtracaoConsumer(
        'SCHEMA_INCOMPATIVEL',
        `O schema Consumer é incompatível: ${compatibilidade.faltas.join(', ')}.`,
      );
    }
    const grupos = await Promise.all(
      CONSULTAS_GRUPOS_CONSUMER.map(
        async ({ grupo, consulta }) =>
          [
            grupo,
            lerSaidaIsql(
              await this.executar({ ...entrada, consulta: criarConsultaConsumer(consulta) }),
              consulta.campos,
            ),
          ] as const,
      ),
    );
    return { schema, grupos: Object.fromEntries(grupos) };
  }
}

function executarIsql(
  entrada: Readonly<{
    ambiente?: NodeJS.ProcessEnv;
    consulta: string;
    destino: string;
    isql: string;
    sinal: AbortSignal;
  }>,
): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    if (entrada.sinal.aborted)
      return rejeitar(
        new FalhaExtracaoConsumer('EXTRACAO_CANCELADA', 'A extração Consumer foi cancelada.'),
      );
    const filho = spawn(entrada.isql, ['-q', '-ch', 'UTF8', entrada.destino], {
      env: entrada.ambiente,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let bytes = 0;
    let saida = '';
    let erro = '';
    let motivo: FalhaExtracaoConsumer | undefined;
    const encerrar = (falha: FalhaExtracaoConsumer): void => {
      motivo ??= falha;
      filho.kill();
    };
    const coletar = (bloco: Buffer, destino: 'saida' | 'erro'): void => {
      bytes += bloco.length;
      if (bytes > LIMITE_SAIDA_BYTES)
        return encerrar(
          new FalhaExtracaoConsumer(
            'ISQL_FALHOU',
            'A consulta Consumer excedeu o limite de saída.',
          ),
        );
      if (destino === 'saida') saida += bloco.toString('utf8');
      else erro += bloco.toString('utf8');
    };
    const cancelar = (): void =>
      encerrar(
        new FalhaExtracaoConsumer('EXTRACAO_CANCELADA', 'A extração Consumer foi cancelada.'),
      );
    const temporizador = setTimeout(
      () =>
        encerrar(
          new FalhaExtracaoConsumer('ISQL_FALHOU', 'A consulta Consumer excedeu o tempo limite.'),
        ),
      TEMPO_EXTRACAO_MS,
    );
    const concluir = (falha?: Error): void => {
      clearTimeout(temporizador);
      entrada.sinal.removeEventListener('abort', cancelar);
      falha === undefined ? resolver(saida) : rejeitar(falha);
    };
    filho.stdout.on('data', (bloco: Buffer) => coletar(bloco, 'saida'));
    filho.stderr.on('data', (bloco: Buffer) => coletar(bloco, 'erro'));
    filho.once('error', () =>
      concluir(new FalhaExtracaoConsumer('ISQL_FALHOU', 'Não foi possível iniciar o isql.')),
    );
    filho.once('close', (codigo) =>
      concluir(
        motivo ??
          (codigo === 0
            ? undefined
            : new FalhaExtracaoConsumer(
                'ISQL_FALHOU',
                erro ? 'O isql recusou a consulta Consumer.' : 'O isql terminou com falha.',
              )),
      ),
    );
    entrada.sinal.addEventListener('abort', cancelar, { once: true });
    filho.stdin.end(entrada.consulta);
  });
}
