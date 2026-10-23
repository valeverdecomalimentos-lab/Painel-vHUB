import { describe, expect, it } from 'vitest';
import { orientarPedidoDoDia } from './enfileirar-cardapio-atendimento';

const publicacao = {
  data: '2026-10-11',
  opcoesPedidos: 'Texto interno antigo',
  pratos: [
    {
      id: 'bisteca',
      nome: 'Bisteca suína',
      publicado: true,
      acompanhamentos: ['Arroz', 'Feijão'],
      incluiGuarnicao: true,
      opcoesGuarnicao: ['Purê', 'Pirão'],
      opcoesSalada: ['Verde', 'Mista'],
    },
  ],
};
describe('orientação de delivery usa somente oferta vigente', () => {
  it('expõe pratos de hoje e mantém confirmação humana', () => {
    const r = orientarPedidoDoDia(
      { menu: { nomeLoja: 'Loja' }, publicacaoCardapio: publicacao },
      Date.parse('2026-10-11T14:00:00Z'),
    );
    expect(r.texto).toContain('Purê ou Pirão');
    expect(r.texto).toContain('Salada incluída');
    expect(r.texto).not.toContain('Texto interno antigo');
    expect(r.texto).toContain('Seu pedido ainda não está confirmado');
    expect(r.validaAteEmMs).toBeDefined();
  });
  it('não oferece pratos antigos nem futuros', () => {
    for (const data of ['2026-10-10', '2026-10-12']) {
      const r = orientarPedidoDoDia(
        { menu: { nomeLoja: 'Loja' }, publicacaoCardapio: { ...publicacao, data } },
        Date.parse('2026-10-11T14:00:00Z'),
      );
      expect(r.texto).not.toContain('Bisteca');
      expect(r.validaAteEmMs).toBeUndefined();
    }
  });
});
