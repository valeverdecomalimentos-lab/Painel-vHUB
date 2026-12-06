import { describe, expect, it } from 'vitest';
import { aplicarPedidoRapido } from './pedido-rapido';
import { avancarPedidoAssistido } from './avancar-pedido';
import {
  criarPedidoAssistido,
  validarPedidoAssistido,
  pedidoEstaCompleto,
} from './pedido-assistido';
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
  it.each([
    'caso tenha 1 bisteca e 1 peixe',
    'se for possível 1 bisteca e 1 peixe',
    'minha dúvida é 1 bisteca e 1 peixe',
  ])('não descarta prefixo não afirmativo antes das quantidades: %s', (mensagem) => {
    const resultado = aplicarPedidoRapido(iniciar(), pratos, mensagem, 2);
    expect(resultado?.pedido.itens).toEqual([]);
    expect(resultado?.pedido.esclarecimentoPendente).toBe(true);
    expect(resultado?.pedido.solicitacaoInicial).toContain(mensagem);
  });

  it('aceita saudação e pedido afirmativo antes das quantidades', () => {
    const resultado = aplicarPedidoRapido(
      iniciar(),
      pratos,
      'bom dia, quero 1 bisteca e 1 peixe',
      2,
    );
    expect(resultado?.pedido.itens.map((item) => item.quantidade)).toEqual([1, 1]);
  });

  it('mantém pendência no reinício e na escolha de modalidade até nova combinação explícita', () => {
    const grupo = {
      ...iniciar(),
      pagamentoNaRetirada: true as const,
      etapa: 'modalidade' as const,
      itens: [
        {
          prato: bisteca,
          quantidade: 2,
          formato: 'QT',
          guarnicao: 'Batata frita',
          salada: 'Verde',
          observacoes: '',
        },
      ],
    };
    const incerto = aplicarPedidoRapido(
      grupo,
      pratos,
      'não quero 2 bistecas, quero 1 bisteca e 1 peixe',
      2,
    )!.pedido;
    const reiniciado = validarPedidoAssistido(JSON.parse(JSON.stringify(incerto)));
    expect(reiniciado.esclarecimentoPendente).toBe(true);
    const modalidade = aplicarPedidoRapido(reiniciado, pratos, 'retirada', 3)!.pedido;
    expect(modalidade.esclarecimentoPendente).toBe(true);
    expect(pedidoEstaCompleto(modalidade)).toBe(false);
    expect(perguntarEtapaPedido(modalidade)).toContain('esclarecer');
    const resolvido = aplicarPedidoRapido(
      modalidade,
      pratos,
      '1 bisteca com batata frita e verde; 1 peixe com aipim e mista',
      4,
    )!.pedido;
    expect(Object.hasOwn(resolvido, 'esclarecimentoPendente')).toBe(false);
    expect(resolvido.modalidade).toBe('retirada');
    expect(resolvido.itens).toHaveLength(2);
    expect(pedidoEstaCompleto(resolvido)).toBe(true);
  });

  it.each([
    'não quero 1 bisteca e 1 peixe',
    'talvez 1 bisteca e 1 peixe',
    'se tiver 1 bisteca e 1 peixe',
    'nem 1 bisteca nem 1 peixe',
  ])('não transforma negação ou condição global em itens afirmativos: %s', (mensagem) => {
    const resultado = aplicarPedidoRapido(iniciar(), pratos, mensagem, 2);
    expect(resultado?.pedido.itens).toEqual([]);
    expect(resultado?.pedido.solicitacaoInicial).toContain(mensagem);
    expect(resultado?.exigeHumano).toBe(false);
    expect(resultado?.texto).toContain('confirmar');
  });

  it('conserva salada e observação comuns ao separar um grupo com dados já preenchidos', () => {
    const inicial = {
      ...iniciar(),
      etapa: 'modalidade' as const,
      itens: [
        {
          prato: bisteca,
          quantidade: 2,
          formato: 'QT',
          guarnicao: 'Batata frita',
          salada: 'Verde',
          observacoes: 'sem feijão',
        },
      ],
    };
    const resultado = aplicarPedidoRapido(
      inicial,
      pratos,
      '1 bisteca com batata frita e 1 bisteca com aipim',
      2,
    );
    expect(
      resultado?.pedido.itens.map((item) => [
        item.quantidade,
        item.guarnicao,
        item.salada,
        item.observacoes,
      ]),
    ).toEqual([
      [1, 'Batata frita', 'Verde', 'sem feijão'],
      [1, 'Aipim', 'Verde', 'sem feijão'],
    ]);
  });

  it('esclarece observações conflitantes em uma divisão relativa sem apagar o grupo', () => {
    const inicial = {
      ...iniciar(),
      etapa: 'modalidade' as const,
      itens: [
        {
          prato: bisteca,
          quantidade: 2,
          formato: 'QT',
          guarnicao: 'Batata frita',
          salada: 'Verde',
          observacoes: 'feijão separado',
        },
      ],
    };
    const resultado = aplicarPedidoRapido(inicial, pratos, 'uma sem feijão e outra com aipim', 2);
    expect(resultado?.pedido.itens).toEqual(inicial.itens);
    expect(resultado?.texto).toContain('separar');
  });

  it('não distribui a observação do grupo entre pratos diferentes por suposição', () => {
    const inicial = {
      ...iniciar(),
      etapa: 'modalidade' as const,
      itens: [
        {
          prato: bisteca,
          quantidade: 2,
          formato: 'QT',
          guarnicao: 'Batata frita',
          salada: 'Verde',
          observacoes: 'sem feijão',
        },
      ],
    };
    const resultado = aplicarPedidoRapido(inicial, pratos, '1 bisteca e 1 peixe', 2);
    expect(resultado?.pedido.itens).toEqual(inicial.itens);
    expect(resultado?.texto).toContain('separar');
  });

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
