import { describe, expect, it } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import type { CatalogoExportadoConsumer } from '@contracts/catalogo-exportado-consumer';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import {
  entradaPublicacaoAtendimentoConsumerSchema,
  resumoPublicacaoAtendimentoConsumerSchema,
  type EntradaPublicacaoAtendimentoConsumer,
} from '@contracts/publicacao-atendimento-consumer';
import {
  pedidoElegivelParaPublicacaoAutomaticaConsumer,
  prepararPublicacaoAtendimentoConsumer,
} from './preparar-publicacao-atendimento-consumer';
import { liberacaoPedidoConsumerSchema } from '@contracts/publicacao-pedido-consumer';

const prato = {
  id: 'bisteca',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita'],
  opcoesSalada: ['Verde'],
};

const catalogo: CatalogoExportadoConsumer = {
  sha256: 'a'.repeat(64),
  importadoEm: '2026-12-12T12:35:00.000Z',
  produtos: [
    { codigo: '401', nome: 'QT Bisteca Suina', categoria: 'Restaurante', precoCentavos: 2490 },
    { codigo: '501', nome: 'Abobrinha', categoria: 'Hortifruti', precoCentavos: 350 },
    { codigo: '502', nome: 'Alface', categoria: 'Hortifruti', precoCentavos: 500 },
  ],
};

const entrada: EntradaPublicacaoAtendimentoConsumer = {
  id: 'pedido-1',
  revisao: 2,
  catalogoSha256: catalogo.sha256,
  taxaEntregaCentavos: 500,
  previsaoEntregaEm: '2026-12-12T15:00:00.000Z',
  metodoPagamento: 'PIX',
};

function cenario() {
  const pedido: PedidoAtendimentoOperacional = {
    contatoId: '5522999999999',
    identidade: { nome: 'Cliente Sintético', telefone: '5522999999999' },
    pedido: {
      ...criarPedidoAssistido('pedido-1', '2026-12-12', Date.parse('2026-12-12T12:30:00.000Z')),
      revisao: 2,
      estado: 'aguardando_revisao',
      recebidoNaPrevia: true,
      etapa: 'confirmacao',
      setor: 'restaurante',
      itens: [
        {
          prato,
          quantidade: 1,
          formato: 'QT',
          guarnicao: 'Batata frita',
          salada: 'Verde',
          observacoes: '',
        },
      ],
      modalidade: 'entrega',
      endereco: 'Rua Teste, 43, Bairro Central, Cabo Frio, RJ, 28925-680',
      formaPagamento: 'pix',
    },
  };
  return {
    lojaId: '69aeb25a-5e8a-47ca-9ea6-3f3a362855a9',
    pedido,
    perfil: criarPerfilLoja('Loja Sintética'),
    catalogo,
    entrada,
    agoraMs: Date.parse('2026-12-12T13:00:00.000Z'),
    gerarId: () => '00000000-0000-4000-8000-000000000001',
  };
}

