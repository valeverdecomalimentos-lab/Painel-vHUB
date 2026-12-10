import { describe, expect, it } from 'vitest';
import { criarExemploDetalheParceiroConsumer } from '../../tests/fixtures/pedidos-parceiro-consumer';
import { validarDetalhePedidoParceiroConsumer } from './detalhe-pedido-parceiro-consumer';

describe('detalhe enviado ao Consumer', () => {
  it('caracteriza o exemplo oficial sem recalcular preço da opção ou total do pedido', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    const resultado = validarDetalhePedidoParceiroConsumer(exemplo);
    expect(resultado.item.total).toEqual(exemplo.item.total);
    expect(resultado.item.items[1]?.options?.[1]).toMatchObject({
      quantity: 2,
      unitPrice: 3.5,
      price: 3.5,
    });
    expect(resultado.item.customer.phone.localizer).toBe('54639728');
  });

  it('aceita o DTO cash.changeFor comprovado no exemplo oficial do fornecedor', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    const resultado = validarDetalhePedidoParceiroConsumer({
      ...exemplo,
      item: {
        ...exemplo.item,
        payments: {
          ...exemplo.item.payments,
          methods: [
            {
              method: 'CASH',
              type: 'OFFLINE',
              currency: 'BRL',
              value: 51.97,
              cash: { changeFor: 100 },
            },
          ],
        },
      },
    });
    expect(resultado.item.payments.methods[0]?.cash?.changeFor).toBe(100);
  });

  it('replays são determinísticos e não mudam o identificador nem a entrada', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    const antes = structuredClone(exemplo);
    expect(validarDetalhePedidoParceiroConsumer(exemplo)).toEqual(
      validarDetalhePedidoParceiroConsumer(exemplo),
    );
    expect(exemplo).toEqual(antes);
  });

  it('remove campos extras do envelope e de estruturas aninhadas', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    const resultado = validarDetalhePedidoParceiroConsumer({
      ...exemplo,
      token: 'não transportar',
      item: {
        ...exemplo.item,
        segredo: 'não transportar',
        customer: { ...exemplo.item.customer, cadastroCompleto: 'não transportar' },
        items: exemplo.item.items.map((item) => ({ ...item, saldo: 100 })),
      },
    });
    expect(JSON.stringify(resultado)).not.toContain('não transportar');
    expect(resultado.item.items[0]).not.toHaveProperty('saldo');
  });

  it('preserva zeros à esquerda e códigos alfanuméricos como texto', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    exemplo.item.items[0]!.externalCode = '000112';
    const resultado = validarDetalhePedidoParceiroConsumer(exemplo);
    expect(resultado.item.items[0]?.externalCode).toBe('000112');
    expect(resultado.item.items[1]?.options?.[0]?.externalCode).toBe('WO');
  });

  it.each([
    'id',
    'displayId',
    'merchant',
    'items',
    'total',
    'payments',
    'customer',
    'createdAt',
    'preparationStartDateTime',
  ])('recusa ausência de %s sem preencher valores', (campo) => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    const item = Object.fromEntries(
      Object.entries(exemplo.item).filter(([chave]) => chave !== campo),
    );
    expect(() => validarDetalhePedidoParceiroConsumer({ ...exemplo, item })).toThrow();
  });

  it.each([0, -1, 0.5, Infinity, NaN])('recusa quantidade de saída inválida %s', (quantity) => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    exemplo.item.items[0]!.quantity = quantity;
    expect(() => validarDetalhePedidoParceiroConsumer(exemplo)).toThrow();
  });

  it.each([-0.01, NaN, Infinity, '22', null])(
    'recusa valor sem representação numérica válida %s',
    (unitPrice) => {
      const exemplo = criarExemploDetalheParceiroConsumer();
      expect(() =>
        validarDetalhePedidoParceiroConsumer({
          ...exemplo,
          item: { ...exemplo.item, items: [{ ...exemplo.item.items[0], unitPrice }] },
        }),
      ).toThrow();
    },
  );

  it('exige UUID externo, código textual e localizador da saída', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: { ...exemplo.item, id: 'loja:whatsapp:123' },
      }),
    ).toThrow();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: { ...exemplo.item, items: [{ ...exemplo.item.items[0], externalCode: 112 }] },
      }),
    ).toThrow();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: {
          ...exemplo.item,
          customer: { ...exemplo.item.customer, phone: { number: '0800 012 3456' } },
        },
      }),
    ).toThrow();
  });

  it('exige entrega para DELIVERY e mesa para INDOOR', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: { ...exemplo.item, delivery: null },
      }),
    ).toThrow();
    const indoor = {
      ...exemplo,
      item: {
        ...exemplo.item,
        orderType: 'INDOOR',
        delivery: null,
        indoor: {
          mode: 'TABLE',
          table: '1',
          deliveryDateTime: '2024-08-27T15:37:05.0380282Z',
          observations: '',
        },
      },
    };
    expect(validarDetalhePedidoParceiroConsumer(indoor).item.orderType).toBe('INDOOR');
    expect(() =>
      validarDetalhePedidoParceiroConsumer({ ...indoor, item: { ...indoor.item, indoor: null } }),
    ).toThrow();
  });

  it('não inventa formato TAKEOUT nem aceita lista ilimitada', () => {
    const exemplo = criarExemploDetalheParceiroConsumer();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: { ...exemplo.item, orderType: 'TAKEOUT' },
      }),
    ).toThrow();
    expect(() =>
      validarDetalhePedidoParceiroConsumer({
        ...exemplo,
        item: { ...exemplo.item, items: Array.from({ length: 251 }, () => exemplo.item.items[0]) },
      }),
    ).toThrow();
  });
});
