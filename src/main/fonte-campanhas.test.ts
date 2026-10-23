import { describe, expect, it } from 'vitest';
import { montarFonteCampanhas } from './fonte-campanhas';
import type { ClienteConsumer } from '@contracts/operacoes-integracoes';
const cliente: ClienteConsumer = {
  id: 1,
  nome: 'Cliente sintético',
  ativo: true,
  celular: '11999999901',
  whatsappId: null,
  saldoAtualContaCorrente: 999,
  criadoEm: '2020-01-01T10:00:00',
};
const base = {
  nomeLoja: 'Teste',
  snapshotId: 1,
  checksum: 'a'.repeat(64),
  backupEmMs: Date.parse('2026-10-23T10:00:00-03:00'),
  vigente: true,
  bloqueios: new Map<string, string>(),
};
describe('Público da campanha', () => {
  it('usa apenas cadastro recente por telefone e não leva finanças para o envio', () => {
    const fonte = montarFonteCampanhas({
      ...base,
      clientes: [cliente, { ...cliente, id: 2, criadoEm: '2026-01-01T10:00:00' }],
    });
    expect(fonte.contatos[0]?.bloqueio).not.toBeNull();
    expect(fonte.contatos[1]?.bloqueio).toBeNull();
    expect(fonte.contatos[1]).not.toHaveProperty('saldoAtualContaCorrente');
  });
  it('bloqueia empate de cadastro e telefone inválido', () => {
    const fonte = montarFonteCampanhas({
      ...base,
      clientes: [cliente, { ...cliente, id: 2 }, { ...cliente, id: 3, celular: '123' }],
    });
    expect(fonte.contatos.every((c) => c.bloqueio !== null)).toBe(true);
  });
  it('preserva o opt-out recebido pelo número normalizado', () => {
    const fonte = montarFonteCampanhas({
      ...base,
      clientes: [cliente],
      bloqueios: new Map([['5511999999901', 'Opt-out']]),
    });
    expect(fonte.contatos[0]?.bloqueio).toBe('Opt-out');
  });
});
