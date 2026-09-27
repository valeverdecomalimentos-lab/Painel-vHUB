import { describe, expect, it } from 'vitest';
import { assertApplicationInfo } from './index';

describe('contrato de metadados da aplicação', () => {
  it('aceita versão não vazia', () => {
    expect(assertApplicationInfo({ version: '0.1.0' })).toEqual({ version: '0.1.0' });
  });

  it('rejeita versão ausente', () => {
    expect(() => assertApplicationInfo({})).toThrow('Resposta inválida');
  });
});
