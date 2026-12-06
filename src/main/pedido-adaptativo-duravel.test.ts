import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import type { EventoMensagemRecebida } from '@contracts/index';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { pedidoPermiteImpressaoAutomatica } from '@domains/atendimento/impressao-automatica-pedido';

let pasta = '';
let persistencia: PersistenciaAtendimentoSqlite | undefined;
let sequencia = 0;
const prato = {
  id: 'bisteca',
  nome: 'Bisteca',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde', 'Mista'],
};

afterEach(async () => {
  persistencia?.fechar();
  persistencia = undefined;
  if (pasta) await rm(pasta, { recursive: true, force: true });
  pasta = '';
});

async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-adaptativo-'));
  persistencia = new PersistenciaAtendimentoSqlite(join(pasta, 'pedidos.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Loja sintética' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          pratos: [prato, { ...prato, id: 'peixe', nome: 'Peixe' }],
        },
      },
    },
  ]);
  return persistencia;
}

function evento(texto: string): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: 'contato',
    correlacao: `adaptativo-${String(++sequencia)}`,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto },
  };
}

async function receber(atual: PersistenciaAtendimentoSqlite, texto: string) {
  const entrada = evento(texto);
  const resultado = await criarRecebedorMensagemAtendimento(atual).executar(entrada);
  expect(resultado.ok).toBe(true);
  const mensagem = await atual.reservarMensagem('loja', entrada.correlacao);
  if (mensagem) await atual.concluirMensagem(mensagem.idempotencia, { estado: 'enviada' });
  return mensagem?.conteudo.tipo === 'texto' ? mensagem.conteudo.texto : '';
}

it('explica opções e composição sem IA, preservando escolhas e sem consumir tentativas', async () => {
  const atual = await preparar();
  await receber(atual, '1 Bisteca');
  const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
  const ajuda = await receber(atual, 'não entendi, pode explicar');
  expect(ajuda).toContain('Batata');
  expect(ajuda).toContain('Aipim');
  expect(ajuda).toContain('pelo nome');
  const composicao = await receber(atual, 'O que vem na Bisteca?');
  expect(composicao).toContain('Arroz, Feijão');
  expect(composicao).toContain('Saladas: Verde / Mista');
  expect((await atual.listarPedidos('loja'))[0]!.pedido).toEqual(anterior);
  await receber(atual, 'Aipim');
  expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
    etapa: 'salada',
    itens: [{ guarnicao: 'Aipim' }],
  });
});

it('muda a orientação e encaminha mal-entendido repetido sem apagar pedido, inclusive após reinício', async () => {
  let atual = await preparar();
  await receber(atual, '1 Bisteca');
  const primeira = await receber(atual, 'zzzx');
  expect(primeira).toContain('Não consegui associar');
  const segunda = await receber(atual, 'yyyz');
  expect(segunda).toContain('Vamos resolver somente esta parte');
  atual.fechar();
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'pedidos.sqlite'));
  persistencia = atual;
  const terceira = await receber(atual, 'wwwz');
  expect(terceira).toContain('nossa equipe conferir');
  const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pedido).toMatchObject({
    tentativasSemAvanco: 3,
    requerAtendente: true,
    solicitacaoInicial: 'wwwz',
    itens: [{ prato: { id: 'bisteca' }, quantidade: 1 }],
  });
  expect(await atual.listarConversasSuspensas('loja')).toHaveLength(1);
});

it('abre outro pedido explícito sem alterar o recebido anterior e sem reutilizar suas escolhas', async () => {
  const atual = await preparar();
  await receber(atual, '1 Bisteca com Batata e Verde para retirada');
  const primeiro = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(primeiro.recebidoNaPrevia).toBe(true);
  await receber(atual, 'quero fazer um novo pedido: 1 Peixe com Aipim e Mista para retirada');
  const pedidos = (await atual.listarPedidos('loja')).map((p) => p.pedido);
  expect(pedidos).toHaveLength(2);
  expect(pedidos.find((p) => p.id === primeiro.id)).toEqual(primeiro);
  expect(pedidos.find((p) => p.id !== primeiro.id)).toMatchObject({
    recebidoNaPrevia: true,
    itens: [{ prato: { id: 'peixe' }, quantidade: 1, guarnicao: 'Aipim', salada: 'Mista' }],
  });
});

