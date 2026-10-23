import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento/receber-mensagem-atendimento';
import type { EntradaRevisaoPedido } from '@contracts/pedidos-atendimento';
import type { MensagemSaidaAtendimento } from '@contracts/index';

let pasta: string;
let atual: PersistenciaAtendimentoSqlite;
let banco: DatabaseSync;
const contato = '123456789@lid';
const outroContato = '5511888888888';
let pausa: number;

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-encerramento-pedido-'));
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    { lojaId: 'loja', configuracao: { menu: { nomeLoja: 'Sintética' } } },
  ]);
  banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  pausa = Date.now() - 1000;
  for (const [loja, alvo] of [
    ['loja', contato],
    ['outra', contato],
    ['loja', outroContato],
  ] as const)
    banco
      .prepare('INSERT INTO conversas_atendimento VALUES (?, ?, ?, ?)')
      .run(loja, alvo, 'aguardando_humano', pausa);
  banco
    .prepare('INSERT INTO preferencias_atendimento VALUES (?, ?, ?, ?)')
    .run('loja', contato, 'divulgacao', pausa);
});
afterEach(async () => {
  banco.close();
  atual.fechar();
  await rm(pasta, { recursive: true, force: true });
});

async function pedidoPara(acao: 'cancelar' | 'concluir', id = 'pedido') {
  const pedido = {
    ...criarPedidoAssistido(id, dataOperacionalAtendimento(Date.now()), Date.now()),
    setor: 'hortifruti' as const,
    listaHortifruti: 'Banana: 2 kg',
    estado: 'aguardando_revisao' as const,
    etapa: 'confirmacao' as const,
    modalidade: 'retirada' as const,
    formaPagamento: 'pix' as const,
  };
  expect((await atual.executar((t) => t.salvarPedido!('loja', contato, pedido))).ok).toBe(true);
  if (acao === 'concluir') {
    await atual.revisarPedido('loja', { id, revisao: 0, acao: 'aprovar' });
    pausa = (await atual.obterPedido('loja', id))!.conversaSuspensa!.ultimaInteracaoEmMs;
  }
  return entrada(acao, acao === 'concluir' ? 1 : 0, id);
}
function entrada(
  acao: 'cancelar' | 'concluir',
  revisao: number,
  id = 'pedido',
): EntradaRevisaoPedido {
  return {
    id,
    revisao,
    acao,
    retomadaBot: { contatoId: contato, ultimaInteracaoEmMs: pausa, confirmado: true },
  };
}
function estadoConversa(loja = 'loja', alvo = contato) {
  return banco
    .prepare('SELECT estado FROM conversas_atendimento WHERE loja_id=? AND contato_id=?')
    .get(loja, alvo);
}
function total(tabela: string) {
  return banco.prepare(`SELECT COUNT(*) AS total FROM ${tabela}`).get();
}
function saida(
  id: string,
  finalidade: MensagemSaidaAtendimento['finalidade'],
): MensagemSaidaAtendimento {
  return {
    versao: 1,
    lojaId: 'loja',
    contatoId: contato,
    correlacaoOrigem: id,
    idempotencia: id,
    finalidade,
    criadaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto: 'Sintético' },
  };
}

it.each(['cancelar', 'concluir'] as const)(
  '%s e retomar é atômico, individual e durável',
  async (acao) => {
    const comando = await pedidoPara(acao);
    const antes = await atual.obterPedido('loja', comando.id);
    expect(antes?.conversaSuspensa).toEqual({ ultimaInteracaoEmMs: pausa });
    const reativa = saida('reativa', 'atendimento_solicitado');
    const preferencia = saida('preferencia', 'confirmacao_preferencia');
    await atual.executar(async (t) => {
      await t.enfileirarMensagem(reativa);
      await t.enfileirarMensagem(preferencia);
    });
    const resultado = await atual.revisarPedido('loja', comando);
    expect(resultado.pedido.revisao).toBe(comando.revisao + 1);
    expect(resultado.conversaSuspensa).toBeUndefined();
    expect(estadoConversa()).toEqual({ estado: 'encerrada' });
    expect(estadoConversa('outra')).toEqual({ estado: 'aguardando_humano' });
    expect(estadoConversa('loja', outroContato)).toEqual({ estado: 'aguardando_humano' });
    expect(total('preferencias_atendimento')).toEqual({ total: 1 });
    expect(total('outbox_atendimento')).toEqual({ total: 2 });
    expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 1 });
    expect(await atual.reservarMensagem('loja', 'reativa')).toBeUndefined();
    expect(await atual.reservarMensagem('loja', 'preferencia')).toMatchObject(preferencia);
    await atual.concluirMensagem(preferencia.idempotencia, { estado: 'enviada' });
    await expect(atual.revisarPedido('loja', comando)).rejects.toThrow();
    atual.fechar();
    atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
    expect((await atual.obterPedido('loja', comando.id))?.pedido).toEqual(resultado.pedido);
    expect((await atual.historicoPedido('loja', comando.id)).at(-1)?.acao).toBe(acao);
    expect(estadoConversa()).toEqual({ estado: 'encerrada' });
    expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 1 });
  },
);

