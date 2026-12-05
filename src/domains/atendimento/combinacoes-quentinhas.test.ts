import { describe, expect, it } from 'vitest';
import { aplicarPedidoRapido } from './pedido-rapido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { criarPedidoAssistido, validarPedidoAssistido } from './pedido-assistido';
import { perguntarEtapaPedido } from './resumo-pedido';

const bisteca = {
  id: 'bisteca',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim'],
  opcoesSalada: ['Verde', 'Mista'],
};
const peixe = { ...bisteca, id: 'peixe', nome: 'Peixe' };
const pratos = [bisteca, peixe];
const iniciar = () => criarPedidoAssistido('pedido', '2026-12-05', 1, true);

describe('combinações individuais de quentinhas', () => {
  it.each(['1 bisteca', 'uma de bisteca'])(
    'reconhece quantidade literal antes do prato: %s',
    (mensagem) => {
      expect(aplicarPedidoRapido(iniciar(), pratos, mensagem, 2)?.pedido.itens[0]?.quantidade).toBe(
        1,
      );
    },
  );

  it('consome modalidade natural sem anotá-la como observação do item', () => {
    const inicial = aplicarPedidoRapido(
      iniciar(),
      pratos,
      '1 bisteca com batata frita e salada verde',
      2,
    )!.pedido;
    const resultado = aplicarPedidoRapido(inicial, pratos, 'retirada na loja', 3);
    expect(resultado?.pedido.modalidade).toBe('retirada');
    expect(resultado?.pedido.itens[0]?.observacoes).toBe('');
  });

  it('mantém modalidade e pagamento declarados junto com múltiplos pratos', () => {
    const resultado = aplicarPedidoRapido(
      iniciar(),
      pratos,
      '1 bisteca com batata frita e verde; 1 peixe com aipim e mista para retirada, pagamento em PIX',
      2,
    );
    expect(resultado?.pedido).toMatchObject({ modalidade: 'retirada', formaPagamento: 'pix' });
  });

  it('não achata pedido com segundo prato desconhecido', () => {
    const resultado = aplicarPedidoRapido(iniciar(), pratos, '1 bisteca e 1 camarão', 2);
    expect(resultado?.exigeHumano).toBe(false);
    expect(resultado?.pedido.itens).toEqual([]);
    expect(resultado?.texto).toContain('separar');
  });

  it('não aplica restrição conjunta somente à última linha', () => {
    const resultado = aplicarPedidoRapido(
      iniciar(),
      pratos,
      '1 bisteca e 1 peixe, ambas sem feijão',
      2,
    );
    expect(resultado?.pedido.itens).toEqual([]);
  });

  it('restaura a combinação pendente após persistência e não copia observação do peixe à bisteca', () => {
    const resultado = aplicarPedidoRapido(iniciar(), pratos, '1 bisteca e 1 peixe sem feijão', 2)!;
    const reaberto = validarPedidoAssistido(JSON.parse(JSON.stringify(resultado.pedido)));
    expect(reaberto.itemEmMontagem).toBe(0);
    expect(reaberto.itens[0]?.observacoes).toBe('');
    expect(reaberto.itens[1]?.observacoes).toBe('sem feijão');
    expect(perguntarEtapaPedido(reaberto)).toContain('Bisteca');
  });

  it('separa pratos e conserva a observação somente na combinação correspondente', () => {
    const resultado = aplicarPedidoRapido(
      iniciar(),
      pratos,
      '1 bisteca com batata frita e salada verde; 1 peixe com aipim e salada mista sem feijão',
      2,
    );
    expect(resultado?.exigeHumano).toBe(false);
    expect(resultado?.pedido.itens).toMatchObject([
      {
        prato: { id: 'bisteca' },
        quantidade: 1,
        guarnicao: 'Batata frita',
        salada: 'Verde',
        observacoes: '',
      },
      {
        prato: { id: 'peixe' },
        quantidade: 1,
        guarnicao: 'Aipim',
        salada: 'Mista',
        observacoes: 'sem feijão',
      },
    ]);
    expect(resultado?.pedido.etapa).toBe('modalidade');
  });

  it('pergunta e preenche cada combinação sem aplicar a mesma escolha nas duas', () => {
    const primeiro = aplicarPedidoRapido(iniciar(), pratos, '1 bisteca e 1 peixe', 2)!;
    expect(primeiro.pedido.itens).toHaveLength(2);
    expect(perguntarEtapaPedido(primeiro.pedido)).toContain('Bisteca Suína');
    const batata = avancarPedidoAssistido(primeiro.pedido, pratos, 'Batata frita', 3).pedido;
    const verde = avancarPedidoAssistido(batata, pratos, 'Verde', 4).pedido;
    expect(perguntarEtapaPedido(verde)).toContain('Peixe');
    expect(verde.itens[1]?.guarnicao).toBeNull();
    const aipim = avancarPedidoAssistido(verde, pratos, 'Aipim', 5).pedido;
    const mista = avancarPedidoAssistido(aipim, pratos, 'Mista', 6).pedido;
    expect(mista.itens.map((item) => [item.guarnicao, item.salada])).toEqual([
      ['Batata frita', 'Verde'],
      ['Aipim', 'Mista'],
    ]);
    expect(validarPedidoAssistido(JSON.parse(JSON.stringify(mista)))).toEqual(mista);
  });

  it('divide duas unidades do mesmo prato em duas combinações sem acrescentar unidades', () => {
    const inicial = aplicarPedidoRapido(iniciar(), pratos, 'duas quentinhas de bisteca', 2)!.pedido;
    const resultado = aplicarPedidoRapido(
      inicial,
      pratos,
      'uma com batata frita e salada verde e outra com aipim e salada mista sem feijão',
      3,
    );
    expect(resultado?.exigeHumano).toBe(false);
    expect(resultado?.pedido.itens).toHaveLength(2);
    expect(resultado?.pedido.itens.map((item) => item.quantidade)).toEqual([1, 1]);
    expect(resultado?.pedido.itens[0]?.observacoes).toBe('');
    expect(resultado?.pedido.itens[1]?.observacoes).toBe('sem feijão');
  });

  it('divide três unidades em grupos de uma e duas, conservando a quantidade total', () => {
    const inicial = aplicarPedidoRapido(iniciar(), pratos, 'três quentinhas de bisteca', 2)!.pedido;
    const resultado = aplicarPedidoRapido(inicial, pratos, '1 com batata frita e 2 com aipim', 3);
    expect(resultado?.pedido.itens.map((item) => [item.quantidade, item.guarnicao])).toEqual([
      [1, 'Batata frita'],
      [2, 'Aipim'],
    ]);
  });

  it('aceita a frase natural com quantidade em número e palavra', () => {
    const resultado = aplicarPedidoRapido(iniciar(), pratos, '1 bisteca e uma de peixe', 2);
    expect(resultado?.pedido.itens.map((item) => [item.prato.id, item.quantidade])).toEqual([
      ['bisteca', 1],
      ['peixe', 1],
    ]);
  });

  it('esclarece distribuição incompleta sem perder o grupo original', () => {
    const inicial = aplicarPedidoRapido(iniciar(), pratos, 'três quentinhas de bisteca', 2)!.pedido;
    const resultado = aplicarPedidoRapido(
      inicial,
      pratos,
      'uma com batata frita e outra com aipim',
      3,
    );
    expect(resultado?.exigeHumano).toBe(false);
    expect(resultado?.texto).toContain('3');
    expect(resultado?.pedido.itens).toEqual(inicial.itens);
  });

  it('direciona restrição tardia ao peixe mesmo enquanto pergunta pela bisteca', () => {
    const inicial = aplicarPedidoRapido(iniciar(), pratos, '1 bisteca e 1 peixe', 2)!.pedido;
    const resultado = aplicarPedidoRapido(inicial, pratos, 'a de peixe sem feijão', 3);
    expect(resultado?.pedido.itens[0]?.observacoes).toBe('');
    expect(resultado?.pedido.itens[1]?.observacoes).toBe('sem feijão');
  });

  it.each(['uma delas sem feijão', 'uma sem feijão'])(
    'pede escopo sem aplicar restrição ao grupo: %s',
    (mensagem) => {
      const inicial = aplicarPedidoRapido(
        iniciar(),
        pratos,
        'duas quentinhas de bisteca',
        2,
      )!.pedido;
      const resultado = aplicarPedidoRapido(inicial, pratos, mensagem, 3);
      expect(resultado?.pedido.itens).toEqual(inicial.itens);
      expect(resultado?.exigeHumano).toBe(false);
    },
  );

  it('valida índices e contador novos, preservando histórico sem esses campos', () => {
    const inicial = iniciar();
    expect(validarPedidoAssistido(inicial)).toEqual(inicial);
    expect(() => validarPedidoAssistido({ ...inicial, itemEmMontagem: 0 })).toThrow();
    expect(() => validarPedidoAssistido({ ...inicial, tentativasSemAvanco: 4 })).toThrow();
  });
});
