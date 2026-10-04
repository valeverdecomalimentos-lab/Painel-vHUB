import { describe, expect, it } from 'vitest';
import { validarEntradaCredencialIa, validarProvedorIa } from './configuracao-ia';

describe('contrato de configuração de IA', () => {
  it('aceita somente Gemini e OpenAI com chave limitada', () => {
    expect(validarEntradaCredencialIa({ provedor: 'gemini', chave: ' chave-valida ' })).toEqual({
      provedor: 'gemini',
      chave: 'chave-valida',
    });
    expect(validarProvedorIa('openai')).toBe('openai');
  });

  it.each([
    { provedor: 'outro', chave: 'chave-valida' },
    { provedor: 'gemini', chave: 'curta' },
    { provedor: 'openai', chave: 'x'.repeat(513) },
    { provedor: 'openai', chave: 123 },
  ])('rejeita entrada inválida %#', (entrada) => {
    expect(() => validarEntradaCredencialIa(entrada)).toThrow();
  });
});
