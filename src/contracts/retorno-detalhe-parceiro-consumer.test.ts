import { describe, expect, it } from 'vitest';
import {
  criarExemploDetalheParceiroConsumer,
  criarExemploRetornoParceiroConsumer,
} from '../../tests/fixtures/pedidos-parceiro-consumer';
import {
  validarRetornoDetalheParceiroConsumer,
  validarRespostaRetornoDetalheParceiroConsumer,
} from './retorno-detalhe-parceiro-consumer';
import { validarDetalhePedidoParceiroConsumer } from './detalhe-pedido-parceiro-consumer';

describe('detalhe recebido do Consumer por ODR', () => {
  it('caracteriza PascalCase, Id opaco do item e dinheiro do exemplo oficial', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    const resultado = validarRetornoDetalheParceiroConsumer(exemplo);
    expect(resultado.Total).toEqual(exemplo.Total);
    expect(resultado.Payments).toEqual(exemplo.Payments);
    expect(resultado.Items[0]?.Id).toContain('ParentItemID');
    expect(resultado.Items[1]?.Options?.[0]?.TotalPrice).toEqual({ Value: 7, Currency: 'BRL' });
  });

  it('não confunde as duas direções nem renomeia Itens silenciosamente', () => {
    expect(() =>
      validarRetornoDetalheParceiroConsumer(criarExemploDetalheParceiroConsumer()),
    ).toThrow();
    expect(() =>
      validarDetalhePedidoParceiroConsumer(criarExemploRetornoParceiroConsumer()),
    ).toThrow();
    const { Items, ...exemplo } = criarExemploRetornoParceiroConsumer();
    expect(() => validarRetornoDetalheParceiroConsumer({ ...exemplo, Itens: Items })).toThrow();
  });

  it('aceita quantidade fracionária somente no retorno e preserva o valor exato', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    exemplo.Items[0]!.Quantity = 0.125;
    exemplo.Items[0]!.UnitPrice.Value = 1.005;
    const resultado = validarRetornoDetalheParceiroConsumer(exemplo);
    expect(resultado.Items[0]?.Quantity).toBe(0.125);
    expect(resultado.Items[0]?.UnitPrice.Value).toBe(1.005);
  });

  it('valida repetidamente o mesmo POST sem mudar o payload original', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    const antes = structuredClone(exemplo);
    expect(validarRetornoDetalheParceiroConsumer(exemplo)).toEqual(
      validarRetornoDetalheParceiroConsumer(exemplo),
    );
    expect(exemplo).toEqual(antes);
  });

  it('remove extras de pedido, itens, dinheiro, opções e pagamentos', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    const resultado = validarRetornoDetalheParceiroConsumer({
      ...exemplo,
      Token: 'não transportar',
      Items: exemplo.Items.map((item) => ({
        ...item,
        Credencial: 'não transportar',
        UnitPrice: { ...item.UnitPrice, Credencial: 'não transportar' },
        Options: item.Options.map((opcao) => ({ ...opcao, Credencial: 'não transportar' })),
      })),
      Payments: {
        ...exemplo.Payments,
        Methods: exemplo.Payments.Methods.map((metodo) => ({
          ...metodo,
          Credencial: 'não transportar',
        })),
      },
    });
    expect(JSON.stringify(resultado)).not.toContain('não transportar');
  });

  it.each([
    'Id',
    'Type',
    'DisplayId',
    'Merchant',
    'Items',
    'Total',
    'Payments',
    'Delivery',
    'CreatedAt',
    'PreparationStartDateTime',
  ])('rejeita retorno sem %s', (campo) => {
    const exemplo = Object.fromEntries(
      Object.entries(criarExemploRetornoParceiroConsumer()).filter(([chave]) => chave !== campo),
    );
    expect(() => validarRetornoDetalheParceiroConsumer(exemplo)).toThrow();
  });

  it.each([-1, NaN, Infinity, '22', null])('recusa dinheiro do retorno inválido %s', (Value) => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    expect(() =>
      validarRetornoDetalheParceiroConsumer({
        ...exemplo,
        Total: { ...exemplo.Total, OrderAmount: { Value, Currency: 'BRL' } },
      }),
    ).toThrow();
  });

  it('preserva código textual e rejeita moeda e tipo de pagamento não documentados', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    exemplo.Items[0]!.ExternalCode = '000112';
    expect(validarRetornoDetalheParceiroConsumer(exemplo).Items[0]?.ExternalCode).toBe('000112');
    expect(() =>
      validarRetornoDetalheParceiroConsumer({
        ...exemplo,
        Payments: {
          ...exemplo.Payments,
          Methods: [{ ...exemplo.Payments.Methods[0], Type: 'OFFLINE' }],
        },
      }),
    ).toThrow();
    expect(() =>
      validarRetornoDetalheParceiroConsumer({
        ...exemplo,
        Total: { ...exemplo.Total, OrderAmount: { Value: 1, Currency: 'R$' } },
      }),
    ).toThrow();
  });

  it('não deduz preço, endereço ou formato de modalidade ausentes', () => {
    const exemplo = criarExemploRetornoParceiroConsumer();
    expect(() =>
      validarRetornoDetalheParceiroConsumer({
        ...exemplo,
        Items: [{ ...exemplo.Items[0], TotalPrice: undefined }],
      }),
    ).toThrow();
    expect(() =>
      validarRetornoDetalheParceiroConsumer({
        ...exemplo,
        Delivery: { ...exemplo.Delivery, DeliveryAddress: undefined },
      }),
    ).toThrow();
    expect(() => validarRetornoDetalheParceiroConsumer({ ...exemplo, Type: 'INDOOR' })).toThrow();
  });

  it('valida ACK separado e não assume sucesso com código ausente ou diferente', () => {
    expect(
      validarRespostaRetornoDetalheParceiroConsumer({ statusCode: 0, reasonPhrase: null }),
    ).toEqual({ statusCode: 0, reasonPhrase: null });
    expect(
      validarRespostaRetornoDetalheParceiroConsumer({ statusCode: 0, token: 'não transportar' }),
    ).toEqual({ statusCode: 0 });
    expect(() => validarRespostaRetornoDetalheParceiroConsumer({})).toThrow();
    expect(() => validarRespostaRetornoDetalheParceiroConsumer({ statusCode: 1 })).toThrow();
  });
});
