import { describe, expect, it } from 'vitest';
import type { PerfilClienteConsumer } from '@contracts/operacoes-integracoes';
import type { SolicitacaoFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import { VALIDADE_BACKUP_CONSUMER_MS } from '@domains/consumer/validade-backup-consumer';
import { responderConsultaFinanceiraCliente } from './consultar-financeiro-cliente';

const AGORA = Date.UTC(2026, 9, 10, 12);
const SOLICITACAO: SolicitacaoFinanceiraAtendimento = {
  lojaId: 'loja-a',
  contatoId: '5511999999999',
  tipo: 'compras',
};
function perfil(backupEm: string | null = new Date(AGORA).toISOString()): PerfilClienteConsumer {
  return {
    cliente: {
      id: 7,
      nome: 'Teste',
      ativo: true,
      celular: SOLICITACAO.contatoId,
      whatsappId: null,
      saldoAtualContaCorrente: -19.9,
    },
    snapshot: {
      id: 1,
      backupEm,
      checksumAbreviado: 'abcd',
      extraidoEm: new Date(AGORA).toISOString(),
      importadoEm: new Date(AGORA).toISOString(),
    },
    movimentacoesConta: [],
    compras: Array.from({ length: 12 }, (_, indice) => ({
      id: 120 - indice,
      fechadoEm: new Date(AGORA - indice * 1000).toISOString(),
      valorTotal: 10,
      itens: [
        {
          nomeProduto: 'Banana histórica',
          produtoId: 11,
          quantidade: 2,
          valorUnitario: 6,
          valorTotal: 10,
        },
      ],
    })),
  };
}
describe('resposta financeira determinística', () => {
  it('identidade ausente ou ambígua pede conferência do cadastro sem atribuir falha ao backup', () => {
    const resposta = responderConsultaFinanceiraCliente(SOLICITACAO, undefined, AGORA);
    expect(resposta.exigeHumano).toBe(true);
    expect(resposta.texto).toContain('uma única conta vinculada');
    expect(resposta.texto).not.toMatch(/recentes|atualizadas|R\$|Ticket|Compra nº/);
    expect(resposta.validaAteEmMs).toBeUndefined();
    expect(resposta.listaCompras).toBeUndefined();
  });
  it('informa saldo devedor positivo sem somar as últimas compras nem recalcular a dívida', () => {
    const base = perfil();
    const resposta = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'saldo' },
      { ...base, cliente: { ...base.cliente, saldoAtualContaCorrente: 35.5 } },
      AGORA,
    );
    expect(resposta.exigeHumano).toBe(false);
    expect(resposta.texto).toContain('Saldo em aberto registrado');
    expect(resposta.texto).toMatch(/R\$\s*35,50/);
    expect(resposta.texto).toContain('Informações atualizadas até');
    expect(resposta.texto).not.toContain('100,00');
  });
  it.each([0, null])('preserva saldo %s e não inventa dívida', (saldo) => {
    const base = perfil();
    const resposta = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'saldo' },
      { ...base, cliente: { ...base.cliente, saldoAtualContaCorrente: saldo } },
      AGORA,
    );
    expect(resposta.exigeHumano).toBe(saldo === null);
    expect(resposta.texto).not.toContain('Saldo em aberto');
  });
  it('permite novas consultas em dias seguidos sem renovar origem e bloqueia após 48h', () => {
    const cliente = perfil();
    for (const agora of [AGORA, AGORA + 24 * 3600000, AGORA + 48 * 3600000]) {
      const resposta = responderConsultaFinanceiraCliente(
        { ...SOLICITACAO, tipo: 'saldo' },
        cliente,
        agora,
      );
      expect(resposta.exigeHumano).toBe(false);
      expect(resposta.validaAteEmMs).toBe(AGORA + VALIDADE_BACKUP_CONSUMER_MS);
    }
    const vencida = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'saldo' },
      cliente,
      AGORA + 48 * 3600000 + 1,
    );
    expect(vencida.exigeHumano).toBe(true);
    expect(vencida.texto).not.toContain('19,90');
  });
  it('lista só posição, ticket e data das dez últimas compras, sem valores ou itens', () => {
    const resposta = responderConsultaFinanceiraCliente(SOLICITACAO, perfil(), AGORA);
    expect(resposta.exigeHumano).toBe(false);
    expect(resposta.texto.match(/Ticket nº/g)).toHaveLength(10);
    expect(resposta.texto).toContain('*1* — Ticket nº 120 — 10/10/2026');
    expect(resposta.texto).toContain('*10* — Ticket nº 111');
    expect(resposta.texto).toContain('*1 a 10*');
    expect(resposta.texto).not.toContain('Ticket nº 110');
    expect(resposta.texto).not.toContain('Banana');
    expect(resposta.texto).not.toContain('R$');
    expect(resposta.validaAteEmMs).toBe(AGORA + VALIDADE_BACKUP_CONSUMER_MS);
  });
  it.each([1, 3, 10])(
    'abre a posição %s da lista apresentada, sem confundir com o ticket',
    (posicaoCompra) => {
      const cliente = perfil();
      const listaCompras = responderConsultaFinanceiraCliente(
        SOLICITACAO,
        cliente,
        AGORA,
      ).listaCompras!;
      const resposta = responderConsultaFinanceiraCliente(
        { ...SOLICITACAO, tipo: 'detalhes', posicaoCompra, listaCompras },
        cliente,
        AGORA,
      );
      expect(resposta.exigeHumano).toBe(false);
      expect(resposta.texto).toContain(`Compra nº ${String(121 - posicaoCompra)}`);
      expect(resposta.texto).toContain('Data: 10/10/2026');
      expect(resposta.texto).toContain('Banana histórica');
      expect(resposta.listaCompras).toEqual(listaCompras);
    },
  );
  it.each([0, 11, 1.5])(
    'posição inválida %s orienta sem revelar itens ou sair da lista',
    (posicaoCompra) => {
      const cliente = perfil();
      const listaCompras = responderConsultaFinanceiraCliente(
        SOLICITACAO,
        cliente,
        AGORA,
      ).listaCompras!;
      const resposta = responderConsultaFinanceiraCliente(
        { ...SOLICITACAO, tipo: 'detalhes', posicaoCompra, listaCompras },
        cliente,
        AGORA,
      );
      expect(resposta.texto).toContain('Escolha uma compra');
      expect(resposta.texto).not.toContain('Banana');
      expect(resposta.listaCompras).toEqual(listaCompras);
    },
  );
  it.each(['cliente', 'snapshot', 'ordem'])(
    'exige nova lista se mudar %s sem divulgar a conta',
    (mudanca) => {
      const cliente = perfil();
      const lista = responderConsultaFinanceiraCliente(SOLICITACAO, cliente, AGORA).listaCompras!;
      const listaCompras = {
        ...lista,
        ...(mudanca === 'cliente' ? { clienteId: 8 } : {}),
        ...(mudanca === 'snapshot' ? { snapshotId: 2 } : {}),
        ...(mudanca === 'ordem' ? { compraIds: [...lista.compraIds].reverse() } : {}),
      };
      const resposta = responderConsultaFinanceiraCliente(
        { ...SOLICITACAO, tipo: 'detalhes', posicaoCompra: 3, listaCompras },
        cliente,
        AGORA,
      );
      expect(resposta.texto).toContain('lista precisa ser atualizada');
      expect(resposta.texto).not.toContain('Banana');
      expect(resposta.listaCompras).toBeUndefined();
    },
  );
  it.each(['2026-10-10', '2026-10-10T00:30:00', '2026-10-10T03:30:00Z'])(
    'mostra a data de compra %s no fuso da loja sem mudar o dia',
    (fechadoEm) => {
      const cliente = perfil();
      const resposta = responderConsultaFinanceiraCliente(
        SOLICITACAO,
        {
          ...cliente,
          compras: [{ ...cliente.compras[0]!, fechadoEm }],
        },
        AGORA,
      );
      expect(resposta.texto).toContain('Ticket nº 120 — 10/10/2026');
      expect(resposta.texto).toContain('*1 a 1*');
    },
  );
  it.each([null, 'sem data', '2026-02-30T10:00:00'])(
    'não inventa data %s e lista vazia não mantém seleção',
    (fechadoEm) => {
      const cliente = perfil();
      const resposta = responderConsultaFinanceiraCliente(
        SOLICITACAO,
        {
          ...cliente,
          compras: [{ ...cliente.compras[0]!, fechadoEm }],
        },
        AGORA,
      );
      expect(resposta.texto).toContain('data não informada');
      expect(
        responderConsultaFinanceiraCliente(SOLICITACAO, { ...cliente, compras: [] }, AGORA)
          .listaCompras,
      ).toBeUndefined();
    },
  );
  it('detalha valores históricos e preserva desconto, sem recalcular quantidade × preço', () => {
    const resposta = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'detalhes', compraId: 120 },
      perfil(),
      AGORA,
    );
    expect(resposta.texto).toContain('Banana histórica');
    expect(resposta.texto).toMatch(/unitário R\$\s*6,00/);
    expect(resposta.texto).toMatch(/total R\$\s*10,00/);
    expect(resposta.texto).not.toContain('12,00');
  });
  it.each([110, 999])(
    'não revela compra %s fora das últimas dez do próprio cliente',
    (compraId) => {
      const resposta = responderConsultaFinanceiraCliente(
        { ...SOLICITACAO, tipo: 'detalhes', compraId },
        perfil(),
        AGORA,
      );
      expect(resposta.exigeHumano).toBe(true);
      expect(resposta.texto).not.toContain('Banana');
    },
  );
  it('não transforma o sinal do saldo importado em interpretação de dívida', () => {
    const resposta = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'saldo' },
      perfil(),
      AGORA,
    );
    expect(resposta.texto).toMatch(/-R\$\s*19,90/);
    expect(resposta.texto).toContain('Saldo registrado na sua conta da loja');
    expect(resposta.texto).toContain('Informações atualizadas até');
    expect(resposta.texto).not.toMatch(/Consumer|backup|backend|\bIA\b|humano/i);
    expect(resposta.texto).not.toContain('Você deve');
  });
  it.each([
    null,
    new Date(AGORA + 1).toISOString(),
    new Date(AGORA - VALIDADE_BACKUP_CONSUMER_MS - 1).toISOString(),
  ])('não libera financeiro com origem inválida %s mesmo importada agora', (backupEm) => {
    const resposta = responderConsultaFinanceiraCliente(SOLICITACAO, perfil(backupEm), AGORA);
    expect(resposta.exigeHumano).toBe(true);
    expect(resposta.validaAteEmMs).toBeUndefined();
    expect(resposta.texto).not.toContain('120');
  });
  it('aceita exatamente 48 horas e bloqueia ausência de cliente', () => {
    expect(
      responderConsultaFinanceiraCliente(
        SOLICITACAO,
        perfil(new Date(AGORA - VALIDADE_BACKUP_CONSUMER_MS).toISOString()),
        AGORA,
      ).exigeHumano,
    ).toBe(false);
    expect(responderConsultaFinanceiraCliente(SOLICITACAO, undefined, AGORA).exigeHumano).toBe(
      true,
    );
  });
  it('escala se falta preço histórico, sem preencher com preço de catálogo', () => {
    const base = perfil();
    const incompleto = {
      ...base,
      compras: [
        { ...base.compras[0]!, itens: [{ nomeProduto: 'Banana', produtoId: 11, quantidade: 2 }] },
      ],
    };
    const resposta = responderConsultaFinanceiraCliente(
      { ...SOLICITACAO, tipo: 'detalhes', compraId: 120 },
      incompleto,
      AGORA,
    );
    expect(resposta.exigeHumano).toBe(true);
    expect(resposta.texto).toContain('Nossa equipe vai conferir');
    expect(resposta.texto).not.toMatch(/R\$|backup|backend|\bIA\b|humano/i);
  });
});
