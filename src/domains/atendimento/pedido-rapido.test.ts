import { describe, expect, it } from 'vitest';
import { criarPedidoAssistido } from './pedido-assistido';
import { perguntarEtapaPedido } from './resumo-pedido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { resolverEscolha } from './escolhas-pedido';
import { aplicarPedidoRapido } from './pedido-rapido';
const prato = {
  id: 'frango',
  nome: 'Frango Grelhado',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim frito', 'Purê'],
  opcoesSalada: ['Verde', 'Mista', 'Vinagrete'],
};
function selecionado() {
  return avancarPedidoAssistido(criarPedidoAssistido('p', '2026-10-12', 1), [prato], '1', 2).pedido;
}
describe('pedido rápido sem IA e sem suposições', () => {
  it('sem vinagrete não significa Sem Salada nem seleciona a opção negada', () => {
    const cardapio = {
      ...prato,
      nome: 'Isca de Peixe - Linguado',
      opcoesSalada: ['Salada Verde', 'Vinagrete', 'Sem Salada'],
    };
    const atual = criarPedidoAssistido('p', '2026-10-22', 1, true);
    const r = aplicarPedidoRapido(atual, [cardapio], 'Isca de peixe sem vinagrete', 2)!;
    expect(r).toMatchObject({
      exigeHumano: false,
      pedido: { itens: [{ salada: null, observacoes: 'sem vinagrete' }] },
    });
  });
  it('pagamento antecipado no pedido de endereço não vira endereço de entrega', () => {
    const atual = { ...selecionado(), etapa: 'endereco' as const, modalidade: 'entrega' as const };
    const r = aplicarPedidoRapido(atual, [prato], 'Pagamento no pix', 3)!;
    expect(r.pedido.endereco).toBe('');
    expect(r.pedido.formaPagamento).toBe('pix');
  });
  it('preserva o fluxo próprio de pagamento do hortifruti', () => {
    expect(
      aplicarPedidoRapido(
        {
          ...criarPedidoAssistido('p', '2026-10-17', 1),
          setor: 'hortifruti',
          etapa: 'pagamento',
          listaHortifruti: '2 bananas',
          modalidade: 'retirada',
        },
        [],
        'PIX',
        2,
      ),
    ).toBeUndefined();
  });
  it.each([
    'não tenho pix',
    'não consigo pagar em dinheiro',
    'não posso buscar',
    'talvez retirada',
    'se aceitar pix',
    'pix não tenho',
    'pix, não tenho',
    'pix. não tenho',
  ])('preserva preferências quando negadas ou incertas: %s', (mensagem) => {
    const r = aplicarPedidoRapido(selecionado(), [prato], mensagem, 3)!;
    expect(r.exigeHumano).toBe(true);
    expect(r.pedido.modalidade).toBeNull();
    expect(r.pedido.formaPagamento).toBeNull();
  });
  it('aproveita escolhas agrupadas, retirada e pagamento sem repetir perguntas', () => {
    const r = aplicarPedidoRapido(
      criarPedidoAssistido('p', '2026-10-12', 1),
      [prato],
      'Quero 2QT de Frango Grelhado com aipim e verde, retirada, PIX',
      2,
    )!;
    expect(r.exigeHumano).toBe(false);
    expect(r.pedido).toMatchObject({
      estado: 'rascunho',
      etapa: 'confirmacao',
      modalidade: 'retirada',
      formaPagamento: 'pix',
      itens: [{ quantidade: 2, formato: 'QT', guarnicao: 'Aipim frito', salada: 'Verde' }],
    });
  });
  it('guarda entrega e pagamento antecipados, pergunta apenas o que ainda falta', () => {
    const inicial = aplicarPedidoRapido(selecionado(), [prato], 'entrega, dinheiro', 3)!.pedido;
    expect(inicial).toMatchObject({
      etapa: 'quantidade',
      modalidade: 'entrega',
      formaPagamento: 'dinheiro',
    });
    const pronto = aplicarPedidoRapido(inicial, [prato], '1qt com aipim e verde', 4)!.pedido;
    expect(pronto.etapa).toBe('endereco');
    expect(pronto.endereco).toBe('');
    let numerico = aplicarPedidoRapido(selecionado(), [prato], 'retirada dinheiro', 3)!.pedido;
    for (const [n, resposta] of ['1', 'QT', '1', '1'].entries())
      numerico = avancarPedidoAssistido(numerico, [prato], resposta, 4 + n).pedido;
    expect(numerico.etapa).toBe('confirmacao');
  });
  it('não escolhe parcialmente entre pagamentos ou modalidades conflitantes', () => {
    const r = aplicarPedidoRapido(selecionado(), [prato], 'retirada entrega pix dinheiro', 3)!;
    expect(r.exigeHumano).toBe(true);
    expect(r.pedido.modalidade).toBeNull();
    expect(r.pedido.formaPagamento).toBeNull();
  });
  it.each(['1qt', '2QT', '3ex', '1rf'])(
    'aceita quantidade/formato compacto explicitamente escritos: %s',
    (mensagem) => {
      const pedido = aplicarPedidoRapido(selecionado(), [prato], mensagem, 3)!.pedido;
      expect(pedido.etapa).toBe('guarnicao');
      expect(pedido.itens[0]?.quantidade).toBe(Number(mensagem.slice(0, 1)));
      expect(pedido.itens[0]?.formato).toBe(mensagem.slice(1).toUpperCase());
    },
  );
  it('quentinha sem quantidade guarda formato e pergunta somente quantas', () => {
    const pedido = aplicarPedidoRapido(selecionado(), [prato], 'Quentinha', 3)!.pedido;
    expect(pedido).toMatchObject({
      etapa: 'quantidade',
      itens: [{ formato: 'QT', quantidade: null }],
    });
    expect(perguntarEtapaPedido(pedido)).toContain('Envie só a quantidade');
    expect(perguntarEtapaPedido(pedido)).not.toContain('qual o formato');
    const salada = aplicarPedidoRapido(pedido, [prato], 'Verde', 4)!.pedido;
    expect(salada).toMatchObject({
      etapa: 'quantidade',
      itens: [{ salada: 'Verde', formato: 'QT', quantidade: null }],
    });
    const quantidade = aplicarPedidoRapido(salada, [prato], 'Uma pessoa..', 5)!.pedido;
    expect(quantidade.itens[0]).toMatchObject({ quantidade: 1, formato: 'QT', salada: 'Verde' });
    expect(quantidade.itens[0]?.observacoes).toContain('Uma pessoa');
    expect(quantidade.estado).toBe('rascunho');
  });
  it.each(['EX', 'RF'])('pessoas não são convertidas em unidades no formato %s', (formato) => {
    const pedido = aplicarPedidoRapido(selecionado(), [prato], formato, 3)!.pedido;
    expect(aplicarPedidoRapido(pedido, [prato], 'Uma pessoa', 4)).toBeUndefined();
    expect(pedido.itens[0]?.quantidade).toBeNull();
  });
  it.each(['1qt e 2ex', '2qt e 3qt', '1qt ou 2qt'])(
    'compactação não burla ambiguidade ou escolhe parcialmente: %s',
    (mensagem) => {
      const atual = selecionado();
      const resultado = aplicarPedidoRapido(atual, [prato], mensagem, 3)!;
      expect(resultado.exigeHumano).toBe(true);
      expect(resultado.pedido.itens).toEqual(atual.itens);
    },
  );
  it('número da guarnição não altera quantidade já preenchida', () => {
    const pedido = aplicarPedidoRapido(selecionado(), [prato], '2qt', 3)!.pedido;
    const escolhido = avancarPedidoAssistido(pedido, [prato], '1', 4).pedido;
    expect(escolhido.itens[0]).toMatchObject({ quantidade: 2, guarnicao: 'Batata frita' });
  });
  it('preenche quantidade/formato e duas escolhas em somente duas mensagens e uma revisão por evento', () => {
    const quantidade = aplicarPedidoRapido(selecionado(), [prato], '2 QT', 3);
    expect(quantidade?.pedido).toMatchObject({ etapa: 'guarnicao', revisao: 2 });
    expect(quantidade?.pedido.itens[0]).toMatchObject({ quantidade: 2, formato: 'QT' });
    if (!quantidade) throw new Error('Quantidade não aplicada.');
    const escolhas = aplicarPedidoRapido(quantidade.pedido, [prato], 'Aipim e Verde', 4);
    expect(escolhas?.pedido).toMatchObject({ etapa: 'modalidade', revisao: 3 });
    expect(escolhas?.pedido.itens[0]).toMatchObject({ guarnicao: 'Aipim frito', salada: 'Verde' });
  });
  it('aceita G2 S3 mas não aplica par parcialmente inválido', () => {
    const atual = aplicarPedidoRapido(selecionado(), [prato], '2 QT', 3)!.pedido;
    expect(aplicarPedidoRapido(atual, [prato], 'G2 S3', 4)?.pedido.itens[0]).toMatchObject({
      guarnicao: 'Aipim frito',
      salada: 'Vinagrete',
    });
    expect(aplicarPedidoRapido(atual, [prato], 'G2 S9', 4)).toBeUndefined();
  });
  it('mensagem completa preserva observação e FINALIZAR não descarta o que já foi dito', () => {
    const pedido = aplicarPedidoRapido(
      criarPedidoAssistido('p', '2026-10-12', 1),
      [prato],
      'Quero duas quentinhas de Frango Grelhado com aipim e salada verde, feijão separado',
      2,
    )!.pedido;
    expect(pedido.itens[0]).toMatchObject({ quantidade: 2, formato: 'QT', salada: 'Verde' });
    expect(pedido.itens[0]?.observacoes).toContain('feijão separado');
    const finalizado = avancarPedidoAssistido(pedido, [prato], 'FINALIZAR', 3).pedido;
    expect(finalizado.etapa).toBe('modalidade');
    expect(finalizado.itens[0]?.observacoes).toBe(pedido.itens[0]?.observacoes);
  });
  it('nome abreviado só resolve alternativa única, sem escolher várias juntas', () => {
    expect(resolverEscolha(prato.opcoesGuarnicao, 'aipim')).toBe('Aipim frito');
    expect(resolverEscolha(['Aipim frito', 'Aipim cozido'], 'aipim')).toBeUndefined();
    expect(resolverEscolha(['Batata frita ou Aipim Frito'], 'Aipim')).toBeUndefined();
  });
  it.each(['Quero 2 QT, tenho alergia', 'Quero 2 QT, qual o preço?'])(
    'não automatiza restrição, dúvida ou negação: %s',
    (mensagem) => {
      expect(
        aplicarPedidoRapido(criarPedidoAssistido('p', '2026-10-12', 1), [prato], mensagem, 2),
      ).toBeUndefined();
    },
  );
  it('não seleciona prato negado e pede conferência sem perder a mensagem', () => {
    const resultado = aplicarPedidoRapido(
      criarPedidoAssistido('p', '2026-10-12', 1),
      [prato],
      'não quero Frango Grelhado',
      2,
    )!;
    expect(resultado.exigeHumano).toBe(true);
    expect(resultado.pedido.itens).toHaveLength(0);
    expect(resultado.pedido.observacoes).toContain('não quero Frango Grelhado');
  });
  it('detalhe acima do limite do item exige humano sem preencher parcialmente', () => {
    const atual = selecionado();
    const mensagem = '2 QT com Aipim e Verde, embalagem ' + 'a'.repeat(220);
    const resultado = aplicarPedidoRapido(atual, [prato], mensagem, 3)!;
    expect(resultado.exigeHumano).toBe(true);
    expect(resultado.pedido.itens).toEqual(atual.itens);
    expect(resultado.pedido.observacoes).toContain(mensagem);
  });
  it.each(['2 QT e 3 EX', '2 unidades e 3 unidades', '2 QT com salada Verde, sem feijao e Aipim'])(
    'encaminha ambiguidade %s sem preencher parcialmente',
    (mensagem) => {
      const atual = selecionado();
      const resultado = aplicarPedidoRapido(atual, [prato], mensagem, 3)!;
      expect(resultado.exigeHumano).toBe(true);
      expect(resultado.pedido.itens).toEqual(atual.itens);
      expect(resultado.pedido.observacoes).toContain(mensagem);
    },
  );
  it('permite escolhas positivas e preserva negação final separada', () => {
    const resultado = aplicarPedidoRapido(
      selecionado(),
      [prato],
      '2 QT com Aipim e Verde, sem feijão',
      3,
    )!;
    expect(resultado.exigeHumano).toBe(false);
    expect(resultado.pedido.itens[0]).toMatchObject({
      quantidade: 2,
      guarnicao: 'Aipim frito',
      salada: 'Verde',
    });
    expect(resultado.pedido.itens[0]?.observacoes).toContain('sem feijão');
  });
  it.each([
    '2 QT com Aipim e Verde e 1 Coca',
    '2 QT com Aipim e Verde, entregar às 12h',
    '2 QT com Aipim e Verde, separar embalagens',
  ])('preserva detalhe não consumido pelo parser: %s', (mensagem) => {
    const resultado = aplicarPedidoRapido(selecionado(), [prato], mensagem, 3)!;
    expect(resultado.pedido.itens[0]?.observacoes).toContain(mensagem);
    expect(resultado.pedido.estado).toBe('rascunho');
  });
});
