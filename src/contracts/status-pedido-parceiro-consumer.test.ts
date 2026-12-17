import { describe, expect, it } from 'vitest';
import {
  validarAlteracaoStatusPedidoParceiroConsumer,
  validarRespostaStatusPedidoParceiroConsumer,
} from './status-pedido-parceiro-consumer';

const alteracao = {
  orderId: 'cfa5ed42-9bab-4f5e-bac3-83b9a7b3a738',
  status: 'CONCLUDED',
  justification: 'Pedido finalizado',
};

describe('status do pedido na API do Parceiro Consumer', () => {
  it('aceita a requisição e a resposta de sucesso do manual', () => {
    expect(validarAlteracaoStatusPedidoParceiroConsumer(alteracao)).toEqual(alteracao);
    expect(
      validarRespostaStatusPedidoParceiroConsumer({
        statusCode: 0,
        reasonPhrase: 'Pedido finalizado',
      }),
    ).toEqual({ statusCode: 0, reasonPhrase: 'Pedido finalizado' });
    expect(validarRespostaStatusPedidoParceiroConsumer({ statusCode: 0 })).toEqual({
      statusCode: 0,
    });
  });

  it('recusa pedido sem identificador, status vazio e campos inesperados', () => {
    expect(() =>
      validarAlteracaoStatusPedidoParceiroConsumer({ ...alteracao, orderId: ' ' }),
    ).toThrow();
    expect(() =>
      validarAlteracaoStatusPedidoParceiroConsumer({ ...alteracao, status: '' }),
    ).toThrow();
    expect(() =>
      validarAlteracaoStatusPedidoParceiroConsumer({ ...alteracao, token: 'não permitido' }),
    ).toThrow();
    expect(() => validarRespostaStatusPedidoParceiroConsumer({ statusCode: 1 })).toThrow();
  });
});
