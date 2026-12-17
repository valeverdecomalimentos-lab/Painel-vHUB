import { expect, it } from 'vitest';
import {
  validarConsultaPedidos,
  validarEntradaEdicaoPedido,
  validarHistoricoPedido,
  validarReferenciaPedido,
} from './gestao-pedidos-atendimento';
import {
  validarIdentidadeContato,
  rotuloContatoAtendimento,
} from './identidade-contato-atendimento';
import { criarPedidoAssistido } from '../domains/atendimento/pedido-assistido';
import {
  validarEntradaRevisaoPedido,
  validarEntradaImpressaoPedido,
  validarResultadoPedido,
} from './pedidos-atendimento';

it('consulta antiga é compatível e cursor é estrito, sem loja ou autoridade financeira', () => {
  expect(validarConsultaPedidos(undefined)).toEqual({ grupo: 'todos' });
  for (const grupo of ['cozinha', 'conferencia', 'rascunhos'])
    expect(validarConsultaPedidos({ grupo })).toEqual({ grupo });
  expect(
    validarConsultaPedidos({ grupo: 'abertos', antesDe: { id: 'p', atualizadoEmMs: 10 } }),
  ).toEqual({ grupo: 'abertos', antesDe: { id: 'p', atualizadoEmMs: 10 } });
  for (const entrada of [
    { grupo: 'abertos', lojaId: 'outra' },
    { grupo: 'invalidos' },
    { grupo: 'todos', antesDe: { id: 'p', atualizadoEmMs: -1 } },
    { grupo: 'todos', antesDe: undefined },
  ])
    expect(() => validarConsultaPedidos(entrada)).toThrow();
  expect(() => validarReferenciaPedido({ id: 'p', revisao: 1, lojaId: 'outra' })).toThrow();
  expect(() =>
    validarReferenciaPedido({ id: 'p', revisao: Number.MAX_SAFE_INTEGER + 1 }),
  ).toThrow();
});
it('edição aceita pendências e exige confirmação humana, motivo e campos permitidos', () => {
  const rascunho = criarPedidoAssistido('p', '2026-10-11', 10);
  const entrada = {
    id: 'p',
    revisao: 0,
    confirmado: true,
    motivo: 'Cliente solicitou',
    alteracoes: { itens: rascunho.itens, modalidade: 'retirada', endereco: '', observacoes: '' },
  };
  expect(() => validarEntradaEdicaoPedido(entrada)).not.toThrow();
  expect(() => validarEntradaEdicaoPedido({ ...entrada, confirmado: false })).toThrow();
  expect(() => validarEntradaEdicaoPedido({ ...entrada, motivo: 'Motivo\nforjado' })).toThrow();
  expect(() => validarEntradaEdicaoPedido({ ...entrada, preco: 100 })).toThrow();
});
it('histórico rejeita campos extras, instante divergente e tamanho acima do limite', () => {
  const pedido = criarPedidoAssistido('p', '2026-10-11', 10);
  const movimento = { acao: 'criado', origem: 'cliente', motivo: '', registradoEmMs: 10, pedido };
  expect(validarHistoricoPedido([movimento])).toEqual([movimento]);
  const automatico = { ...movimento, acao: 'imprimir', origem: 'automacao_local' };
  expect(validarHistoricoPedido([automatico])).toEqual([automatico]);
  expect(() => validarHistoricoPedido([{ ...movimento, registradoEmMs: 11 }])).toThrow();
  expect(() => validarHistoricoPedido([{ ...movimento, chave: 'segredo-sintetico' }])).toThrow();
  expect(() => validarHistoricoPedido(Array.from({ length: 201 }, () => movimento))).toThrow();
});
it('identidade exige telefone verificável para nome e jamais exibe LID como celular', () => {
  expect(validarIdentidadeContato({ nome: ' Cliente ', telefone: '5511999999999' })).toEqual({
    nome: 'Cliente',
    telefone: '5511999999999',
  });
  expect(rotuloContatoAtendimento('123456789@lid')).toBe('Contato sem telefone verificado');
  expect(rotuloContatoAtendimento('5511999999999')).toBe('5511999999999');
  for (const valor of [
    { nome: 'Cliente', telefone: null },
    { nome: null, telefone: '123@lid' },
    { nome: 'Cliente\nforjado', telefone: '5511999999999' },
    { nome: null, telefone: null, id: '1' },
  ])
    expect(() => validarIdentidadeContato(valor)).toThrow();
});

it('retomada exige confirmação e só participa de cancelamento/conclusão, nunca impressão', () => {
  const retomadaBot = { contatoId: '123456789@lid', ultimaInteracaoEmMs: 10, confirmado: true };
  for (const acao of ['cancelar', 'concluir']) {
    const entrada = { id: 'p', revisao: 1, acao, retomadaBot };
    expect(validarEntradaRevisaoPedido(entrada)).toEqual(entrada);
    expect(() => validarEntradaImpressaoPedido(entrada)).toThrow();
  }
  for (const valor of [
    undefined,
    null,
    false,
    { ...retomadaBot, confirmado: false },
    { ...retomadaBot, lojaId: 'outra' },
    { ...retomadaBot, ultimaInteracaoEmMs: -1 },
  ])
    expect(() =>
      validarEntradaRevisaoPedido({ id: 'p', revisao: 0, acao: 'cancelar', retomadaBot: valor }),
    ).toThrow();
  expect(() =>
    validarEntradaRevisaoPedido({ id: 'p', revisao: 0, acao: 'aprovar', retomadaBot }),
  ).toThrow();
  expect(validarEntradaImpressaoPedido({ id: 'p', revisao: 1, acao: 'aprovado' })).toEqual({
    id: 'p',
    revisao: 1,
    acao: 'aprovado',
  });
});

it('metadata de pausa é aditiva, mínima e validada no retorno', () => {
  const valor = { contatoId: '123456789@lid', pedido: criarPedidoAssistido('p', '2026-10-12', 10) };
  expect(validarResultadoPedido({ ok: true, valor })).toEqual({ ok: true, valor });
  expect(
    validarResultadoPedido({
      ok: true,
      valor: { ...valor, conversaSuspensa: { ultimaInteracaoEmMs: 10 } },
    }),
  ).toMatchObject({ valor: { conversaSuspensa: { ultimaInteracaoEmMs: 10 } } });
  for (const conversaSuspensa of [
    null,
    {},
    { ultimaInteracaoEmMs: -1 },
    { ultimaInteracaoEmMs: 10, confirmado: true },
  ])
    expect(() =>
      validarResultadoPedido({ ok: true, valor: { ...valor, conversaSuspensa } }),
    ).toThrow();
});