it.each(['cancelar', 'concluir'] as const)(
  '%s sem opção mantém a pausa existente',
  async (acao) => {
    const { retomadaBot: _retomada, ...comando } = await pedidoPara(acao);
    await atual.revisarPedido('loja', comando);
    expect(estadoConversa()).toEqual({
      estado: acao === 'concluir' ? 'humana' : 'aguardando_humano',
    });
    expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 0 });
  },
);

it.each(['suprimida', 'automatica', 'aguardando_ferramenta'])(
  'recusa %s sem encerrar pedido',
  async (estado) => {
    const comando = await pedidoPara('cancelar');
    banco
      .prepare('UPDATE conversas_atendimento SET estado=? WHERE loja_id=? AND contato_id=?')
      .run(estado, 'loja', contato);
    await expect(atual.revisarPedido('loja', comando)).rejects.toThrow();
    expect((await atual.obterPedido('loja', comando.id))?.pedido.estado).toBe('aguardando_revisao');
    expect((await atual.obterPedido('loja', comando.id))?.conversaSuspensa).toBeUndefined();
    expect(estadoConversa()).toEqual({ estado });
    expect(await atual.historicoPedido('loja', comando.id)).toHaveLength(1);
    expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 0 });
  },
);

it('recusa outra loja, outro contato, pausa/revisão stale e falta de confirmação', async () => {
  const comando = await pedidoPara('cancelar');
  for (const alteracao of [
    { revisao: 99 },
    { retomadaBot: { ...comando.retomadaBot!, contatoId: outroContato } },
    { retomadaBot: { ...comando.retomadaBot!, ultimaInteracaoEmMs: pausa - 1 } },
    { retomadaBot: { ...comando.retomadaBot!, confirmado: false } },
    { acao: 'aprovar' },
  ])
    await expect(
      atual.revisarPedido('loja', { ...comando, ...alteracao } as EntradaRevisaoPedido),
    ).rejects.toThrow();
  await expect(atual.revisarPedido('outra', comando)).rejects.toThrow();
  expect((await atual.obterPedido('loja', comando.id))?.pedido.revisao).toBe(0);
  expect(await atual.historicoPedido('loja', comando.id)).toHaveLength(1);
  expect(estadoConversa()).toEqual({ estado: 'aguardando_humano' });
  expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 0 });
});

it.each(['rascunho', 'aguardando_revisao', 'aprovado'] as const)(
  'outro pedido %s do mesmo contato impede retomada e faz rollback da conclusão',
  async (estado) => {
    const comando = await pedidoPara('concluir');
    const base = (await atual.obterPedido('loja', comando.id))!.pedido;
    const outro = { ...base, id: 'outro-pedido', revisao: 0, estado };
    await atual.executar((t) => t.salvarPedido!('loja', contato, outro));
    await expect(atual.revisarPedido('loja', comando)).rejects.toThrow('outro pedido aberto');
    expect((await atual.obterPedido('loja', comando.id))?.concluidoEmMs).toBeUndefined();
    expect(total('conclusoes_pedidos_atendimento')).toEqual({ total: 0 });
    expect(estadoConversa()).toEqual({ estado: 'humana' });
  },
);

it('pedido de outro contato ou loja não bloqueia; cancelado/concluído próprio também não', async () => {
  const comando = await pedidoPara('concluir');
  const base = (await atual.obterPedido('loja', comando.id))!.pedido;
  for (const [loja, alvo, id] of [
    ['outra', contato, 'outra-loja'],
    ['loja', outroContato, 'outro-cliente'],
  ])
    await atual.executar((t) => t.salvarPedido!(loja!, alvo!, { ...base, id: id!, revisao: 0 }));
  const encerrado = { ...base, id: 'encerrado-proprio', revisao: 0 };
  await atual.executar((t) => t.salvarPedido!('loja', contato, encerrado));
  await atual.revisarPedido('loja', { id: encerrado.id, revisao: 0, acao: 'concluir' });
  await atual.executar((t) =>
    t.salvarPedido!('loja', contato, {
      ...base,
      id: 'cancelado-proprio',
      revisao: 0,
      estado: 'cancelado',
    }),
  );
  await atual.revisarPedido('loja', comando);
  expect(estadoConversa()).toEqual({ estado: 'encerrada' });
});

