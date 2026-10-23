import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import type { EventoMensagemRecebida } from '@contracts/index';

let pasta = '';
let banco: PersistenciaAtendimentoSqlite;
let sequencia = 0;
const prato = {
  id: 'frango',
  nome: 'Frango',
  publicado: true,
  acompanhamentos: ['Arroz'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Aipim'],
  opcoesSalada: ['Verde'],
};
afterEach(async () => {
  banco.fechar();
  if (pasta) await rm(pasta, { recursive: true, force: true });
  pasta = '';
  sequencia = 0;
});

async function preparar() {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-recebimento-'));
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'), [
    {
      lojaId: 'loja',
      configuracao: {
        menu: { nomeLoja: 'Teste' },
        publicacaoCardapio: {
          data: dataOperacionalAtendimento(Date.now()),
          opcoesPedidos: '',
          pratos: [prato],
          mensagemAposConfirmacao: 'Quer suco natural?',
        },
      },
    },
  ]);
  for (const texto of ['oi', '1', '1', '1', '1', '1', 'retirada']) await receber(texto);
  return (await banco.listarPedidos('loja'))[0]!.pedido;
}
async function receber(texto: string) {
  const correlacao = `entrada-${String(++sequencia)}`;
  const evento: EventoMensagemRecebida = {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: '5511999999999',
    correlacao,
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto },
  };
  expect((await criarRecebedorMensagemAtendimento(banco).executar(evento)).ok).toBe(true);
  return correlacao;
}

it('recebe a prévia sem confirmação extra e preserva solicitações antes e durante impressão', async () => {
  let pedido = await preparar();
  expect(pedido).toMatchObject({ estado: 'aguardando_revisao', recebidoNaPrevia: true });
  const previa = await banco.reservarMensagem('loja', 'entrada-7');
  expect(previa?.conteudo).toMatchObject({
    texto: expect.stringContaining('Pedido recebido e confirmado!'),
  });
  expect(previa?.conteudo).toMatchObject({ texto: expect.stringContaining('Quer suco natural?') });
  expect(JSON.stringify(previa)).not.toContain('Confirmar pedido · CONFIRMAR');
  await receber('1 suco natural, sem feijão');
  pedido = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(pedido.solicitacoesCliente?.[0]).toMatchObject({
    texto: '1 suco natural, sem feijão',
    aposImpressao: false,
  });
  const registro = await banco.producao.reservarImpressaoPedido('loja', {
    id: pedido.id,
    revisao: pedido.revisao,
    acao: 'recebido',
  });
  const depois = await receber('mais 1 refrigerante');
  expect((await banco.reservarMensagem('loja', depois))?.conteudo).toMatchObject({
    texto: expect.stringContaining('impressão da primeira comanda já foi iniciada'),
  });
  const correlacao = await banco.producao.concluirImpressaoPedido(
    registro,
    'enviada_impressora',
    'sessao-1',
  );
  expect(correlacao).toBeDefined();
  pedido = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(pedido).toMatchObject({
    estado: 'aprovado',
    producaoEmMs: expect.any(Number),
    solicitacoesCliente: [{ aposImpressao: false }, { aposImpressao: true }],
  });
  expect((await banco.reservarMensagem('loja', correlacao!))?.conteudo).toMatchObject({
    texto: expect.stringContaining('encaminhado para produção'),
  });
});

it.each(['cancelada', 'indeterminada'] as const)(
  'impressão %s não confirma produção nem cria aviso',
  async (resultado) => {
    const pedido = await preparar();
    const registro = await banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    });
    expect(
      await banco.producao.concluirImpressaoPedido(registro, resultado, 'sessao-1'),
    ).toBeUndefined();
    expect((await banco.listarPedidos('loja'))[0]?.pedido.producaoEmMs).toBeUndefined();
  },
);

it('reimpressão após reinício não duplica aviso e recebe novo acréscimo separado', async () => {
  let pedido = await preparar();
  const registro = await banco.producao.reservarImpressaoPedido('loja', {
    id: pedido.id,
    revisao: pedido.revisao,
    acao: 'recebido',
  });
  await banco.producao.concluirImpressaoPedido(registro, 'enviada_impressora', 'sessao-1');
  banco.fechar();
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'teste.sqlite'));
  await receber('mais 1 suco');
  pedido = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(pedido.solicitacoesCliente?.[0]?.aposImpressao).toBe(true);
  const segunda = await banco.producao.reservarImpressaoPedido('loja', {
    id: pedido.id,
    revisao: pedido.revisao,
    acao: 'aprovado',
  });
  expect(
    await banco.producao.concluirImpressaoPedido(segunda, 'enviada_impressora', 'sessao-1'),
  ).toBeUndefined();
});

