import { describe, expect, it } from 'vitest';
import {
  criarPedidoAssistido,
  pedidoEstaCompleto,
  validarPedidoAssistido,
} from './pedido-assistido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { aplicarPedidoRapido } from './pedido-rapido';
import { aplicarEscolhasIa } from './aplicar-escolhas-ia';
import { perguntarEtapaPedido, resumirPedidoAssistido } from './resumo-pedido';
import { aplicarSemTrocoAgrupado, reconhecerTrocoPedido } from './delivery-quentinhas';
import { validarPublicacaoCardapio } from './publicacao-cardapio';

const prato = {
  id: 'frango',
  nome: 'Frango',
  publicado: true,
  acompanhamentos: ['Arroz'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde', 'Sem salada'],
};
const iniciar = () => criarPedidoAssistido('pedido', '2026-10-17', 1, true);
function pronto() {
  let pedido = iniciar();
  for (const [i, texto] of ['1', '2', '1', '1', '2'].entries())
    pedido = avancarPedidoAssistido(pedido, [prato], texto, i + 2).pedido;
  return pedido;
}

describe('quentinha para entrega ou retirada', () => {
  it('política nova dispensa pagamento na retirada; entrega e pedido antigo continuam exigindo', () => {
    const novo = { ...pronto(), pagamentoNaRetirada: true as const, formaPagamento: null };
    const pronta = aplicarPedidoRapido(novo, [prato], 'retirada', 30)!.pedido;
    expect(pronta.etapa).toBe('confirmacao');
    expect(pedidoEstaCompleto(pronta)).toBe(true);
    expect(
      validarPedidoAssistido({ ...pronta, estado: 'aguardando_revisao' }).formaPagamento,
    ).toBeNull();
    expect(pedidoEstaCompleto({ ...pronta, modalidade: 'entrega', endereco: 'Rua Teste, 1' })).toBe(
      false,
    );
    const { pagamentoNaRetirada: _politica, ...antigo } = pronta;
    expect(pedidoEstaCompleto(antigo)).toBe(false);
    expect(() => validarPedidoAssistido({ ...antigo, pagamentoNaRetirada: false })).toThrow();
    expect(() => validarPedidoAssistido({ ...iniciar(), quantidadePendente: 0 })).toThrow();
    expect(() => validarPedidoAssistido({ ...pronta, quantidadePendente: 1 })).toThrow();
  });
  it('retirada limpa endereço parcial, sem afirmar pagamento ou entrega', () => {
    const novo = { ...pronto(), pagamentoNaRetirada: true as const, enderecoPendente: 'Rua Teste' };
    const pedido = aplicarPedidoRapido(novo, [prato], 'retirada', 30)!.pedido;
    expect(pedido.enderecoPendente).toBeUndefined();
    expect(pedido.formaPagamento).toBeNull();
    expect(pedido.endereco).toBe('');
  });
  it.each([
    'dinheiro, sem troco não',
    'dinheiro, se for sem troco',
    'dinheiro, sem troco?',
    'dinheiro, talvez sem troco',
    'dinheiro, sem troco, para 50',
    '50 em dinheiro, sem troco',
    'dinheiro, sem troco; 50',
    'talvez, sem troco',
    'se precisar, sem troco',
  ])('não preenche declaração incerta ou conflitante: %s', (mensagem) => {
    expect(
      aplicarSemTrocoAgrupado({ ...pronto(), formaPagamento: 'dinheiro' }, mensagem).troco,
    ).toBeUndefined();
  });
  it.each([
    'dinheiro, sem troco',
    'pagamento em dinheiro sem troco',
    'sem farofa...dinheiro...sem troco....OBDA.',
  ])('registra declaração afirmativa local: %s', (mensagem) => {
    expect(
      aplicarSemTrocoAgrupado({ ...pronto(), formaPagamento: 'dinheiro' }, mensagem).troco,
    ).toBe('Sem troco');
  });
  it('MAIS no pagamento preserva a modalidade e abre outro item sem sobrescrever o anterior', () => {
    const atual = pronto();
    const adicional = aplicarPedidoRapido(atual, [prato], 'mais uma quentinha', 21);
    expect(adicional?.pedido).toMatchObject({ etapa: 'prato', modalidade: 'retirada' });
    expect(adicional?.texto).toContain('mesma comanda');
    let pedido = adicional!.pedido;
    for (const [indice, texto] of ['1', '1', '2', '2'].entries())
      pedido = avancarPedidoAssistido(pedido, [prato], texto, indice + 22).pedido;
    expect(pedido.itens).toMatchObject([
      { quantidade: 2, guarnicao: 'Batata', salada: 'Verde' },
      { quantidade: 1, guarnicao: 'Aipim', salada: 'Sem salada' },
    ]);
    expect(pedido.etapa).toBe('pagamento');
    expect(pedido.modalidade).toBe('retirada');
  });
  it('registra QT e pede somente quantidade, sem tamanho ou formatos alternativos', () => {
    const r = avancarPedidoAssistido(iniciar(), [prato], '1', 2);
    expect(r.pedido.itens[0]).toMatchObject({ formato: 'QT', quantidade: null });
    expect(r.texto).toContain('Quantas quentinhas');
    expect(r.texto).not.toMatch(/EX|RF|formato|tamanho/);
    const quantidade = avancarPedidoAssistido(r.pedido, [prato], '2', 3);
    expect(quantidade.pedido).toMatchObject({
      etapa: 'guarnicao',
      itens: [{ quantidade: 2, formato: 'QT' }],
    });
  });
  it.each(['2', 'não', 'cartão', 'PIX', 'maquininha', 'cartão ou PIX', 'Não, cartão ou PIX'])(
    'pagamento %s não pergunta troco nem confirma recebimento',
    (texto) => {
      const atual = pronto();
      expect(atual).toMatchObject({ etapa: 'pagamento', modalidade: 'retirada' });
      expect(perguntarEtapaPedido(atual)).toContain('Vai pagar em dinheiro');
      const r =
        aplicarPedidoRapido(atual, [prato], texto, 20) ??
        avancarPedidoAssistido(atual, [prato], texto, 20);
      expect(r.pedido.etapa).toBe('confirmacao');
      expect(r.pedido.formaPagamento).not.toBe('dinheiro');
      expect(r.pedido.estado).toBe('rascunho');
      expect(r.pedido.troco).toBeUndefined();
    },
  );
  it('dinheiro exige declaração de troco sem calcular preço ou diferença', () => {
    const r = avancarPedidoAssistido(pronto(), [prato], '1', 20);
    expect(r.pedido.etapa).toBe('troco');
    expect(pedidoEstaCompleto(r.pedido)).toBe(false);
    const dinheiro = avancarPedidoAssistido(r.pedido, [prato], 'troco para 50', 21).pedido;
    expect(dinheiro).toMatchObject({
      etapa: 'confirmacao',
      troco: 'Troco para R$ 50,00',
      formaPagamento: 'dinheiro',
    });
    expect(pedidoEstaCompleto(dinheiro)).toBe(true);
    expect(resumirPedidoAssistido(dinheiro)).toContain('Troco para R$ 50,00');
    expect(avancarPedidoAssistido(r.pedido, [prato], 'sem troco', 21).pedido.troco).toBe(
      'Sem troco',
    );
    expect(avancarPedidoAssistido(r.pedido, [prato], 'talvez 50', 21).pedido.troco).toBeUndefined();
  });
  it('retirada no local não significa consumo no local e dinheiro antecipado não é perdido', () => {
    const atual = avancarPedidoAssistido(iniciar(), [prato], '1', 2).pedido;
    const r = aplicarPedidoRapido(atual, [prato], 'retirada no local, dinheiro', 3)!;
    expect(r.exigeHumano).toBe(false);
    expect(r.pedido).toMatchObject({
      modalidade: 'retirada',
      formaPagamento: 'dinheiro',
      etapa: 'quantidade',
    });
  });
  it.each([
    '1 EX',
    '1 RF',
    'executivo',
    'refeição',
    'reservar uma mesa',
    'consumo no local',
    'local',
    'quero local',
  ])('encaminha %s para pessoa, preservando as escolhas', (mensagem) => {
    const atual = avancarPedidoAssistido(iniciar(), [prato], '1', 2).pedido;
    const r = avancarPedidoAssistido(atual, [prato], mensagem, 3);
    expect(r.exigeHumano).toBe(true);
    expect(r.pedido.itens).toEqual(atual.itens);
    expect(aplicarPedidoRapido(atual, [prato], mensagem, 3)).toBeUndefined();
  });
  it('domínio recusa formato/modalidade incompatíveis, inclusive vindos da IA', () => {
    const atual = avancarPedidoAssistido(iniciar(), [prato], '1', 2).pedido;
    expect(
      aplicarEscolhasIa({
        pedido: atual,
        pratos: [prato],
        mensagem: 'EX',
        escolhas: [{ campo: 'formato', valor: 'EX', trecho: 'EX' }],
        agora: 3,
      }),
    ).toBeUndefined();
    expect(() => validarPedidoAssistido({ ...atual, modalidade: 'local' })).toThrow();
    expect(() =>
      validarPedidoAssistido({
        ...atual,
        itens: atual.itens.map((i) => ({ ...i, formato: 'EX' })),
      }),
    ).toThrow();
    expect(
      validarPedidoAssistido({ ...atual, estado: 'aprovado', liberadoManualmente: true }).troco,
    ).toBeUndefined();
  });
  it('configuração explícita mantém o roteiro completo e histórico não é convertido', () => {
    expect(
      validarPublicacaoCardapio({
        data: '2026-10-17',
        opcoesPedidos: '',
        somenteQuentinhas: false,
      }),
    ).toMatchObject({ somenteQuentinhas: false });
    expect(() =>
      validarPublicacaoCardapio({
        data: '2026-10-17',
        opcoesPedidos: '',
        somenteQuentinhas: 'sim',
      }),
    ).toThrow();
    let anterior = criarPedidoAssistido('antigo', '2026-10-17', 1);
    for (const texto of ['1', '1', 'EX'])
      anterior = avancarPedidoAssistido(anterior, [prato], texto, 2).pedido;
    expect(anterior.itens[0]?.formato).toBe('EX');
  });
  it.each(['-50', '50 ou 100', '100,999', 'talvez 50', '0', '10001'])(
    'não presume troco a partir de %s',
    (valor) => {
      expect(reconhecerTrocoPedido(valor)).toBeUndefined();
    },
  );
});