describe('preparação comercial para o Consumer', () => {
  it('considera pedidos completos recebidos ou aprovados e bloqueia revisão e liberação manual', () => {
    const base = cenario();
    expect(pedidoElegivelParaPublicacaoAutomaticaConsumer(base.pedido)).toBe(true);
    const aprovadoSemPrevia = { ...base.pedido.pedido, estado: 'aprovado' as const };
    delete aprovadoSemPrevia.recebidoNaPrevia;
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: aprovadoSemPrevia,
      }),
    ).toBe(true);
    const quentinhaLegada = { ...base.pedido.pedido };
    delete quentinhaLegada.setor;
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: { ...quentinhaLegada, somenteQuentinhas: true },
      }),
    ).toBe(true);
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: { ...base.pedido.pedido, estado: 'rascunho' },
      }),
    ).toBe(false);
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: { ...base.pedido.pedido, estado: 'aprovado', liberadoManualmente: true },
      }),
    ).toBe(false);
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: {
          ...base.pedido.pedido,
          estado: 'aprovado',
          setor: 'hortifruti',
          itens: [],
          listaHortifruti: '2 abacaxi',
        },
      }),
    ).toBe(true);
    expect(
      pedidoElegivelParaPublicacaoAutomaticaConsumer({
        ...base.pedido,
        pedido: { ...base.pedido.pedido, requerAtendente: true },
      }),
    ).toBe(false);
  });

  it('publica retirada como TAKEOUT, sem endereço nem taxa, com pagamento a combinar', () => {
    const base = cenario();
    const retirada = prepararPublicacaoAtendimentoConsumer({
      ...base,
      pedido: {
        ...base.pedido,
        pedido: {
          ...base.pedido.pedido,
          modalidade: 'retirada',
          endereco: '',
          formaPagamento: null,
          pagamentoNaRetirada: true,
        },
      },
      entrada: {
        ...base.entrada,
        taxaEntregaCentavos: 0,
        metodoPagamento: 'OTHER',
      },
    });
    expect(retirada.liberacao.pedido).toMatchObject({
      orderType: 'TAKEOUT',
      delivery: null,
      takeout: { mode: 'DEFAULT' },
      total: { deliveryFee: 0, orderAmount: 24.9 },
      payments: { pending: 24.9, methods: [{ method: 'OTHER', prepaid: false }] },
    });
    expect(liberacaoPedidoConsumerSchema.safeParse(retirada.liberacao).success).toBe(true);
  });
  it('gera payload válido e estável para evitar duplicação na repetição', () => {
    const primeira = prepararPublicacaoAtendimentoConsumer(cenario());
    const outra = prepararPublicacaoAtendimentoConsumer({
      ...cenario(),
      agoraMs: Date.parse('2026-12-12T13:05:00.000Z'),
    });
    expect(outra.liberacao).toEqual(primeira.liberacao);
    expect(liberacaoPedidoConsumerSchema.safeParse(primeira.liberacao).success).toBe(true);
  });
  it('usa o código e preço exportados e preserva nome, endereço e escolhas', () => {
    const { resumo, liberacao } = prepararPublicacaoAtendimentoConsumer(cenario());
    expect(resumo).toMatchObject({
      cliente: 'Cliente Sintético',
      subtotalCentavos: 2490,
      taxaEntregaCentavos: 500,
      totalCentavos: 2990,
      produtos: [{ codigo: '401', precoUnitarioCentavos: 2490, unidade: 'UN' }],
    });
    expect(liberacao.pedido).toMatchObject({
      total: { subTotal: 24.9, deliveryFee: 5, orderAmount: 29.9 },
      customer: { name: 'Cliente Sintético', phone: { number: '5522999999999' } },
      items: [{ externalCode: '401', observations: 'Guarnição: Batata frita · Salada: Verde' }],
      delivery: { deliveryAddress: { city: 'Cabo Frio', postalCode: '28925680' } },
    });
  });

  it.each([
    ['Rua das Flores, 12, Centro, São Paulo, sp, CEP 01000-000', {}],
    ['Rua das Flores, 12, Apto 2, Centro, São Paulo, SP, 01000000', { complement: 'Apto 2' }],
    [
      'Rua das Flores, 12, Centro, São Paulo, SP, 01000000, Portão azul',
      { reference: 'Portão azul' },
    ],
    [
      'Rua das Flores, 12, Apto 2, Centro, São Paulo, SP, 01000000, Portão azul',
      { complement: 'Apto 2', reference: 'Portão azul' },
    ],
  ] as const)(
    'preserva os campos do endereço digitado ou cadastrado %s',
    (endereco, adicionais) => {
      const base = cenario();
      const pedido = { ...base.pedido, pedido: { ...base.pedido.pedido, endereco } };
      const { liberacao } = prepararPublicacaoAtendimentoConsumer({ ...base, pedido });
      expect(liberacao.pedido.delivery?.deliveryAddress).toMatchObject({
        streetName: 'Rua das Flores',
        streetNumber: '12',
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        postalCode: '01000000',
        formattedAddress: endereco,
        ...adicionais,
      });
    },
  );

  it('publica endereço parcial para revisão humana com os campos mínimos preenchidos', () => {
    const base = cenario();
    const pedido = {
      ...base.pedido,
      pedido: { ...base.pedido.pedido, endereco: 'Rua das Flores, 12, Centro' },
    };
    const { liberacao } = prepararPublicacaoAtendimentoConsumer({ ...base, pedido });
    expect(liberacao.pedido.delivery?.deliveryAddress).toMatchObject({
      streetName: 'Rua das Flores',
      streetNumber: '12',
      neighborhood: 'Centro',
      city: 'Não informado',
      state: 'Não informado',
      postalCode: '00000000',
      formattedAddress: 'Rua das Flores, 12, Centro',
    });
  });

  it('prepara quentinha completa recebida sem setor explícito apenas quando marcada como somente quentinhas', () => {
    const base = cenario();
    const pedidoSemSetor = { ...base.pedido.pedido };
    delete pedidoSemSetor.setor;
    const pedido: PedidoAtendimentoOperacional = {
      ...base.pedido,
      pedido: {
        ...pedidoSemSetor,
        estado: 'aguardando_revisao',
        recebidoNaPrevia: true,
        somenteQuentinhas: true,
      },
    };
    const resultado = prepararPublicacaoAtendimentoConsumer({ ...base, pedido });
    expect(resultado.resumo.produtos).toMatchObject([
      { codigo: '401', nome: 'QT Bisteca Suina', quantidade: 1 },
    ]);

    const semIndicador: PedidoAtendimentoOperacional = {
      ...base.pedido,
      pedido: { ...pedidoSemSetor, estado: 'aprovado' },
    };
    expect(() => prepararPublicacaoAtendimentoConsumer({ ...base, pedido: semIndicador })).toThrow(
      'Publique somente pedido aberto',
    );
  });

  it('usa vínculo por nome do prato para SKU equivalente da loja', () => {
    const base = cenario();
    const pedido = {
      ...base.pedido,
      pedido: {
        ...base.pedido.pedido,
        itens: [
          {
            ...base.pedido.pedido.itens[0]!,
            prato: { ...prato, nome: 'Isca de Frango Empanado' },
          },
        ],
      },
    };
    const perfil = {
      ...base.perfil,
      produtosPadraoConsumer: [
        {
          nomePedido: 'QT Isca de Frango Empanado',
          codigo: '427',
          nomeProduto: 'QT Isca de Frango',
          unidade: 'UN' as const,
        },
      ],
    };
    const produto = {
      codigo: '427',
      nome: 'QT Isca de Frango',
      categoria: 'Restaurante',
      precoCentavos: 2490,
    };
    const contexto = {
      ...base,
      pedido,
      perfil,
      catalogo: { ...catalogo, produtos: [...catalogo.produtos, produto] },
    };
    const preparado = prepararPublicacaoAtendimentoConsumer(contexto);
    expect(preparado.resumo.produtos[0]).toMatchObject({
      codigo: '427',
      precoUnitarioCentavos: 2490,
    });
    expect(preparado.liberacao.pedido.items[0]?.observations).toContain(
      'Prato do dia: Isca de Frango Empanado',
    );
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...contexto,
        catalogo: {
          ...catalogo,
          produtos: [...catalogo.produtos, { ...produto, nome: 'Outro prato' }],
        },
      }),
    ).toThrow('Confira o código');
  });

  it('usa produto genérico configurado para prato novo e preserva escolhas', () => {
    const base = cenario();
    const pedido = {
      ...base.pedido,
      pedido: {
        ...base.pedido.pedido,
        itens: [{ ...base.pedido.pedido.itens[0]!, prato: { ...prato, nome: 'Moqueca do dia' } }],
      },
    };
    const perfil = {
      ...base.perfil,
      produtosGenericosRestauranteConsumer: [
        { formato: 'QT', codigo: '900', nomeProduto: 'QT Padrão' },
      ],
    };
    const produto = {
      codigo: '900',
      nome: 'QT Padrão',
      categoria: 'Restaurante',
      precoCentavos: 2990,
    };
    const contexto = {
      ...base,
      pedido,
      perfil,
      catalogo: { ...catalogo, produtos: [...catalogo.produtos, produto] },
    };
    const preparado = prepararPublicacaoAtendimentoConsumer(contexto);
    expect(preparado.resumo.produtos[0]).toMatchObject({
      codigo: '900',
      precoUnitarioCentavos: 2990,
    });
    expect(preparado.liberacao.pedido.items[0]?.observations).toContain(
      'Prato do dia: Moqueca do dia',
    );
    expect(preparado.liberacao.pedido.items[0]?.observations).toContain('Guarnição: Batata frita');
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...contexto,
        catalogo: {
          ...catalogo,
          produtos: [...catalogo.produtos, { ...produto, nome: 'Outro produto' }],
        },
      }),
    ).toThrow('genérico');
  });

  it('prepara hortifruti aprovado só com código, quantidade e unidade explícitos', () => {
    const base = cenario();
    const pedido: PedidoAtendimentoOperacional = {
      ...base.pedido,
      pedido: {
        ...base.pedido.pedido,
        setor: 'hortifruti',
        estado: 'aprovado',
        liberadoManualmente: true,
        listaHortifruti: 'abobrinha; alface',
        itens: [],
        modalidade: 'retirada',
        endereco: '',
        formaPagamento: null,
        pagamentoNaRetirada: true,
      },
    };
    const resultado = prepararPublicacaoAtendimentoConsumer({
      ...base,
      pedido,
      entrada: {
        ...base.entrada,
        taxaEntregaCentavos: 0,
        metodoPagamento: 'OTHER',
        itensHortifruti: [
          { codigo: '501', quantidade: 2, unidade: 'KG' },
          { codigo: '502', quantidade: 1, unidade: 'UN' },
        ],
      },
    });

    expect(resultado.resumo.modalidade).toBe('retirada');
    expect(resultado.resumo.produtos).toEqual([
      {
        codigo: '501',
        nome: 'Abobrinha',
        quantidade: 2,
        precoUnitarioCentavos: 350,
        unidade: 'KG',
        linhaPedido: 'abobrinha',
      },
      {
        codigo: '502',
        nome: 'Alface',
        quantidade: 1,
        precoUnitarioCentavos: 500,
        unidade: 'UN',
        linhaPedido: 'alface',
      },
    ]);
    expect(resultado.resumo.endereco).toBe('');
    expect(resultado.liberacao.pedido.items).toMatchObject([
      { externalCode: '501', unit: 'KG', observations: 'abobrinha' },
      { externalCode: '502', unit: 'UN', observations: 'alface' },
    ]);
    expect(resumoPublicacaoAtendimentoConsumerSchema.safeParse(resultado.resumo).success).toBe(
      true,
    );
    expect(liberacaoPedidoConsumerSchema.safeParse(resultado.liberacao).success).toBe(true);
  });

  it('bloqueia hortifruti sem mapeamento completo ou com preço ausente', () => {
    const base = cenario();
    const pedido: PedidoAtendimentoOperacional = {
      ...base.pedido,
      pedido: {
        ...base.pedido.pedido,
        setor: 'hortifruti',
        estado: 'aprovado',
        listaHortifruti: 'abobrinha',
        itens: [],
      },
    };
    const entradaHortifruti = {
      ...base.entrada,
      itensHortifruti: [{ codigo: '501', quantidade: 1, unidade: 'KG' }],
    };
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        pedido,
        entrada: { ...base.entrada },
      }),
    ).toThrow('Associe cada linha');
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        pedido,
        entrada: {
          ...entradaHortifruti,
          itensHortifruti: [{ codigo: 'inexistente', quantidade: 1, unidade: 'KG' }],
        },
      }),
    ).toThrow('código e o preço');
    expect(
      entradaPublicacaoAtendimentoConsumerSchema.safeParse({
        ...entradaHortifruti,
        itensHortifruti: [{ codigo: '501', quantidade: 0, unidade: 'KG' }],
      }).success,
    ).toBe(false);
  });

  it('bloqueia código sem preço, pagamento incompatível e pedido alterado', () => {
    const base = cenario();
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        catalogo: { ...catalogo, produtos: [{ ...catalogo.produtos[0]!, precoCentavos: 0 }] },
      }),
    ).toThrow('código e o preço');
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        entrada: { ...entrada, metodoPagamento: 'CASH' },
      }),
    ).toThrow('difere');
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({ ...base, entrada: { ...entrada, revisao: 1 } }),
    ).toThrow('mudou');
  });

  it('não aceita OTHER para entrega quando o pagamento ainda não foi registrado', () => {
    const base = cenario();
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        pedido: {
          ...base.pedido,
          pedido: {
            ...base.pedido.pedido,
            estado: 'aprovado',
            formaPagamento: null,
          },
        },
        entrada: { ...base.entrada, metodoPagamento: 'OTHER' },
      }),
    ).toThrow('Confirme a forma de pagamento');
    expect(() =>
      prepararPublicacaoAtendimentoConsumer({
        ...base,
        pedido: {
          ...base.pedido,
          pedido: { ...base.pedido.pedido, estado: 'aprovado', formaPagamento: null },
        },
        entrada: { ...base.entrada, metodoPagamento: 'PIX' },
      }),
    ).toThrow('Confirme a forma de pagamento');
  });
});
