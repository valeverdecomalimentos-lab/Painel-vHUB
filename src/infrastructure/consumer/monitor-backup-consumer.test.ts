import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackupDrive } from '@contracts/operacoes-integracoes';
import { INTERVALO_VERIFICACAO_CONSUMER_MS } from '@domains/consumer/validade-backup-consumer';
import { MonitorBackupConsumer } from './monitor-backup-consumer';

const LINK = 'https://drive.google.com/drive/folders/pasta-teste-12345';
const CONFIG = { link: LINK, consultaFinanceiraHabilitada: true };
const BACKUP: BackupDrive = {
  origem: 'pasta',
  tamanhoBytes: 1024,
  urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
  nomeArquivo: 'Bkp20261010090000.fbconsumer',
  horarioBackup: '2026-10-10T12:00:00.000Z',
  alteradoEm: '2026-10-10T14:00:00.000Z',
};
let diretorio: string;
let agora: number;
const consultar = vi.fn<(link: string, sinal: AbortSignal) => Promise<BackupDrive>>();

beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-monitor-consumer-'));
  agora = Date.UTC(2026, 9, 10, 14);
  consultar.mockReset().mockResolvedValue(BACKUP);
});
afterEach(async () => {
  await rm(diretorio, { recursive: true, force: true });
});
function criar() {
  return new MonitorBackupConsumer(diretorio, consultar, () => agora);
}

describe('monitor diário persistido Consumer', () => {
  it('não usa upload como origem e rejeita arquivo direto para acompanhamento diário', async () => {
    const monitor = criar();
    await expect(
      monitor.salvar('loja-a', {
        ...CONFIG,
        link: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
      }),
    ).rejects.toThrow('pasta do Drive');
    await monitor.salvar('loja-a', CONFIG);
    consultar.mockResolvedValue({ ...BACKUP, horarioBackup: null });
    expect((await monitor.verificar('loja-a')).estado.backupRemotoEmMs).toBeNull();
    await monitor.encerrar();
  });
  it('não faz rede antes de salvar uma fonte e inicia com financeiro desabilitado', async () => {
    const monitor = criar();
    expect(await monitor.verificar('loja-a')).toMatchObject({
      consultou: false,
      estado: { consultaFinanceiraHabilitada: false, link: null },
    });
    expect(consultar).not.toHaveBeenCalled();
    await monitor.encerrar();
  });
  it('mantém a agenda de 24 horas após reiniciar e usa a data do backup, não do upload', async () => {
    const monitor = criar();
    await monitor.salvar('loja-a', CONFIG);
    expect(await monitor.verificar('loja-a')).toMatchObject({
      consultou: true,
      estado: { backupRemotoEmMs: Date.parse(BACKUP.horarioBackup ?? '') },
    });
    await monitor.encerrar();
    const reaberto = criar();
    agora += INTERVALO_VERIFICACAO_CONSUMER_MS - 1;
    expect((await reaberto.verificar('loja-a')).consultou).toBe(false);
    agora += 1;
    expect((await reaberto.verificar('loja-a')).consultou).toBe(true);
    expect(consultar).toHaveBeenCalledTimes(2);
    await reaberto.encerrar();
  });
  it('isola lojas e limpa a verificação anterior quando a pasta muda', async () => {
    const monitor = criar();
    await monitor.salvar('loja-a', CONFIG);
    await monitor.verificar('loja-a');
    expect(await monitor.obter('loja-b')).toMatchObject({ link: null, verificadoEmMs: null });
    expect(await monitor.salvar('loja-a', { ...CONFIG, link: LINK + 'nova' })).toMatchObject({
      verificadoEmMs: null,
      backupRemotoEmMs: null,
    });
    await monitor.encerrar();
  });
  it('preserva o último dado remoto em falha sem renovar sua data e permite verificação manual', async () => {
    const monitor = criar();
    await monitor.salvar('loja-a', CONFIG);
    await monitor.verificar('loja-a');
    consultar.mockRejectedValue(new Error('segredo não pode vazar'));
    agora += 1;
    const falha = await monitor.verificar('loja-a', true);
    expect(falha.estado).toMatchObject({
      backupRemotoEmMs: Date.parse(BACKUP.horarioBackup ?? ''),
      verificadoEmMs: agora,
      erro: expect.stringContaining('Não foi possível'),
    });
    expect(JSON.stringify(falha)).not.toContain('segredo');
    expect((await monitor.verificar('loja-a')).consultou).toBe(false);
    await monitor.encerrar();
  });
  it('bloqueia registro corrompido sem sobrescrevê-lo com configuração default', async () => {
    const monitor = criar();
    await monitor.salvar('loja-a', CONFIG);
    const [arquivo] = await readdir(diretorio);
    await writeFile(join(diretorio, arquivo ?? ''), '{inválido');
    await expect(monitor.obter('loja-a')).rejects.toThrow('carregar a fonte');
    await expect(monitor.salvar('loja-a', CONFIG)).rejects.toThrow('carregar a fonte');
    expect(consultar).not.toHaveBeenCalled();
    await monitor.encerrar();
  });
  it('aborta a verificação em curso e não permite operações depois de encerrar', async () => {
    const monitor = criar();
    await monitor.salvar('loja-a', CONFIG);
    consultar.mockImplementation(
      (_link, sinal) =>
        new Promise((_resolve, reject) => {
          sinal.addEventListener(
            'abort',
            () => {
              reject(new Error('abortado'));
            },
            { once: true },
          );
        }),
    );
    const verificacao = monitor.verificar('loja-a');
    const rejeicao = expect(verificacao).rejects.toThrow('encerrando');
    await vi.waitFor(() => {
      expect(consultar).toHaveBeenCalledOnce();
    });
    await monitor.encerrar();
    await rejeicao;
    await expect(monitor.obter('loja-a')).rejects.toThrow('encerrado');
  });
});
