import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MONITOR_CONSUMER_OBTER,
  MONITOR_CONSUMER_SALVAR,
  MONITOR_CONSUMER_VERIFICAR,
} from '@contracts/monitoramento-consumer';
import type { BackupDrive, ResultadoOperacao } from '@contracts/operacoes-integracoes';
import type * as DrivePublico from '@infrastructure/consumer/google-drive-publico';
import { CONSULTAS_GRUPOS_CONSUMER } from '@infrastructure/consumer/consultas-consumer';
import { ProjecaoConsumerSqlite } from '@infrastructure/consumer/projecao-consumer-sqlite';
import { IntegracoesConsumer } from './integracoes-consumer';

const cenario = vi.hoisted(() => ({
  handlers: new Map<string, (evento: unknown, valor?: unknown) => Promise<unknown>>(),
  consultar: vi.fn<(link: string) => Promise<BackupDrive>>(),
  avisar: vi.fn<(campos: Readonly<{ codigo: string }>, mensagem: string) => void>(),
}));
vi.mock('pino', () => ({ default: () => ({ warn: cenario.avisar }) }));
vi.mock('electron', () => ({
  ipcMain: {
    handle: (canal: string, handler: (e: unknown, valor?: unknown) => Promise<unknown>) => {
      cenario.handlers.set(canal, handler);
    },
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (s: string) => Buffer.from(s),
    decryptString: (b: Buffer) => b.toString('utf8'),
  },
}));
vi.mock('@infrastructure/consumer/google-drive-publico', async (importOriginal) => ({
  ...(await importOriginal<typeof DrivePublico>()),
  consultarBackupDrivePublico: cenario.consultar,
}));