it('envio em andamento impede encerramento; resultado indeterminado não é reenviado', async () => {
  const comando = await pedidoPara('cancelar');
  const mensagem = saida('envio', 'atendimento_solicitado');
  await atual.executar((t) => t.enfileirarMensagem(mensagem));
  await atual.reservarMensagem('loja', mensagem.correlacaoOrigem);
  await expect(atual.revisarPedido('loja', comando)).rejects.toThrow('Envio em andamento');
  expect((await atual.obterPedido('loja', comando.id))?.pedido.revisao).toBe(0);
  await atual.concluirMensagem(mensagem.idempotencia, { estado: 'indeterminada' });
  await atual.revisarPedido('loja', comando);
  expect(await atual.reservarMensagem('loja', mensagem.correlacaoOrigem)).toBeUndefined();
  expect(banco.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
    estado: 'indeterminada',
  });
});

it.each([
  'historico_pedidos_atendimento',
  'conclusoes_pedidos_atendimento',
  'auditoria_revisoes_pedido',
  'auditoria_retomadas_atendimento',
])('falha em %s reverte pedido, histórico, pausa e pendente juntos', async (tabela) => {
  const comando = await pedidoPara('concluir');
  const mensagem = saida('rollback', 'atendimento_solicitado');
  await atual.executar((t) => t.enfileirarMensagem(mensagem));
  banco.exec(
    `CREATE TRIGGER falha BEFORE INSERT ON ${tabela} BEGIN SELECT RAISE(ABORT,'Sintético'); END`,
  );
  await expect(atual.revisarPedido('loja', comando)).rejects.toThrow();
  expect((await atual.obterPedido('loja', comando.id))?.pedido.revisao).toBe(1);
  expect((await atual.obterPedido('loja', comando.id))?.concluidoEmMs).toBeUndefined();
  expect(await atual.historicoPedido('loja', comando.id)).toHaveLength(2);
  expect(estadoConversa()).toEqual({ estado: 'humana' });
  expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 0 });
  expect(banco.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
    estado: 'pendente',
  });
});

it('menu ausente e falha na última escrita também revertem a ação inteira', async () => {
  const comando = await pedidoPara('cancelar');
  banco.prepare('DELETE FROM configuracoes_atendimento WHERE loja_id=?').run('loja');
  await expect(atual.revisarPedido('loja', comando)).rejects.toThrow('Configure o menu');
  await atual.salvarConfiguracao('loja', { menu: { nomeLoja: 'Sintética' } });
  banco.exec(
    "CREATE TRIGGER falha_estado BEFORE UPDATE ON conversas_atendimento BEGIN SELECT RAISE(ABORT,'Sintético'); END",
  );
  await expect(atual.revisarPedido('loja', comando)).rejects.toThrow();
  expect((await atual.obterPedido('loja', comando.id))?.pedido.revisao).toBe(0);
  expect(total('auditoria_retomadas_atendimento')).toEqual({ total: 0 });
});

it('ignora entrada antiga e responde ao próximo contato sem liberar outras pausas', async () => {
  const comando = await pedidoPara('concluir');
  await atual.revisarPedido('loja', comando);
  const marco = banco
    .prepare('SELECT retomada_em_ms FROM auditoria_retomadas_atendimento')
    .get() as { retomada_em_ms: number };
  const receber = criarRecebedorMensagemAtendimento(atual);
  const mensagem = {
    versao: 1 as const,
    canal: 'whatsapp_web' as const,
    lojaId: 'loja',
    contatoId: contato,
    correlacao: 'antiga',
    direcao: 'recebida' as const,
    recebidaEmMs: pausa,
    conteudo: { tipo: 'texto' as const, texto: 'Oi' },
  };
  expect(await receber.executar(mensagem)).toMatchObject({ value: 'ignorado_automacao' });
  expect(await atual.reservarMensagem('loja', 'antiga')).toBeUndefined();
  expect(
    await receber.executar({
      ...mensagem,
      correlacao: 'nova',
      recebidaEmMs: marco.retomada_em_ms + 1000,
    }),
  ).toMatchObject({ value: 'menu_enfileirado' });
  expect(await atual.reservarMensagem('loja', 'nova')).toMatchObject({
    conteudo: { texto: expect.stringContaining('1 - Cardápio') },
  });
  expect(
    await receber.executar({
      ...mensagem,
      contatoId: '5511777777777',
      correlacao: 'novo-cliente',
      recebidaEmMs: marco.retomada_em_ms + 2000,
    }),
  ).toMatchObject({ value: 'menu_enfileirado' });
  expect(
    await receber.executar({
      ...mensagem,
      contatoId: outroContato,
      correlacao: 'humano',
      recebidaEmMs: marco.retomada_em_ms + 2000,
    }),
  ).toMatchObject({ value: 'ignorado_automacao' });
});
