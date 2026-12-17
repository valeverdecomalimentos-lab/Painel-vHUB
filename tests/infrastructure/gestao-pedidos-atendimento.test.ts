import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarPedidoAssistido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import type { EntradaEdicaoPedido } from '@contracts/gestao-pedidos-atendimento';
import type { MensagemSaidaAtendimento } from '@contracts/index';

let pasta = '';
let persistencia: PersistenciaAtendimentoSqlite | undefined;
const contato = '987654321@lid';
const prato = {
  id: 'p1',
  nome: 'Bisteca',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde', 'Mista'],
};
afterEach(async () => {
  vi.restoreAllMocks();
  persistencia?.fechar();
  persistencia = undefined;
  if (pasta) await rm(pasta, { recursive: true, force: true });
  pasta = '';
});
async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-gestao-pedidos-'));
  const data = dataOperacionalAtendimento(Date.now());
  persistencia = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Sintética' },
        publicacaoCardapio: { data, opcoesPedidos: '', pratos: [prato] },
      },
    },
  ]);
  const pedido = {
    ...criarPedidoAssistido('pedido-1', data, Date.now()),
    estado: 'aguardando_revisao' as const,
    modalidade: 'retirada' as const,
    formaPagamento: 'dinheiro' as const,
    etapa: 'confirmacao' as const,
    itens: [
      {
        prato,
        quantidade: 2,
        formato: 'QT',
        guarnicao: 'Aipim',
        salada: 'Verde',
        observacoes: 'feijão separado',
      },
    ],
  };
  expect((await persistencia.executar((t) => t.salvarPedido!('loja', contato, pedido))).ok).toBe(
    true,
  );
  return { atual: persistencia, pedido };
}
function edicao(pedido: Awaited<ReturnType<typeof preparar>>['pedido']): EntradaEdicaoPedido {
  return {
    id: pedido.id,
    revisao: pedido.revisao,
    motivo: 'Cliente pediu correção',
    confirmado: true,
    alteracoes: {
      itens: pedido.itens.map((i) => ({
        ...i,
        quantidade: 3,
        salada: 'Mista',
        observacoes: 'sem feijão',
      })),
      modalidade: 'entrega',
      endereco: 'Endereço sintético 1',
      observacoes: 'Separar embalagem',
    },
  };
}
it('cozinha filtra antes do limite e rascunhos omitem conversas sem itens', async () => {
  const { atual, pedido } = await preparar();
  await atual.revisarPedido('loja', { id: pedido.id, revisao: pedido.revisao, acao: 'aprovar' });
  for (let indice = 0; indice < 105; indice += 1) {
    const rascunho = {
      ...pedido,
      id: `rascunho-${String(indice)}`,
      itens: pedido.itens.map((item) => ({ ...item, observacoes: '' })),
      estado: 'rascunho' as const,
      atualizadoEmMs: pedido.atualizadoEmMs + indice + 1,
      modalidade: null,
      formaPagamento: null,
    };
    expect(
      (await atual.executar((t) => t.salvarPedido!('loja', `contato-${String(indice)}`, rascunho)))
        .ok,
    ).toBe(true);
  }
  expect(
    (
      await atual.executar((t) =>
        t.salvarPedido!('loja', 'conversa-sem-compra', {
          ...criarPedidoAssistido('sem-itens', pedido.dataCardapio, pedido.atualizadoEmMs + 9999),
          setor: 'a_definir',
          etapa: 'setor',
        }),
      )
    ).ok,
  ).toBe(true);
  expect((await atual.listarPedidos('loja', { grupo: 'cozinha' })).map((i) => i.pedido.id)).toEqual(
    [pedido.id],
  );
  const primeira = await atual.listarPedidos('loja', { grupo: 'rascunhos' });
  expect(primeira).toHaveLength(100);
  expect(primeira.some((i) => i.pedido.id === 'sem-itens')).toBe(false);
  const ultimo = primeira.at(-1)!.pedido;
  expect(
    await atual.listarPedidos('loja', {
      grupo: 'rascunhos',
      antesDe: { id: ultimo.id, atualizadoEmMs: ultimo.atualizadoEmMs },
    }),
  ).toHaveLength(5);
  expect(await atual.listarPedidos('outra', { grupo: 'cozinha' })).toEqual([]);
});
it('migra o índice sem apagar compras e mantém somente um rascunho por contato após reinício', async () => {
  const { atual, pedido } = await preparar();
  atual.fechar();
  persistencia = undefined;
  const caminho = join(pasta, 'teste.sqlite');
  const antiga = new DatabaseSync(caminho);
  try {
    antiga.exec(`DROP INDEX pedidos_atendimento_rascunho_idx;
      CREATE UNIQUE INDEX pedidos_atendimento_ativo_idx
      ON pedidos_atendimento(loja_id,contato_id) WHERE estado IN ('rascunho','aguardando_revisao')`);
  } finally {
    antiga.close();
  }
  let reaberta = new PersistenciaAtendimentoSqlite(caminho);
  persistencia = reaberta;
  const segundo: PedidoAssistido = {
    ...pedido,
    id: 'segunda-compra',
    recebidoNaPrevia: true,
    atualizadoEmMs: pedido.atualizadoEmMs + 10,
  };
  const rascunho: PedidoAssistido = {
    ...pedido,
    id: 'terceira-compra',
    estado: 'rascunho',
    atualizadoEmMs: pedido.atualizadoEmMs - 1,
  };
  for (const registro of [segundo, rascunho])
    expect((await reaberta.executar((t) => t.salvarPedido!('loja', contato, registro))).ok).toBe(
      true,
    );
  expect(await reaberta.executar((t) => t.obterPedidoAtivo!('loja', contato))).toMatchObject({
    ok: true,
    value: { id: rascunho.id },
  });
  expect(
    (
      await reaberta.executar((t) =>
        t.salvarPedido!('loja', contato, { ...rascunho, id: 'rascunho-duplicado' }),
      )
    ).ok,
  ).toBe(false);
  expect(
    (
      await reaberta.executar((t) =>
        t.salvarPedido!('loja', contato, {
          ...segundo,
          id: rascunho.id,
          revisao: 1,
          atualizadoEmMs: segundo.atualizadoEmMs + 10,
        }),
      )
    ).ok,
  ).toBe(true);
  reaberta.fechar();
  reaberta = new PersistenciaAtendimentoSqlite(caminho);
  persistencia = reaberta;
  expect((await reaberta.listarPedidos('loja')).map((item) => item.pedido.id).toSorted()).toEqual(
    [pedido.id, segundo.id, rascunho.id].toSorted(),
  );
  expect(await reaberta.executar((t) => t.obterPedidoAtivo!('loja', contato))).toMatchObject({
    ok: true,
    value: { id: rascunho.id },
  });
  expect((await reaberta.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
});

it('separa cozinha, conferência, montagem e histórico sem ocultar solicitação livre', async () => {
  const { atual, pedido } = await preparar();
  const pronto = { ...pedido, itens: pedido.itens.map((item) => ({ ...item, observacoes: '' })) };
  const registros: PedidoAssistido[] = [
    {
      ...pronto,
      id: 'pronto',
      solicitacaoInicial: 'Uma quentinha de bisteca com aipim e salada verde',
    },
    { ...pronto, id: 'rascunho', estado: 'rascunho', modalidade: null, formaPagamento: null },
    { ...pronto, id: 'duvida', requerAtendente: true },
    {
      ...criarPedidoAssistido('livre', pedido.dataCardapio, pedido.atualizadoEmMs),
      setor: 'a_definir',
      etapa: 'setor',
      solicitacaoInicial: 'Quero aquele almoço que pedi na semana passada',
    },
    {
      ...pronto,
      id: 'hortifruti',
      setor: 'hortifruti',
      itens: [],
      listaHortifruti: '2 bananas e 1 mamão',
    },
    { ...pronto, id: 'cancelado', estado: 'cancelado' },
  ];
  for (const registro of registros)
    expect((await atual.executar((t) => t.salvarPedido!('loja', registro.id, registro))).ok).toBe(
      true,
    );
  const grupos = ['cozinha', 'conferencia', 'rascunhos', 'concluidos'] as const;
  const resultados = await Promise.all(
    grupos.map(async (grupo) =>
      (await atual.listarPedidos('loja', { grupo })).map((i) => i.pedido.id),
    ),
  );
  expect(resultados[0]).toEqual(['pronto']);
  expect(resultados[1]?.toSorted()).toEqual(
    ['duvida', 'hortifruti', 'livre', pedido.id].toSorted(),
  );
  expect(resultados[2]).toEqual(['rascunho']);
  expect(resultados[3]).toEqual(['cancelado']);
  const identificadores = resultados.flat();
  expect(new Set(identificadores).size).toBe(identificadores.length);
  expect(await atual.listarPedidos('outra', { grupo: 'conferencia' })).toEqual([]);
  await atual.revisarPedido('loja', { id: pedido.id, revisao: pedido.revisao, acao: 'aprovar' });
  expect(
    (await atual.listarPedidos('loja', { grupo: 'cozinha' })).map((i) => i.pedido.id),
  ).toContain(pedido.id);
  expect(
    (await atual.listarPedidos('loja', { grupo: 'conferencia' })).map((i) => i.pedido.id),
  ).not.toContain(pedido.id);
});

it('libera rascunho incompleto por decisão humana, preserva pendências e pausa o bot sem enviar', async () => {
  const { atual, pedido } = await preparar();
  const parcial = {
    ...pedido,
    revisao: 1,
    estado: 'rascunho' as const,
    modalidade: null,
    formaPagamento: null,
  };
  expect((await atual.executar((t) => t.salvarPedido!('loja', contato, parcial))).ok).toBe(true);
  await expect(
    atual.revisarPedido('outra', { id: pedido.id, revisao: 1, acao: 'aprovar' }),
  ).rejects.toThrow();
  await expect(
    atual.revisarPedido('loja', { id: pedido.id, revisao: 0, acao: 'aprovar' }),
  ).rejects.toThrow();
  const aprovado = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: 1,
    acao: 'aprovar',
  });
  expect(aprovado.pedido).toMatchObject({
    estado: 'aprovado',
    liberadoManualmente: true,
    modalidade: null,
    formaPagamento: null,
  });
  expect(aprovado.pedido.itens).toEqual(parcial.itens);
  expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
    value: { estado: 'humana' },
  });
  const historico = await atual.historicoPedido('loja', pedido.id);
  expect(historico.some((m) => m.acao === 'aprovar' && m.origem === 'operador_local')).toBe(true);
  const leitura = new DatabaseSync(join(pasta, 'teste.sqlite'));
  expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
    total: 0,
  });
  leitura.close();
  atual.fechar();
  persistencia = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  expect((await persistencia.obterPedido('loja', pedido.id))?.pedido).toEqual(aprovado.pedido);
  const editado = await persistencia.editarPedido('loja', {
    ...edicao(pedido),
    revisao: 2,
    alteracoes: { ...edicao(pedido).alteracoes, modalidade: null, formaPagamento: null },
  });
  expect(editado.pedido.estado).toBe('rascunho');
  expect(editado.pedido.liberadoManualmente).toBeUndefined();
});
it('não libera rascunho vazio e reverte aprovação manual se a auditoria falhar', async () => {
  const { atual, pedido } = await preparar();
  const parcial = {
    ...pedido,
    revisao: 1,
    estado: 'rascunho' as const,
    modalidade: null,
    formaPagamento: null,
  };
  await atual.executar((t) => t.salvarPedido!('loja', contato, parcial));
  const escrita = new DatabaseSync(join(pasta, 'teste.sqlite'));
  escrita.exec(
    "CREATE TRIGGER recusar_liberacao BEFORE INSERT ON auditoria_revisoes_pedido BEGIN SELECT RAISE(ABORT,'sintetico'); END",
  );
  escrita.close();
  await expect(
    atual.revisarPedido('loja', { id: pedido.id, revisao: 1, acao: 'aprovar' }),
  ).rejects.toThrow();
  expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(parcial);
  expect(await atual.listarConversasSuspensas('loja')).toEqual([]);
  await atual.executar((t) =>
    t.salvarPedido!('loja', contato, { ...parcial, revisao: 2, itens: [] }),
  );
  await expect(
    atual.revisarPedido('loja', { id: pedido.id, revisao: 2, acao: 'aprovar' }),
  ).rejects.toThrow();
});
it('conclui por revisão, preserva histórico e telefone após reinício sem criar saída', async () => {
  const inicial = await preparar();
  let atual = inicial.atual;
  const pedido = inicial.pedido;
  await atual.registrarTelefoneContato('loja', contato, '5511999999999');
  await expect(
    atual.revisarPedido('loja', { id: pedido.id, revisao: 0, acao: 'concluir' }),
  ).rejects.toThrow();
  const aprovado = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: 0,
    acao: 'aprovar',
  });
  const bancoPreferencias = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    bancoPreferencias
      .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
      .run('loja', contato, 'divulgacao', Date.now());
  } finally {
    bancoPreferencias.close();
  }
  expect(await atual.listarPedidos('loja', { grupo: 'abertos' })).toHaveLength(1);
  const concluido = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: aprovado.pedido.revisao,
    acao: 'concluir',
  });
  expect(concluido.concluidoEmMs).toBeGreaterThan(0);
  expect(await atual.listarPedidos('loja', { grupo: 'abertos' })).toEqual([]);
  expect(await atual.listarPedidos('loja', { grupo: 'concluidos' })).toHaveLength(1);
  atual.fechar();
  persistencia = undefined;
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  persistencia = atual;
  expect(await atual.obterTelefoneContato('loja', contato)).toBe('5511999999999');
  expect(await atual.obterTelefoneContato('outra', contato)).toBeNull();
  expect((await atual.historicoPedido('loja', pedido.id)).map((m) => m.acao)).toEqual([
    'criado',
    'aprovar',
    'concluir',
  ]);
  await expect(atual.editarPedido('loja', edicao(pedido))).rejects.toThrow();
  await expect(
    atual.revisarPedido('loja', { id: pedido.id, revisao: 2, acao: 'concluir' }),
  ).rejects.toThrow();
  await expect(atual.historicoPedido('outra', pedido.id)).rejects.toThrow();
  const leitura = new DatabaseSync(join(pasta, 'teste.sqlite'), { readOnly: true });
  try {
    expect(leitura.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
  } finally {
    leitura.close();
  }
});
it('edição invalida aprovação, preserva versões e suspende bot sem alterar preferência', async () => {
  const { atual, pedido } = await preparar();
  const bancoPreferencias = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    bancoPreferencias
      .prepare('INSERT INTO preferencias_atendimento VALUES (?,?,?,?)')
      .run('loja', contato, 'divulgacao', Date.now());
  } finally {
    bancoPreferencias.close();
  }
  const aprovado = await atual.revisarPedido('loja', {
    id: pedido.id,
    revisao: 0,
    acao: 'aprovar',
  });
  const novo = await atual.editarPedido('loja', {
    ...edicao(pedido),
    revisao: aprovado.pedido.revisao,
  });
  expect(novo.pedido).toMatchObject({
    estado: 'aguardando_revisao',
    revisao: 2,
    modalidade: 'entrega',
    endereco: 'Endereço sintético 1',
  });
  expect(novo.pedido.itens[0]).toMatchObject({
    quantidade: 3,
    salada: 'Mista',
    observacoes: 'sem feijão',
  });
  expect((await atual.historicoPedido('loja', pedido.id))[0]?.pedido.itens[0]?.observacoes).toBe(
    'feijão separado',
  );
  expect((await atual.historicoPedido('loja', pedido.id)).at(-1)?.motivo).toBe(
    'Cliente pediu correção',
  );
  expect(await atual.executar((t) => t.obterConversa('loja', contato))).toMatchObject({
    value: { estado: 'humana' },
  });
  await expect(atual.editarPedido('loja', { ...edicao(pedido), revisao: 1 })).rejects.toThrow();
  expect(await atual.historicoPedido('loja', pedido.id)).toHaveLength(3);
  expect(
    (await atual.revisarPedido('loja', { id: pedido.id, revisao: 2, acao: 'aprovar' })).pedido
      .revisao,
  ).toBe(3);
  const leitura = new DatabaseSync(join(pasta, 'teste.sqlite'), { readOnly: true });
  try {
    expect(leitura.prepare('SELECT escopo FROM preferencias_atendimento').all()).toEqual([
      { escopo: 'divulgacao' },
    ]);
  } finally {
    leitura.close();
  }
});
it('recusa prato inventado, opções ausentes e campos financeiros sem mudar pedido/histórico', async () => {
  const { atual, pedido } = await preparar();
  const entrada = edicao(pedido);
  const inventado = {
    ...entrada,
    alteracoes: {
      ...entrada.alteracoes,
      itens: [{ ...entrada.alteracoes.itens[0]!, prato: { ...prato, nome: 'Inventado' } }],
    },
  };
  await expect(atual.editarPedido('loja', inventado)).rejects.toThrow();
  await expect(
    atual.editarPedido('loja', { ...entrada, confirmado: false } as unknown as EntradaEdicaoPedido),
  ).rejects.toThrow();
  await expect(
    atual.editarPedido('loja', {
      ...entrada,
      alteracoes: { ...entrada.alteracoes, preco: 99 },
    } as EntradaEdicaoPedido),
  ).rejects.toThrow();
  expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
  expect(await atual.historicoPedido('loja', pedido.id)).toHaveLength(1);
});
it('rollback da auditoria reverte edição, takeover e histórico juntos', async () => {
  const { atual, pedido } = await preparar();
  const banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    banco.exec(
      "CREATE TRIGGER recusar_edicao BEFORE INSERT ON auditoria_revisoes_pedido BEGIN SELECT RAISE(ABORT,'sintético'); END",
    );
  } finally {
    banco.close();
  }
  await expect(atual.editarPedido('loja', edicao(pedido))).rejects.toThrow();
  expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
  expect(await atual.historicoPedido('loja', pedido.id)).toHaveLength(1);
  expect(await atual.listarConversasSuspensas('loja')).toEqual([]);
});
it('takeover invalida resposta pendente antiga, mas preserva confirmação de preferência', async () => {
  const { atual, pedido } = await preparar();
  const mensagem = saida('resposta', 'atendimento_solicitado');
  const preferencia = saida('preferencia', 'confirmacao_preferencia');
  await atual.executar(async (t) => {
    await t.enfileirarMensagem(mensagem);
    await t.enfileirarMensagem(preferencia);
  });
  await atual.editarPedido('loja', edicao(pedido));
  expect(await atual.reservarMensagem('loja', mensagem.correlacaoOrigem)).toBeUndefined();
  expect(await atual.reservarMensagem('loja', preferencia.correlacaoOrigem)).toEqual(preferencia);
});
it('edição durante envio é recusada sem perder conteúdo, histórico ou conversa', async () => {
  const { atual, pedido } = await preparar();
  const mensagem = saida('em-envio', 'atendimento_solicitado');
  await atual.executar((t) => t.enfileirarMensagem(mensagem));
  expect(await atual.reservarMensagem('loja', mensagem.correlacaoOrigem)).toEqual(mensagem);
  await expect(atual.editarPedido('loja', edicao(pedido))).rejects.toThrow('Envio em andamento');
  expect((await atual.obterPedido('loja', pedido.id))?.pedido).toEqual(pedido);
  expect(await atual.historicoPedido('loja', pedido.id)).toHaveLength(1);
  expect(await atual.listarConversasSuspensas('loja')).toEqual([]);
  await atual.concluirMensagem(mensagem.idempotencia, { estado: 'enviada' });
  await atual.editarPedido('loja', edicao(pedido));
  expect(await atual.historicoPedido('loja', pedido.id)).toHaveLength(2);
});
it('rollback preserva saída pendente e supressão nunca é removida pela edição', async () => {
  const { atual, pedido } = await preparar();
  const mensagem = saida('pendente-rollback', 'atendimento_solicitado');
  await atual.executar(async (t) => {
    await t.enfileirarMensagem(mensagem);
    await t.salvarConversa('loja', contato, {
      estado: 'suprimida',
      ultimaInteracaoEmMs: Date.now(),
    });
  });
  const banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    banco.exec(
      "CREATE TRIGGER recusar_alteracao BEFORE INSERT ON auditoria_revisoes_pedido BEGIN SELECT RAISE(ABORT,'sintético'); END",
    );
    await expect(atual.editarPedido('loja', edicao(pedido))).rejects.toThrow();
    expect(banco.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
      estado: 'pendente',
    });
    banco.exec('DROP TRIGGER recusar_alteracao');
    await atual.editarPedido('loja', edicao(pedido));
    expect(banco.prepare('SELECT estado FROM conversas_atendimento').get()).toEqual({
      estado: 'suprimida',
    });
  } finally {
    banco.close();
  }
});
function saida(
  id: string,
  finalidade: MensagemSaidaAtendimento['finalidade'],
): MensagemSaidaAtendimento {
  return {
    versao: 1,
    idempotencia: id,
    lojaId: 'loja',
    contatoId: contato,
    correlacaoOrigem: id,
    finalidade,
    criadaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto: 'Resposta sintética' },
  };
}
it('filtra antes do limite e pagina encerrados sem encobrir pedido aberto', async () => {
  const { atual, pedido } = await preparar();
  const banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    const inserir = banco.prepare('INSERT INTO pedidos_atendimento VALUES (?,?,?,?,?,?,?)');
    for (let n = 0; n < 105; n++) {
      const encerrado = {
        ...pedido,
        id: `encerrado-${String(n).padStart(3, '0')}`,
        estado: 'cancelado',
        atualizadoEmMs: pedido.atualizadoEmMs + 1,
      };
      inserir.run(
        'loja',
        encerrado.id,
        contato,
        0,
        encerrado.estado,
        encerrado.atualizadoEmMs,
        JSON.stringify(encerrado),
      );
    }
  } finally {
    banco.close();
  }
  expect(await atual.listarPedidos('loja', { grupo: 'abertos' })).toHaveLength(1);
  const primeira = await atual.listarPedidos('loja', { grupo: 'concluidos' });
  expect(primeira).toHaveLength(100);
  const ultima = primeira.at(-1)!.pedido;
  const segunda = await atual.listarPedidos('loja', {
    grupo: 'concluidos',
    antesDe: { id: ultima.id, atualizadoEmMs: ultima.atualizadoEmMs },
  });
  expect(segunda).toHaveLength(5);
  expect(new Set([...primeira, ...segunda].map((i) => i.pedido.id)).size).toBe(105);
});
it('mantém registro anterior sem inventar eventos e remove snapshots só na retenção do pedido', async () => {
  const { atual, pedido } = await preparar();
  const banco = new DatabaseSync(join(pasta, 'teste.sqlite'));
  try {
    banco.exec('DELETE FROM historico_pedidos_atendimento');
  } finally {
    banco.close();
  }
  expect((await atual.historicoPedido('loja', pedido.id))[0]?.acao).toBe('registro_anterior');
  await atual.editarPedido('loja', edicao(pedido));
  expect((await atual.historicoPedido('loja', pedido.id)).map((m) => m.acao)).toEqual([
    'registro_anterior',
    'editar',
  ]);
  atual.fechar();
  persistencia = undefined;
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 181 * 24 * 60 * 60 * 1000);
  persistencia = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  expect(await persistencia.listarPedidos('loja')).toEqual([]);
  const leitura = new DatabaseSync(join(pasta, 'teste.sqlite'), { readOnly: true });
  try {
    expect(
      leitura.prepare('SELECT COUNT(*) AS total FROM historico_pedidos_atendimento').get(),
    ).toEqual({ total: 0 });
  } finally {
    leitura.close();
  }
});
