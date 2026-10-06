import { describe, expect, it } from 'vitest';
import { avaliarOportunidadeRetencao } from './avaliar-oportunidade-retencao';

const agora = new Date(2026, 9, 5, 9).getTime();
const entrada = {
  agoraEmMs: agora,
  compras: [
    { emMs: agora - 10 * 86_400_000, produtoId: 'cafe', quantidade: 1 },
    { emMs: agora - 7 * 86_400_000, produtoId: 'cafe', quantidade: 1 },
    { emMs: agora - 3 * 86_400_000, produtoId: 'cafe', quantidade: 2 },
  ],
  consentimentoExplicito: true,
  contatoValido: true,
  produtos: [
    { ativo: true, id: 'cafe', nome: 'Café' },
    { ativo: true, derivadoDe: 'cafe', id: 'biscoito', nome: 'Biscoito' },
  ],
  snapshotValido: true,
};

describe('oportunidade de retenção', () => {
  it('sugere item derivado apenas quando há relação explícita de catálogo', () => {
    expect(avaliarOportunidadeRetencao(entrada)).toMatchObject({
      elegivel: true,
      oportunidade: { produto: { id: 'biscoito' }, tipo: 'derivado' },
    });
  });

  it('bloqueia envio sem consentimento, fora da janela ou antes de 24 horas', () => {
    expect(avaliarOportunidadeRetencao({ ...entrada, consentimentoExplicito: false })).toEqual({
      elegivel: false,
      bloqueios: ['sem_consentimento'],
    });
    expect(avaliarOportunidadeRetencao({ ...entrada, ultimoEnvioEmMs: agora - 60_000 })).toEqual({
      elegivel: false,
      bloqueios: ['intervalo_minimo'],
    });
  });
});