it('não confunde acréscimo ao recebido com pedido novo', async () => {
  const atual = await preparar();
  await receber(atual, '1 Bisteca com Batata e Verde para retirada');
  await receber(atual, 'mais uma de peixe');
  const pedidos = await atual.listarPedidos('loja');
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0]?.pedido.solicitacoesCliente?.[0]?.texto).toContain('mais uma de peixe');
});

it('abre novo pedido sem exigir que o cliente já saiba todas as escolhas', async () => {
  const atual = await preparar();
  await receber(atual, '1 Bisteca com Batata e Verde para retirada');
  const texto = await receber(atual, 'novo pedido');
  expect(texto).toContain('Vamos montar um novo pedido');
  expect(texto).toContain('Bisteca');
  expect(texto).toContain('Peixe');
  const contexto = await atual.executar((t) => t.obterPedidoAtivo!('loja', 'contato'));
  expect(contexto).toMatchObject({
    ok: true,
    value: { estado: 'rascunho', tentativasSemAvanco: 0 },
  });
  expect(await atual.listarPedidos('loja')).toHaveLength(2);
});

it('uma escolha compreendida zera tentativas anteriores sem forçar atendente', async () => {
  const atual = await preparar();
  await receber(atual, '1 Bisteca');
  await receber(atual, 'zzzx');
  await receber(atual, 'Aipim');
  expect((await atual.listarPedidos('loja'))[0]?.pedido).toMatchObject({
    etapa: 'salada',
    tentativasSemAvanco: 0,
    itens: [{ guarnicao: 'Aipim' }],
  });
  expect(await atual.listarConversasSuspensas('loja')).toEqual([]);
});

it('preserva todas as combinações locais completas mesmo com IA propondo só a primeira', async () => {
  const atual = await preparar();
  await receber(atual, 'Cardápio');
  const contexto = (await atual.listarPedidos('loja'))[0]!.pedido;
  const entrada = evento('1 Bisteca com Batata e Verde; 1 Peixe com Aipim e Mista para retirada');
  const recebedor = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, () =>
    Promise.resolve({
      pedidoId: contexto.id,
      revisao: contexto.revisao,
      interpretacao: {
        exigeHumano: false,
        escolhas: [
          { campo: 'prato', valor: '1', trecho: 'Bisteca' },
          { campo: 'quantidade', valor: '1', trecho: '1' },
          { campo: 'guarnicao', valor: 'Batata', trecho: 'Batata' },
          { campo: 'salada', valor: 'Verde', trecho: 'Verde' },
          { campo: 'modalidade', valor: 'retirada', trecho: 'retirada' },
        ],
      },
    }),
  );
  expect(await recebedor.executar(entrada)).toMatchObject({ ok: true });
  expect((await atual.listarPedidos('loja'))[0]!.pedido).toMatchObject({
    recebidoNaPrevia: true,
    itens: [
      { prato: { id: 'bisteca' }, quantidade: 1, guarnicao: 'Batata', salada: 'Verde' },
      { prato: { id: 'peixe' }, quantidade: 1, guarnicao: 'Aipim', salada: 'Mista' },
    ],
  });
});

