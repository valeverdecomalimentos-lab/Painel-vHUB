import { describe, expect, it } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import type { CatalogoExportadoConsumer } from '@contracts/catalogo-exportado-consumer';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import type { EntradaPublicacaoAtendimentoConsumer } from '@contracts/publicacao-atendimento-consumer';
import { prepararPublicacaoAtendimentoConsumer } from './preparar-publicacao-atendimento-consumer';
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
      produtos: [{ codigo: '401', precoUnitarioCentavos: 2490 }],
    });
    expect(liberacao.pedido).toMatchObject({
      total: { subTotal: 24.9, deliveryFee: 5, orderAmount: 29.9 },
      customer: { name: 'Cliente Sintético', phone: { number: '5522999999999' } },
      items: [{ externalCode: '401', observations: 'Guarnição: Batata frita · Salada: Verde' }],
      delivery: { deliveryAddress: { city: 'Cabo Frio', postalCode: '28925680' } },
    });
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
});
