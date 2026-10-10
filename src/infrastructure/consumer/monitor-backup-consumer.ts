import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { INTERVALO_VERIFICACAO_CONSUMER_MS } from '@domains/consumer/validade-backup-consumer';
import {
  validarConfiguracaoMonitorConsumer,
  type ConfiguracaoMonitorConsumer,
} from '@contracts/monitoramento-consumer';
import type { BackupDrive } from '@contracts/operacoes-integracoes';
import { consultarBackupDrivePublico } from './google-drive-publico';

type RegistroMonitor = ConfiguracaoMonitorConsumer &
  Readonly<{
    verificadoEmMs: number | null;
    backupRemotoEmMs: number | null;
    erro: string | null;
  }>;

export class MonitorBackupConsumer {
  private operacao: Promise<void> = Promise.resolve();
  private readonly cancelamento = new AbortController();

  constructor(
    private readonly diretorio: string,
    private readonly consultar: (link: string, sinal: AbortSignal) => Promise<BackupDrive> = (
      link,
      sinal,
    ) => consultarBackupDrivePublico(link, { sinal }),
    private readonly agora: () => number = Date.now,
  ) {}

  obter(lojaId: string): Promise<RegistroMonitor> {
    return this.serializar(() => this.ler(lojaId));
  }
  salvar(lojaId: string, entrada: ConfiguracaoMonitorConsumer): Promise<RegistroMonitor> {
    return this.serializar(async () => {
      const configuracao = validarConfiguracaoMonitorConsumer(entrada);
      const anterior = await this.ler(lojaId);
      const estado = {
        ...anterior,
        ...configuracao,
        ...(anterior.link === configuracao.link
          ? {}
          : { verificadoEmMs: null, backupRemotoEmMs: null, erro: null }),
      };
      await this.gravar(lojaId, estado);
      return estado;
    });
  }
  verificar(
    lojaId: string,
    forcar = false,
  ): Promise<Readonly<{ estado: RegistroMonitor; consultou: boolean }>> {
    return this.serializar(async () => {
      const anterior = await this.ler(lojaId);
      const agora = this.agora();
      if (
        anterior.link === null ||
        (!forcar &&
          anterior.verificadoEmMs !== null &&
          agora >= anterior.verificadoEmMs &&
          agora - anterior.verificadoEmMs < INTERVALO_VERIFICACAO_CONSUMER_MS)
      )
        return { estado: anterior, consultou: false };
      let estado: RegistroMonitor;
      try {
        const backup = await this.consultar(anterior.link, this.cancelamento.signal);
        const data = backup.horarioBackup;
        const instante = data === null ? NaN : Date.parse(data);
        estado = {
          ...anterior,
          verificadoEmMs: agora,
          backupRemotoEmMs: Number.isSafeInteger(instante) && instante > 0 ? instante : null,
          erro: null,
        };
      } catch {
        if (this.cancelamento.signal.aborted) throw new Error('Monitor Consumer encerrando.');
        estado = {
          ...anterior,
          verificadoEmMs: agora,
          erro: 'Não foi possível verificar o Drive. Confira a conexão e o compartilhamento da pasta.',
        };
      }
      await this.gravar(lojaId, estado);
      return { estado, consultou: true };
    });
  }
  async encerrar(): Promise<void> {
    this.cancelamento.abort();
    await this.operacao;
  }
  private async ler(lojaId: string): Promise<RegistroMonitor> {
    try {
      const valor: unknown = JSON.parse(await readFile(this.caminho(lojaId), 'utf8'));
      if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
        throw new Error('Registro inválido.');
      const campos = valor as Record<string, unknown>;
      const config = validarConfiguracaoMonitorConsumer({
        link: campos['link'],
        consultaFinanceiraHabilitada: campos['consultaFinanceiraHabilitada'],
      });
      return {
        ...config,
        verificadoEmMs: lerInstante(campos['verificadoEmMs']),
        backupRemotoEmMs: lerInstante(campos['backupRemotoEmMs']),
        erro: typeof campos['erro'] === 'string' ? campos['erro'].slice(0, 240) : null,
      };
    } catch (erro) {
      if (typeof erro === 'object' && erro !== null && 'code' in erro && erro.code === 'ENOENT')
        return {
          link: null,
          consultaFinanceiraHabilitada: false,
          verificadoEmMs: null,
          backupRemotoEmMs: null,
          erro: null,
        };
      throw new Error('Não foi possível carregar a fonte Consumer salva.');
    }
  }
  private async gravar(lojaId: string, estado: RegistroMonitor): Promise<void> {
    await mkdir(this.diretorio, { recursive: true });
    const caminho = this.caminho(lojaId);
    const temporario = `${caminho}.tmp`;
    await writeFile(temporario, JSON.stringify(estado), { encoding: 'utf8', mode: 0o600 });
    await rename(temporario, caminho);
  }
  private caminho(lojaId: string): string {
    if (!lojaId.trim() || lojaId.length > 160) throw new Error('Loja inválida.');
    return join(this.diretorio, createHash('sha256').update(lojaId).digest('hex') + '.json');
  }
  private serializar<T>(tarefa: () => Promise<T>): Promise<T> {
    if (this.cancelamento.signal.aborted)
      return Promise.reject(new Error('Monitor Consumer encerrado.'));
    const resultado = this.operacao.then(tarefa);
    this.operacao = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }
}

function lerInstante(valor: unknown): number | null {
  if (valor === null) return null;
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0)
    throw new Error('Data inválida.');
  return valor;
}