let diretorio: string;
let integracoes: IntegracoesConsumer | null;
let lojaAtiva: string;
const notificar = vi.fn<(mensagem: string) => void>();
beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-consumer-main-'));
  lojaAtiva = 'loja-a';
  integracoes = null;
  cenario.handlers.clear();
  cenario.consultar.mockReset();
  cenario.avisar.mockReset();
  notificar.mockReset();
});
afterEach(async () => {
  await integracoes?.encerrar();
  await rm(diretorio, { recursive: true, force: true });
});
function iniciar(): IntegracoesConsumer {
  integracoes = new IntegracoesConsumer(diretorio, {
    lojaAtiva: () => Promise.resolve(lojaAtiva),
    validarAtivo: () => undefined,
    notificar,
    sucesso: <T>(valor: T): ResultadoOperacao<T> => ({ ok: true, valor }),
    falha: <T>(_erro: unknown, codigo: string, mensagem: string): ResultadoOperacao<T> => ({
      ok: false,
      erro: { codigo, mensagem },
    }),
  });
  integracoes.registrar();
  return integracoes;
}
async function invocar(canal: string, valor?: unknown): Promise<unknown> {
  const handler = cenario.handlers.get(canal);
  if (!handler) throw new Error('Canal não registrado.');
  return handler(undefined, valor);
}
async function projetar(backupEmMs: number): Promise<void> {
  const banco = new ProjecaoConsumerSqlite(join(diretorio, 'projecao-consumer.sqlite'));
  const grupos = Object.fromEntries(
    CONSULTAS_GRUPOS_CONSUMER.map(({ grupo }) => [grupo, []]),
  ) as Record<string, Record<string, string | number | boolean | null>[]>;
  grupos['contatos'] = [
    { id: 7, nome: 'Cliente sintético', celular: '5511999999999', saldoAtualContaCorrente: -5 },
  ];
  grupos['pedidos'] = [{ id: 21, clienteId: 7, fechadoEm: '2026-10-10T09:00:00', valorTotal: 23 }];
  grupos['itensPedido'] = [
    {
      id: 31,
      pedidoId: 21,
      produtoId: 11,
      nomeProduto: 'Banana',
      quantidade: 2,
      valorUnitario: 12,
      valorTotal: 23,
    },
  ];
  try {
    await banco.importar({
      lojaId: 'loja-a',
      origem: 'teste',
      checksum: 'a'.repeat(64),
      extraidoEmMs: Date.now(),
      backupEmMs,
      extracao: {
        grupos,
        schema: CONSULTAS_GRUPOS_CONSUMER.map(({ consulta }) => ({
          nome: consulta.tabela,
          colunas: consulta.campos.map((c) => c.coluna),
        })),
      },
    });
  } finally {
    banco.fechar();
  }
}
describe('integração Consumer financeira e monitoramento', () => {
  it('não consulta fonte externa sem configuração e parte com financeiro desabilitado', async () => {
    const consumer = iniciar();
    expect(await invocar(MONITOR_CONSUMER_OBTER)).toMatchObject({
      ok: true,
      valor: { link: null, consultaFinanceiraHabilitada: false, validade: 'data_desconhecida' },
    });
    expect(cenario.consultar).not.toHaveBeenCalled();
    expect(
      await consumer.consultarFinanceiro({
        lojaId: 'loja-a',
        contatoId: '5511999999999',
        tipo: 'saldo',
      }),
    ).toMatchObject({ exigeHumano: true });
  });
  it('consulta projeção real apenas para telefone próprio com autorização e origem atual', async () => {
    await projetar(Date.now());
    const consumer = iniciar();
    await invocar(MONITOR_CONSUMER_SALVAR, { link: null, consultaFinanceiraHabilitada: true });
    const proprio = await consumer.consultarFinanceiro({
      lojaId: 'loja-a',
      contatoId: '5511999999999',
      tipo: 'detalhes',
      compraId: 21,
    });
    expect(proprio.exigeHumano).toBe(false);
    expect(proprio.texto).toContain('Banana');
    expect(proprio.texto).toMatch(/23,00/);
    const alheio = await consumer.consultarFinanceiro({
      lojaId: 'loja-a',
      contatoId: '5511888888888',
      tipo: 'detalhes',
      compraId: 21,
    });
    expect(alheio.exigeHumano).toBe(true);
    expect(alheio.texto).not.toContain('Banana');
    expect(
      await consumer.consultarFinanceiro({
        lojaId: 'loja-a',
        contatoId: '123456789@lid',
        tipo: 'saldo',
      }),
    ).toMatchObject({ exigeHumano: true });
    lojaAtiva = 'loja-b';
    await expect(
      consumer.consultarFinanceiro({ lojaId: 'loja-a', contatoId: '5511999999999', tipo: 'saldo' }),
    ).rejects.toThrow('loja ativa mudou');
  });
  it('bloqueia financeiro vencido mesmo com extração realizada agora', async () => {
    await projetar(Date.now() - 48 * 60 * 60 * 1000 - 1000);
    const consumer = iniciar();
    await invocar(MONITOR_CONSUMER_SALVAR, { link: null, consultaFinanceiraHabilitada: true });
    const resposta = await consumer.consultarFinanceiro({
      lojaId: 'loja-a',
      contatoId: '5511999999999',
      tipo: 'compras',
    });
    expect(resposta.exigeHumano).toBe(true);
    expect(resposta.texto).not.toContain('21');
    expect(await invocar(MONITOR_CONSUMER_OBTER)).toMatchObject({
      ok: true,
      valor: { validade: 'vencido' },
    });
  });
  it('avisa sobre backup sem origem válida e mantém configuração isolada por loja', async () => {
    iniciar();
    await invocar(MONITOR_CONSUMER_OBTER);
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: true,
    });
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: new Date().toISOString(),
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    expect(await invocar(MONITOR_CONSUMER_VERIFICAR)).toMatchObject({
      ok: true,
      valor: { backupRemotoEmMs: null, validade: 'data_desconhecida' },
    });
    expect(notificar).toHaveBeenCalledWith(expect.stringContaining('Atualize o backup'));
    lojaAtiva = 'loja-b';
    expect(await invocar(MONITOR_CONSUMER_OBTER)).toMatchObject({
      ok: true,
      valor: { link: null, consultaFinanceiraHabilitada: false },
    });
  });
  it('mantém o resultado da verificação quando a notificação do sistema falha', async () => {
    iniciar();
    await invocar(MONITOR_CONSUMER_OBTER);
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: false,
    });
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: null,
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    notificar.mockImplementation(() => {
      throw new Error('Notificações indisponíveis.');
    });
    expect(await invocar(MONITOR_CONSUMER_VERIFICAR)).toMatchObject({
      ok: true,
      valor: { erro: null, backupRemotoEmMs: null, validade: 'data_desconhecida' },
    });
    expect(notificar).toHaveBeenCalledOnce();
    expect(cenario.avisar).toHaveBeenCalledExactlyOnceWith(
      { codigo: 'NOTIFICACAO_CONSUMER_INDISPONIVEL' },
      'Não foi possível exibir a notificação Consumer; consulte o estado no painel.',
    );
  });
});