it.each(['1 Bisteca e 1 camarão', 'não quero 1 Bisteca e 1 Peixe', 'talvez 1 Bisteca e 1 Peixe'])(
  'IA parcial não contorna esclarecimento local: %s',
  async (mensagem) => {
    const atual = await preparar();
    await receber(atual, 'Cardápio');
    const contexto = (await atual.listarPedidos('loja'))[0]!.pedido;
    const recebedor = criarRecebedorMensagemAtendimento(atual, undefined, Date.now, () =>
      Promise.resolve({
        pedidoId: contexto.id,
        revisao: contexto.revisao,
        interpretacao: {
          exigeHumano: false,
          escolhas: [
            { campo: 'prato', valor: '1', trecho: 'Bisteca' },
            { campo: 'quantidade', valor: '1', trecho: '1' },
          ],
        },
      }),
    );
    const entrada = evento(mensagem);
    expect(await recebedor.executar(entrada)).toMatchObject({ ok: true });
    const pedido = (await atual.listarPedidos('loja'))[0]!.pedido;
    expect(pedido.itens).toEqual([]);
    expect(pedido.recebidoNaPrevia).toBeUndefined();
    const saida = await atual.reservarMensagem('loja', entrada.correlacao);
    expect(saida?.conteudo).toMatchObject({
      texto: expect.stringMatching(/combinaç|confirmar quais/u),
    });
  },
);

it.each(['novo_dia', 'conversa_expirada'] as const)(
  'preserva o novo pedido quando a decisão anterior era reiniciar menu: %s',
  async (cenario) => {
    const atual = await preparar();
    await receber(atual, '1 Bisteca com Batata e Verde para retirada');
    const anterior = (await atual.listarPedidos('loja'))[0]!.pedido;
    const passado = Date.now() - 2 * 24 * 60 * 60 * 1000;
    const preservado = {
      ...anterior,
      dataCardapio:
        cenario === 'novo_dia' ? dataOperacionalAtendimento(passado) : anterior.dataCardapio,
      revisao: anterior.revisao + 1,
      atualizadoEmMs: passado,
    };
    expect(
      await atual.executar(async (t) => {
        await t.salvarPedido!('loja', 'contato', preservado);
        await t.salvarConversa('loja', 'contato', {
          estado: 'automatica',
          ultimaInteracaoEmMs: passado,
        });
      }),
    ).toMatchObject({ ok: true });
    await receber(
      atual,
      `${cenario === 'conversa_expirada' ? 'novo pedido: ' : ''}1 Peixe com Aipim e Mista para retirada`,
    );
    const pedidos = (await atual.listarPedidos('loja')).map((p) => p.pedido);
    expect(pedidos.find((p) => p.id === anterior.id)).toEqual(preservado);
    expect(pedidos.find((p) => p.id !== anterior.id)).toMatchObject({
      estado: 'aguardando_revisao',
      recebidoNaPrevia: true,
      itens: [{ prato: { id: 'peixe' }, guarnicao: 'Aipim', salada: 'Mista' }],
    });
  },
);

it('modalidade não resolve combinação incerta nem libera impressão após reinício', async () => {
  let atual = await preparar();
  await receber(atual, '2 quentinhas de Bisteca com Batata e Verde');
  await receber(atual, 'não quero 2 bistecas, quero 1 Bisteca e 1 Peixe');
  atual.fechar();
  atual = new PersistenciaAtendimentoSqlite(join(pasta, 'pedidos.sqlite'));
  persistencia = atual;
  await receber(atual, 'retirada');
  const pendente = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(pendente.esclarecimentoPendente).toBe(true);
  expect(pendente.recebidoNaPrevia).toBeUndefined();
  expect(pendente.estado).toBe('rascunho');
  expect(pedidoPermiteImpressaoAutomatica(pendente)).toBe(false);
  expect(await atual.listarPedidos('loja', { grupo: 'conferencia' })).toHaveLength(1);
  expect(await atual.listarPedidos('loja', { grupo: 'cozinha' })).toEqual([]);
  expect(await atual.listarPedidos('loja', { grupo: 'rascunhos' })).toEqual([]);
  expect(pendente.itens).toMatchObject([{ prato: { id: 'bisteca' }, quantidade: 2 }]);
  await receber(atual, '1 Bisteca com Batata e Verde; 1 Peixe com Aipim e Mista');
  const resolvido = (await atual.listarPedidos('loja'))[0]!.pedido;
  expect(resolvido.esclarecimentoPendente).toBeUndefined();
  expect(resolvido.recebidoNaPrevia).toBe(true);
  expect(resolvido.itens).toHaveLength(2);
});