it('restrição sensível exige atendente e bloqueia impressão direta', async () => {
  await preparar();
  await receber('tenho alergia grave a leite');
  const pedido = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(pedido.requerAtendente).toBe(true);
  expect(pedido.solicitacoesCliente?.[0]?.texto).toContain('alergia');
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    }),
  ).rejects.toThrow('Confira a solicitação');
});

it.each(['retirada', null] as const)(
  'edição humana com modalidade %s revoga recebimento automático e preserva o fluxo manual',
  async (modalidade) => {
    const pedido = await preparar();
    const editado = await banco.editarPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      confirmado: true,
      motivo: 'Ajuste solicitado pelo cliente',
      alteracoes: {
        itens: pedido.itens,
        modalidade,
        endereco: pedido.endereco,
        observacoes: 'Sem feijão',
      },
    });
    expect(editado.pedido.recebidoNaPrevia).toBeUndefined();
    expect(editado.pedido.estado).toBe(modalidade ? 'aguardando_revisao' : 'rascunho');
    if (modalidade) return;
    const registro = await banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: editado.pedido.revisao,
      acao: 'rascunho',
    });
    expect(
      await banco.producao.concluirImpressaoPedido(registro, 'enviada_impressora', 'sessao-1'),
    ).toBeUndefined();
    expect((await banco.obterPedido('loja', pedido.id))?.pedido).toEqual(editado.pedido);
  },
);

it('snapshot de rascunho nunca promove produção mesmo com marca anterior de recebimento', async () => {
  const pedido = await preparar();
  expect(
    await banco.executar((t) =>
      t.salvarPedido!('loja', '5511999999999', {
        ...pedido,
        revisao: pedido.revisao + 1,
        estado: 'rascunho',
        modalidade: null,
      }),
    ),
  ).toMatchObject({ ok: true });
  const registro = await banco.producao.reservarImpressaoPedido('loja', {
    id: pedido.id,
    revisao: pedido.revisao + 1,
    acao: 'rascunho',
  });
  await expect(
    banco.producao.concluirImpressaoPedido(registro, 'enviada_impressora', 'sessao-1'),
  ).resolves.toBeUndefined();
  const atual = (await banco.obterPedido('loja', pedido.id))!.pedido;
  expect(atual.estado).toBe('rascunho');
  expect(atual.producaoEmMs).toBeUndefined();
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: atual.revisao,
      acao: 'rascunho',
    }),
  ).resolves.toBeDefined();
});

it('mensagem observada ainda na fila impede corte da impressão até ser processada', async () => {
  const pedido = await preparar();
  const chegada = await banco.registrarChegada('loja', '5511999999999', Date.now());
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    }),
  ).rejects.toThrow('aguardando processamento');
  expect(
    (
      await criarRecebedorMensagemAtendimento(banco).executar({
        versao: 1,
        canal: 'whatsapp_web',
        lojaId: 'loja',
        contatoId: '5511999999999',
        correlacao: 'fila',
        direcao: 'recebida',
        recebidaEmMs: Date.now(),
        sequenciaRecepcao: chegada,
        conteudo: { tipo: 'texto', texto: 'mais 1 suco' },
      })
    ).ok,
  ).toBe(true);
  const atualizado = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(atualizado.solicitacoesCliente?.[0]?.aposImpressao).toBe(false);
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: atualizado.id,
      revisao: atualizado.revisao,
      acao: 'recebido',
    }),
  ).resolves.toBeDefined();
});
it('mensagem longa exige atendente sem liberar papel nem truncar a lista do pedido', async () => {
  await preparar();
  await receber(`tenho alergia ${'a'.repeat(801)}`);
  const pedido = (await banco.listarPedidos('loja'))[0]!.pedido;
  expect(pedido.requerAtendente).toBe(true);
  expect(pedido.solicitacoesCliente).toBeUndefined();
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    }),
  ).rejects.toThrow('Confira a solicitação');
});
it('duplicata recebida em nova sequência não cria solicitação nem prende a impressão', async () => {
  const pedido = await preparar();
  const chegada = await banco.registrarChegada('loja', '5511999999999', Date.now());
  const resultado = await criarRecebedorMensagemAtendimento(banco).executar({
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: '5511999999999',
    correlacao: 'entrada-7',
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    sequenciaRecepcao: chegada,
    conteudo: { tipo: 'texto', texto: 'retirada' },
  });
  expect(resultado).toMatchObject({ ok: true, value: 'ignorado_duplicado' });
  await expect(
    banco.producao.reservarImpressaoPedido('loja', {
      id: pedido.id,
      revisao: pedido.revisao,
      acao: 'recebido',
    }),
  ).resolves.toBeDefined();
});
