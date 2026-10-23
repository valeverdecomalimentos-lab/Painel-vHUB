import { describe, expect, it } from 'vitest';
import { analisarComportamentoCliente } from './perfil-comportamental-cliente';
const produto = {
  id: 1,
  nome: 'Produto sintético',
  categoria: 'Categoria sintética',
  ativo: true,
  precoVenda: 10,
  estoqueAtual: 5,
};
function compra(id: number, fechadoEm: string | null, valorTotal: number | null = 12.35) {
  return {
    id,
    fechadoEm,
    valorTotal,
    itens: [{ produtoId: 1, nomeProduto: 'Nome histórico', quantidade: 1, valorTotal: 10 }],
  };
}
const compras = [
  compra(1, '2026-10-02T14:30:00Z'),
  compra(2, '2026-10-09T14:30:00Z'),
  compra(3, '2026-10-16T14:30:00Z'),
];
const agoraMs = Date.parse('2026-10-23T14:30:00Z');
describe('Perfil comportamental local', () => {
  it('calcula ticket em centavos, ritmo semanal e rotina no horário da loja', () => {
    const p = analisarComportamentoCliente({ compras, produtos: [produto], agoraMs });
    expect(p).toMatchObject({
      comprasValidas: 3,
      comprasComValor: 3,
      totalCentavos: 3705,
      ticketMedioCentavos: 1235,
      intervaloMedioDias: 7,
      intervaloMedianoDias: 7,
      diasSemComprar: 7,
      acompanhamento: 'no_ritmo',
    });
    expect(p.diasPreferidos).toEqual([{ dia: 5, compras: 3 }]);
    expect(p.horariosPreferidos).toEqual([{ faixa: '06–11h', compras: 3 }]);
    expect(p.produtos[0]).toMatchObject({
      compras: 3,
      quantidade: 3,
      totalCentavos: 3000,
      disponivel: true,
    });
  });
  it('usa todo o histórico e não conta duas linhas do mesmo produto como duas compras', () => {
    const historico = Array.from({ length: 20 }, (_, i) =>
      compra(i, `2026-09-${String(i + 1).padStart(2, '0')}T12:00:00-03:00`),
    );
    historico[0]!.itens.push({
      produtoId: 1,
      nomeProduto: 'Outro item',
      quantidade: 2,
      valorTotal: 20,
    });
    const p = analisarComportamentoCliente({ compras: historico, produtos: [produto], agoraMs });
    expect(p.comprasValidas).toBe(20);
    expect(p.produtos[0]?.compras).toBe(20);
    expect(p.produtos[0]?.quantidade).toBe(22);
    expect(p.categorias[0]?.compras).toBe(20);
  });
  it('não inventa valor ausente e separa amostra insuficiente', () => {
    const p = analisarComportamentoCliente({
      compras: [compra(1, '2026-10-02T11:00:00', null)],
      produtos: [],
      agoraMs,
    });
    expect(p).toMatchObject({
      totalCentavos: 0,
      comprasComValor: 0,
      ticketMedioCentavos: null,
      intervaloMedioDias: null,
      acompanhamento: 'amostra_insuficiente',
    });
    expect(p.produtos[0]?.disponivel).toBe(false);
  });
  it('ignora datas inválidas, futuras e repetição do mesmo ticket', () => {
    const p = analisarComportamentoCliente({
      compras: [...compras, compras[0]!, compra(4, 'inválida'), compra(5, '2027-01-01T10:00:00Z')],
      produtos: [],
      agoraMs,
    });
    expect(p.comprasValidas).toBe(3);
  });
  it('gera sinal de acompanhamento relativo ao ritmo, sem autorização de envio', () => {
    const p = analisarComportamentoCliente({
      compras,
      produtos: [produto],
      agoraMs: agoraMs + 10 * 86400_000,
    });
    expect(p.acompanhamento).toBe('acompanhar');
    expect(p).not.toHaveProperty('telefone');
    expect(p).not.toHaveProperty('podeEnviar');
  });
  it.each([{ ativo: false }, { precoVenda: null }, { estoqueAtual: null }, { estoqueAtual: 0 }])(
    'retira disponibilidade quando o catálogo não confirma %j',
    (mudanca) => {
      expect(
        analisarComportamentoCliente({ compras, produtos: [{ ...produto, ...mudanca }], agoraMs })
          .produtos[0]?.disponivel,
      ).toBe(false);
    },
  );
});
