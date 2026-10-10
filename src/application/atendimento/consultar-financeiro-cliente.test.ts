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
  it('lista só número e valor das dez últimas compras, sem abrir itens automaticamente', () => {
    const resposta = responderConsultaFinanceiraCliente(SOLICITACAO, perfil(), AGORA);
    expect(resposta.exigeHumano).toBe(false);
    expect(resposta.texto.match(/Compra nº/g)).toHaveLength(10);
    expect(resposta.texto).toContain('120');
    expect(resposta.texto).not.toContain('Compra nº 110');
    expect(resposta.texto).not.toContain('Banana');
    expect(resposta.validaAteEmMs).toBe(AGORA + VALIDADE_BACKUP_CONSUMER_MS);
  });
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
    expect(resposta.texto).toContain('conta-corrente informado pelo Consumer');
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
    expect(resposta.texto).toContain('Não vou estimar valores');
  });
});
