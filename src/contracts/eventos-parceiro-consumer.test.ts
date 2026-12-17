import { describe, expect, it } from 'vitest';
import { validarConsultaEventosParceiroConsumer } from './eventos-parceiro-consumer';

const resposta = {
  items: [
    {
      id: '1b51b42a-f24d-4010-92b2-80bde30b6eb2',
      orderId: 'e1f4e4fa-58dd-4d76-9d19-e8a00d47f905',
      createdAt: '2024-08-21T16:36:23.9733003Z',
      fullCode: 'PLACED',
      code: 'PLC',
    },
  ],
  statusCode: 0,
  reasonPhrase: null,
};

describe('consulta de eventos da API do Parceiro Consumer', () => {
  it('aceita o exemplo de polling do manual e fila vazia', () => {
    expect(validarConsultaEventosParceiroConsumer(resposta)).toEqual(resposta);
    expect(validarConsultaEventosParceiroConsumer({ ...resposta, items: [] }).items).toEqual([]);
    expect(validarConsultaEventosParceiroConsumer({ items: [], statusCode: 0 })).toEqual({
      items: [],
      statusCode: 0,
    });
  });

  it('rejeita evento sem identificador e campo inesperado', () => {
    expect(() =>
      validarConsultaEventosParceiroConsumer({ ...resposta, items: [{ code: 'PLC' }] }),
    ).toThrow();
    expect(() =>
      validarConsultaEventosParceiroConsumer({ ...resposta, token: 'secreto' }),
    ).toThrow();
    expect(() => validarConsultaEventosParceiroConsumer({ ...resposta, statusCode: 1 })).toThrow();
  });
});
