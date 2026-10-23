import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type { EventoMensagemRecebida } from '@contracts/index';
import { DURACAO_PAUSA_HUMANA_MS } from '@contracts/pausa-humana-atendimento';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';

const INICIO = Date.parse('2026-10-13T13:00:00Z');
const CONTATO = '12345678@lid';
let pasta = '';
let banco: PersistenciaAtendimentoSqlite | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(INICIO);
});
afterEach(async () => {
  banco?.fechar();
  banco = undefined;
  vi.useRealTimers();
  if (pasta) await rm(pasta, { recursive: true, force: true });
});
async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-pausa-humana-'));
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    { lojaId: 'loja', configuracao: { menu: { nomeLoja: 'Loja sintética' } } },
    { lojaId: 'outra', configuracao: { menu: { nomeLoja: 'Outra loja sintética' } } },
  ]);
  return banco;
}
function entrada(texto: string, correlacao: string, instante = Date.now()): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: CONTATO,
    correlacao,
    direcao: 'recebida',
    recebidaEmMs: instante,
    observadaEmMs: instante,
    conteudo: { tipo: 'texto', texto },
  };
}
function pausar(atual: PersistenciaAtendimentoSqlite, correlacao = 'humano') {
  return atual.registrarMensagemHumana({
    lojaId: 'loja',
    contatoId: CONTATO,
    correlacao,
    observadaEmMs: Date.now(),
  });
}
it.each(['oi', 'MENU', '2', 'retirada', 'PIX', 'tem banana?', 'saldo'])(
  'pausa %s sem ferramenta, mudança de pedido, confirmação ou resposta',
  async (texto) => {
    const atual = await preparar();
    const pedido = {
      ...criarPedidoAssistido('p', '2026-10-13', INICIO),
      setor: 'hortifruti' as const,
      etapa: 'modalidade' as const,
      listaHortifruti: 'bananas',
    };
    await atual.executar(async (t) => {
      await t.salvarConversa('loja', CONTATO, {
        estado: 'automatica',
        ultimaInteracaoEmMs: INICIO,
      });
      await t.salvarPedido!('loja', CONTATO, pedido);
      await t.aguardarRetomadaRascunho!('loja', CONTATO, {
        pedidoId: pedido.id,
        revisao: pedido.revisao,
      });
    });
    await pausar(atual);
    const consultar = vi.fn();
    const assistente = vi.fn();
    const resultado = await criarRecebedorMensagemAtendimento(atual, consultar, Date.now, {
      assistente,
      consultarCatalogo: consultar,
      consultarEndereco: consultar,
    }).executar(entrada(texto, 'cliente'));
    expect(resultado).toMatchObject({ ok: true, value: 'ignorado_automacao' });
    expect(consultar).not.toHaveBeenCalled();
    expect(assistente).not.toHaveBeenCalled();
    expect((await atual.listarPedidos('loja'))[0]?.pedido).toEqual(pedido);
    expect(await atual.executar((t) => t.obterRetomadaRascunho!('loja', CONTATO))).toMatchObject({
      value: { pedidoId: 'p', revisao: 0 },
    });
    expect(await atual.reservarMensagem('loja', 'cliente')).toBeUndefined();
  },
);
it('expiração aceita só entrada nova, preserva pausa no reinício e não afeta outro contato/loja', async () => {
  let atual = await preparar();
  await pausar(atual);
  atual.fechar();
  banco = undefined;
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  banco = atual;
  const receber = criarRecebedorMensagemAtendimento(atual);
  const atrasada = entrada('oi', 'durante', INICIO + 300_000);
  vi.setSystemTime(INICIO + DURACAO_PAUSA_HUMANA_MS + 1);
  expect(await receber.executar(atrasada)).toMatchObject({ value: 'ignorado_automacao' });
  expect(await receber.executar(entrada('oi', 'nova'))).toMatchObject({
    value: 'menu_enfileirado',
  });
  expect(
    await receber.executar({ ...entrada('oi', 'outro'), contatoId: '87654321@lid' }),
  ).toMatchObject({ value: 'menu_enfileirado' });
  vi.setSystemTime(INICIO + 1);
  expect(await receber.executar({ ...entrada('oi', 'outra-loja'), lojaId: 'outra' })).toMatchObject(
    { value: 'menu_enfileirado' },
  );
});
it('duplicata não renova; mensagem humana nova renova os dez minutos', async () => {
  const atual = await preparar();
  await pausar(atual);
  vi.setSystemTime(INICIO + 300_000);
  await pausar(atual);
  vi.setSystemTime(INICIO + 600_001);
  expect(
    await criarRecebedorMensagemAtendimento(atual).executar(entrada('oi', 'depois')),
  ).toMatchObject({ value: 'menu_enfileirado' });
  await pausar(atual, 'humano-novo');
  vi.setSystemTime(INICIO + 900_000);
  expect(
    await criarRecebedorMensagemAtendimento(atual).executar(entrada('MENU', 'pausado')),
  ).toMatchObject({ value: 'ignorado_automacao' });
});
it('opt-out fica registrado sem confirmação durante a pausa', async () => {
  const atual = await preparar();
  await pausar(atual);
  expect(
    await criarRecebedorMensagemAtendimento(atual).executar(entrada('PARAR', 'parar')),
  ).toMatchObject({ value: 'opt_out_registrado' });
  expect(await atual.reservarMensagem('loja', 'parar')).toBeUndefined();
  const consulta = new DatabaseSync(join(pasta, 'teste.sqlite'));
  expect(
    consulta
      .prepare('SELECT 1 FROM preferencias_atendimento WHERE loja_id=? AND contato_id=?')
      .get('loja', CONTATO),
  ).toBeDefined();
  consulta.close();
});
it('pausa invalida pendentes e confirmação de preferência já reservada', async () => {
  const atual = await preparar();
  await criarRecebedorMensagemAtendimento(atual).executar(entrada('PARAR', 'preferencia'));
  const saida = (await atual.reservarMensagem('loja', 'preferencia'))!;
  expect(saida.finalidade).toBe('confirmacao_preferencia');
  await pausar(atual);
  expect(await atual.continuidade.saidaVigente(saida)).toBe(false);
  vi.setSystemTime(INICIO + DURACAO_PAUSA_HUMANA_MS + 1);
  expect(await atual.continuidade.saidaVigente(saida)).toBe(false);
});
it('confirmação nova de preferência funciona depois da janela sem liberar a antiga', async () => {
  const atual = await preparar();
  const receber = criarRecebedorMensagemAtendimento(atual);
  await receber.executar(entrada('PARAR', 'antes'));
  const antiga = (await atual.reservarMensagem('loja', 'antes'))!;
  await pausar(atual);
  vi.setSystemTime(INICIO + DURACAO_PAUSA_HUMANA_MS + 1);
  await receber.executar(entrada('PARAR', 'depois'));
  const nova = (await atual.reservarMensagem('loja', 'depois'))!;
  expect(nova).toBeDefined();
  expect(await atual.continuidade.saidaVigente(nova)).toBe(true);
  expect(await atual.continuidade.saidaVigente(antiga)).toBe(false);
});
it('reserva de IA e ajuda de espera ficam bloqueadas sem consumir cota', async () => {
  const atual = await preparar();
  await atual.salvarConfiguracaoIaPedido('loja', {
    ...configuracaoIaPedidoInicial(),
    habilitada: true,
    modelo: 'gemini-sintetico',
  });
  await pausar(atual);
  expect(
    await atual.reservarConsultaIaPedido({
      lojaId: 'loja',
      contatoId: CONTATO,
      pedidoId: 'p',
      revisao: 0,
      correlacao: 'ia',
      recebidaEmMs: INICIO,
      observadaEmMs: INICIO,
      mensagem: 'quero frango',
    }),
  ).toBe(false);
  expect(await atual.continuidade.prepararEntrada(entrada('oi', 'a'), 'sessao')).toBeUndefined();
  expect(await atual.continuidade.listarEsperas('loja', 'sessao')).toEqual([]);
});
it('rollback da pausa preserva geração, pendentes e deduplicação humana', async () => {
  const atual = await preparar();
  await criarRecebedorMensagemAtendimento(atual).executar(entrada('oi', 'primeira'));
  const consulta = new DatabaseSync(join(pasta, 'teste.sqlite'));
  consulta.exec(
    "CREATE TRIGGER falha_pausa BEFORE INSERT ON auditoria_ciclos_atendimento BEGIN SELECT RAISE(ABORT,'falha sintética'); END;",
  );
  consulta.close();
  await expect(pausar(atual)).rejects.toThrow();
  expect(await atual.reservarMensagem('loja', 'primeira')).toBeDefined();
  const verificar = new DatabaseSync(join(pasta, 'teste.sqlite'));
  expect(verificar.prepare('SELECT 1 FROM pausas_humanas_atendimento').get()).toBeUndefined();
  expect(verificar.prepare('SELECT 1 FROM mensagens_humanas_atendimento').get()).toBeUndefined();
  verificar.close();
});
it('expiração não libera Assumir permanente nem modifica a conversa', async () => {
  const atual = await preparar();
  await atual.executar((t) =>
    t.salvarConversa('loja', CONTATO, { estado: 'humana', ultimaInteracaoEmMs: INICIO }),
  );
  await pausar(atual);
  vi.setSystemTime(INICIO + DURACAO_PAUSA_HUMANA_MS + 1);
  expect(
    await criarRecebedorMensagemAtendimento(atual).executar(entrada('oi', 'depois')),
  ).toMatchObject({ value: 'ignorado_automacao' });
  expect(await atual.executar((t) => t.obterConversa('loja', CONTATO))).toMatchObject({
    value: { estado: 'humana' },
  });
});
