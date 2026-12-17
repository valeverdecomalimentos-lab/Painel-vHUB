import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MONITOR_CONSUMER_OBTER,
  MONITOR_CONSUMER_SALVAR,
  MONITOR_CONSUMER_VERIFICAR,
} from '@contracts/monitoramento-consumer';
import {
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  type BackupDrive,
  type ResultadoOperacao,
} from '@contracts/operacoes-integracoes';
import { CONSUMER_CREDENCIAL_SALVAR_CHANNEL } from '@contracts/configuracao-consumer';
import {
  CONSUMER_PARCEIRO_ESTADO,
  CONSUMER_PARCEIRO_EMITIR,
  CONSUMER_PARCEIRO_SERVICO_INICIAR,
} from '@contracts/configuracao-parceiro-consumer';
import { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import type * as DrivePublico from '@infrastructure/consumer/google-drive-publico';
import { CONSULTAS_GRUPOS_CONSUMER } from '@infrastructure/consumer/consultas-consumer';
import { MonitorBackupConsumer } from '@infrastructure/consumer/monitor-backup-consumer';
import { ProjecaoConsumerSqlite } from '@infrastructure/consumer/projecao-consumer-sqlite';
import { RestauradorConsumerIsolado } from '@infrastructure/consumer/restaurador-consumer-isolado';
import { SnapshotDriveLocal } from '@infrastructure/consumer/snapshot-drive-local';
import { CofreCredenciaisConsumer } from '@infrastructure/configuracao';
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

it('emite token do parceiro uma vez por loja e persiste somente o verificador', async () => {
  iniciar();
  const estadoInicial = (await cenario.handlers.get(CONSUMER_PARCEIRO_ESTADO)?.(
    undefined,
  )) as ResultadoOperacao<{ configurada: boolean }>;
  expect(estadoInicial).toMatchObject({ ok: true, valor: { configurada: false } });
  expect(await cenario.handlers.get(CONSUMER_PARCEIRO_SERVICO_INICIAR)?.(undefined)).toMatchObject({
    ok: false,
    erro: { mensagem: expect.stringContaining('Confira o token') },
  });
  const emitido = (await cenario.handlers.get(CONSUMER_PARCEIRO_EMITIR)?.(
    undefined,
  )) as ResultadoOperacao<{ token: string }>;
  expect(emitido).toMatchObject({
    ok: true,
    valor: { token: expect.stringMatching(/^[0-9a-f]{32}\.[0-9a-f]{64}$/u) },
  });
  if (!emitido.ok) throw new Error('Emissão recusada.');
  expect(await cenario.handlers.get(CONSUMER_PARCEIRO_EMITIR)?.(undefined)).toMatchObject({
    ok: false,
  });
  lojaAtiva = 'loja-b';
  expect(await cenario.handlers.get(CONSUMER_PARCEIRO_ESTADO)?.(undefined)).toMatchObject({
    ok: true,
    valor: { configurada: false },
  });
  const outro = (await cenario.handlers.get(CONSUMER_PARCEIRO_EMITIR)?.(
    undefined,
  )) as ResultadoOperacao<{ token: string }>;
  expect(outro).toMatchObject({ ok: true });
  if (!outro.ok) throw new Error('Emissão da segunda loja recusada.');
  const banco = await readFile(join(diretorio, 'parceiro-consumer.sqlite'));
  expect(banco.includes(emitido.valor.token)).toBe(false);
  expect(banco.includes(outro.valor.token)).toBe(false);
  const reaberto = new CredencialParceiroConsumerSqlite(
    join(diretorio, 'parceiro-consumer.sqlite'),
  );
  try {
    expect(await reaberto.resolver(emitido.valor.token)).toBe('loja-a');
    expect(await reaberto.resolver(outro.valor.token)).toBe('loja-b');
  } finally {
    await reaberto.encerrar();
  }
});
function simularImportacao(): void {
  vi.spyOn(SnapshotDriveLocal.prototype, 'sincronizar').mockResolvedValue({
    backupEm: null,
    armazenadoEm: '2026-10-19T10:00:01.000Z',
    nomeArquivo: 'backup.fbk',
    sha256: 'b'.repeat(64),
    situacao: 'novo',
    tamanhoBytes: 10,
  });
  vi.spyOn(SnapshotDriveLocal.prototype, 'obterMaisRecente').mockResolvedValue({
    backupEm: null,
    caminhoArquivo: join(diretorio, 'backup.fbk'),
    nomeArquivo: 'backup.fbk',
    sha256: 'b'.repeat(64),
    tamanhoBytes: 10,
  });
  vi.spyOn(RestauradorConsumerIsolado.prototype, 'comBancoRestaurado').mockResolvedValue({
    grupos: {},
    schema: [],
  });
  vi.spyOn(ProjecaoConsumerSqlite.prototype, 'importar').mockResolvedValue({
    contatosComplementados: 0,
    idempotente: false,
    snapshot: { id: 1, checksum: 'b'.repeat(64), importadoEmMs: Date.now() },
  } as never);
}
async function invocar(canal: string, valor?: unknown): Promise<unknown> {
  const handler = cenario.handlers.get(canal);
  if (!handler) throw new Error('Canal não registrado.');
  return handler(undefined, valor);
}
async function projetar(backupEmMs: number, telefoneDuplicado = false): Promise<void> {
  const banco = new ProjecaoConsumerSqlite(join(diretorio, 'projecao-consumer.sqlite'));
  const grupos = Object.fromEntries(
    CONSULTAS_GRUPOS_CONSUMER.map(({ grupo }) => [grupo, []]),
  ) as Record<string, Record<string, string | number | boolean | null>[]>;
  grupos['contatos'] = [
    { id: 7, nome: 'Cliente sintético', celular: '5511999999999', saldoAtualContaCorrente: -5 },
    ...(telefoneDuplicado
      ? [{ id: 8, nome: 'Outro cadastro sintético', telefonePrincipal: '5511999999999' }]
      : []),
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
  it('usa a credencial protegida ao validar a restauração isolada', async () => {
    const cofre = new CofreCredenciaisConsumer(
      join(diretorio, 'segredos', 'credenciais-consumer.v1.json'),
    );
    await cofre.salvar('loja-a', {
      principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
      fallback: null,
    });
    vi.spyOn(SnapshotDriveLocal.prototype, 'obterMaisRecente').mockResolvedValue({
      backupEm: '2026-10-19T10:00:00.000Z',
      caminhoArquivo: join(diretorio, 'consumer.fbk'),
      nomeArquivo: 'consumer.fbk',
      sha256: 'b'.repeat(64),
      tamanhoBytes: 10,
    });
    const validar = vi.spyOn(RestauradorConsumerIsolado.prototype, 'validar').mockResolvedValue({
      formato: 'backup-firebird',
      restauradoEm: '2026-10-19T10:00:00.000Z',
    });
    iniciar();

    expect(await invocar(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL)).toMatchObject({ ok: true });
    expect(validar).toHaveBeenCalledWith(expect.any(Object), expect.any(AbortSignal), [
      { usuario: 'SYSDBA', senha: 'senha-de-teste' },
    ]);
  });

  it('backup vigente com telefone em dois cadastros bloqueia por identidade sem dizer que a base está vencida', async () => {
    await projetar(Date.now(), true);
    const consumer = iniciar();
    await invocar(MONITOR_CONSUMER_SALVAR, { link: null, consultaFinanceiraHabilitada: true });
    for (const tipo of ['saldo', 'compras'] as const) {
      const resposta = await consumer.consultarFinanceiro({
        lojaId: 'loja-a',
        contatoId: '5511999999999',
        tipo,
      });
      expect(resposta.exigeHumano).toBe(true);
      expect(resposta.texto).toContain('uma única conta vinculada');
      expect(resposta.texto).not.toMatch(/recentes|atualizadas|R\$|Banana|Cliente sintético/);
    }
    expect(await invocar(MONITOR_CONSUMER_OBTER)).toMatchObject({
      ok: true,
      valor: { validade: 'vigente' },
    });
  });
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
  it('importa com a credencial padrão ao salvar a pasta e prioriza a credencial personalizada', async () => {
    const sincronizar = vi.spyOn(SnapshotDriveLocal.prototype, 'sincronizar').mockResolvedValue({
      backupEm: '2026-10-19T10:00:00.000Z',
      armazenadoEm: '2026-10-19T10:00:01.000Z',
      nomeArquivo: 'consumer-20261019.fbk',
      sha256: 'b'.repeat(64),
      situacao: 'novo',
      tamanhoBytes: 10,
    });
    vi.spyOn(SnapshotDriveLocal.prototype, 'obterMaisRecente').mockResolvedValue({
      backupEm: '2026-10-19T10:00:00.000Z',
      caminhoArquivo: join(diretorio, 'consumer-20261019.fbk'),
      nomeArquivo: 'consumer-20261019.fbk',
      sha256: 'b'.repeat(64),
      tamanhoBytes: 10,
    });
    const restaurar = vi
      .spyOn(RestauradorConsumerIsolado.prototype, 'comBancoRestaurado')
      .mockResolvedValue({ grupos: {}, schema: [] });
    vi.spyOn(ProjecaoConsumerSqlite.prototype, 'importar').mockResolvedValue({
      contatosComplementados: 0,
      idempotente: false,
      snapshot: { id: 1, checksum: 'b'.repeat(64), importadoEmMs: Date.now() },
    } as never);
    iniciar();
    expect(
      await invocar(MONITOR_CONSUMER_SALVAR, {
        link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
        consultaFinanceiraHabilitada: false,
      }),
    ).toMatchObject({ ok: true });
    expect(sincronizar).toHaveBeenCalledOnce();
    expect(restaurar).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(AbortSignal),
      expect.any(Function),
      [{ usuario: 'SYSDBA', senha: 'masterkey' }],
    );
    const cofre = new CofreCredenciaisConsumer(
      join(diretorio, 'segredos', 'credenciais-consumer.v1.json'),
    );
    expect((await cofre.consultarEstado('loja-a')).principalConfigurada).toBe(false);
    expect(
      await invocar(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, {
        principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
        fallback: null,
      }),
    ).toMatchObject({ ok: true });
    expect(sincronizar).toHaveBeenCalledTimes(2);
    expect(restaurar).toHaveBeenCalledTimes(2);
    expect(restaurar).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.any(AbortSignal),
      expect.any(Function),
      [{ usuario: 'SYSDBA', senha: 'senha-de-teste' }],
    );
    let liberarDownload: (() => void) | undefined;
    sincronizar.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          liberarDownload = () => {
            resolver({
              backupEm: '2026-10-19T10:00:00.000Z',
              armazenadoEm: '2026-10-19T10:00:01.000Z',
              nomeArquivo: 'consumer-20261019.fbk',
              sha256: 'b'.repeat(64),
              situacao: 'duplicado',
              tamanhoBytes: 10,
            });
          };
        }),
    );
    const salvarPasta = invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: false,
    });
    await vi.waitFor(() => {
      expect(liberarDownload).toBeTypeOf('function');
    });
    const salvarCredencial = invocar(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, {
      principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
      fallback: null,
    });
    liberarDownload?.();
    expect(await Promise.all([salvarPasta, salvarCredencial])).toMatchObject([
      { ok: true },
      { ok: true },
    ]);
  });
  it('informa que a credencial foi salva quando o download falha', async () => {
    vi.spyOn(SnapshotDriveLocal.prototype, 'sincronizar').mockRejectedValue(new Error('sem rede'));
    iniciar();
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: false,
    });
    expect(
      await invocar(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, {
        principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
        fallback: null,
      }),
    ).toMatchObject({
      ok: false,
      erro: { mensagem: expect.stringContaining('Credencial salva, mas a importação falhou') },
    });
    const cofre = new CofreCredenciaisConsumer(
      join(diretorio, 'segredos', 'credenciais-consumer.v1.json'),
    );
    expect(await cofre.obter('loja-a')).toEqual([{ usuario: 'SYSDBA', senha: 'senha-de-teste' }]);
  });
  it('pede credencial personalizada quando a padrão falha e importa após salvá-la', async () => {
    simularImportacao();
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: null,
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    const restaurar = vi
      .spyOn(RestauradorConsumerIsolado.prototype, 'comBancoRestaurado')
      .mockRejectedValueOnce(new Error('credencial inválida'))
      .mockResolvedValue({ grupos: {}, schema: [] });
    iniciar();
    expect(
      await invocar(MONITOR_CONSUMER_SALVAR, {
        link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
        consultaFinanceiraHabilitada: false,
      }),
    ).toMatchObject({
      ok: false,
      erro: { mensagem: expect.stringContaining('credencial personalizada') },
    });
    expect(
      await invocar(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, {
        principal: { usuario: 'SYSDBA', senha: 'senha-da-loja' },
        fallback: null,
      }),
    ).toMatchObject({ ok: true });
    expect(restaurar).toHaveBeenNthCalledWith(
      1,
      expect.any(Object),
      expect.any(AbortSignal),
      expect.any(Function),
      [{ usuario: 'SYSDBA', senha: 'masterkey' }],
    );
    expect(restaurar).toHaveBeenNthCalledWith(
      2,
      expect.any(Object),
      expect.any(AbortSignal),
      expect.any(Function),
      [{ usuario: 'SYSDBA', senha: 'senha-da-loja' }],
    );
  });
  it('na abertura baixa e importa a fonte já configurada com credencial protegida', async () => {
    const monitor = new MonitorBackupConsumer(join(diretorio, 'configuracao', 'fontes-consumer'));
    await monitor.salvar('loja-a', {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: true,
    });
    await monitor.encerrar();
    const cofre = new CofreCredenciaisConsumer(
      join(diretorio, 'segredos', 'credenciais-consumer.v1.json'),
    );
    await cofre.salvar('loja-a', {
      principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
      fallback: null,
    });
    const sincronizar = vi.spyOn(SnapshotDriveLocal.prototype, 'sincronizar').mockResolvedValue({
      backupEm: '2026-10-19T10:00:00.000Z',
      armazenadoEm: '2026-10-19T10:00:01.000Z',
      nomeArquivo: 'consumer-20261019.fbk',
      sha256: 'b'.repeat(64),
      situacao: 'novo',
      tamanhoBytes: 10,
    });
    vi.spyOn(SnapshotDriveLocal.prototype, 'obterMaisRecente').mockResolvedValue({
      backupEm: '2026-10-19T10:00:00.000Z',
      caminhoArquivo: join(diretorio, 'consumer-20261019.fbk'),
      nomeArquivo: 'consumer-20261019.fbk',
      sha256: 'b'.repeat(64),
      tamanhoBytes: 10,
    });
    const restaurar = vi
      .spyOn(RestauradorConsumerIsolado.prototype, 'comBancoRestaurado')
      .mockResolvedValue({ grupos: {}, schema: [] });
    const importar = vi.spyOn(ProjecaoConsumerSqlite.prototype, 'importar').mockResolvedValue({
      contatosComplementados: 0,
      idempotente: false,
      snapshot: { id: 1, checksum: 'b'.repeat(64), importadoEmMs: Date.now() },
    } as never);
    iniciar();
    await vi.waitFor(() => {
      expect(sincronizar).toHaveBeenCalledWith(
        'loja-a',
        'https://drive.google.com/drive/folders/pasta-teste-12345',
      );
    });
    expect(restaurar).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(AbortSignal),
      expect.any(Function),
      [{ usuario: 'SYSDBA', senha: 'senha-de-teste' }],
    );
    expect(importar).toHaveBeenCalledWith(
      expect.objectContaining({ lojaId: 'loja-a', origem: 'snapshot-drive-local' }),
    );
  });
  it('abandona a atualização da abertura quando a loja muda durante o download', async () => {
    const monitor = new MonitorBackupConsumer(join(diretorio, 'configuracao', 'fontes-consumer'));
    const link = 'https://drive.google.com/drive/folders/pasta-teste-12345';
    await monitor.salvar('loja-a', { link, consultaFinanceiraHabilitada: true });
    await monitor.encerrar();
    const cofre = new CofreCredenciaisConsumer(
      join(diretorio, 'segredos', 'credenciais-consumer.v1.json'),
    );
    await cofre.salvar('loja-a', {
      principal: { usuario: 'SYSDBA', senha: 'senha-de-teste' },
      fallback: null,
    });
    vi.spyOn(SnapshotDriveLocal.prototype, 'sincronizar').mockImplementation(() => {
      lojaAtiva = 'loja-b';
      return Promise.resolve({
        backupEm: '2026-10-19T10:00:00.000Z',
        armazenadoEm: '2026-10-19T10:00:01.000Z',
        nomeArquivo: 'consumer-20261019.fbk',
        sha256: 'c'.repeat(64),
        situacao: 'novo',
        tamanhoBytes: 10,
      });
    });
    const restaurar = vi.spyOn(RestauradorConsumerIsolado.prototype, 'comBancoRestaurado');
    iniciar();
    await vi.waitFor(() => {
      expect(notificar).toHaveBeenCalledWith(
        expect.stringContaining('última base válida foi mantida'),
      );
    });
    expect(restaurar).not.toHaveBeenCalled();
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
    simularImportacao();
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: new Date().toISOString(),
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    iniciar();
    await invocar(MONITOR_CONSUMER_OBTER);
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: true,
    });
    expect(await invocar(MONITOR_CONSUMER_VERIFICAR)).toMatchObject({
      ok: true,
      valor: { backupRemotoEmMs: null, validade: 'data_desconhecida' },
    });
    expect(notificar).toHaveBeenCalledWith(
      expect.stringContaining('verificar a data gravada no arquivo'),
    );
    lojaAtiva = 'loja-b';
    expect(await invocar(MONITOR_CONSUMER_OBTER)).toMatchObject({
      ok: true,
      valor: { link: null, consultaFinanceiraHabilitada: false },
    });
  });
  it('não alerta pelo nome do Drive quando a importação local já confirmou um backup vigente', async () => {
    await projetar(Date.now());
    simularImportacao();
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: new Date().toISOString(),
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    iniciar();
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: true,
    });
    await invocar(MONITOR_CONSUMER_VERIFICAR);
    expect(notificar).not.toHaveBeenCalled();
  });
  it('mantém o resultado da verificação quando a notificação do sistema falha', async () => {
    simularImportacao();
    cenario.consultar.mockResolvedValue({
      origem: 'pasta',
      horarioBackup: null,
      alteradoEm: null,
      tamanhoBytes: 10,
      nomeArquivo: 'backup.fbk',
      urlArquivo: 'https://drive.google.com/file/d/arquivo-teste-12345/view',
    });
    iniciar();
    await invocar(MONITOR_CONSUMER_OBTER);
    await invocar(MONITOR_CONSUMER_SALVAR, {
      link: 'https://drive.google.com/drive/folders/pasta-teste-12345',
      consultaFinanceiraHabilitada: false,
    });
    notificar.mockClear();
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
