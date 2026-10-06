import { describe, expect, it } from 'vitest';
import { validarEntradaCredenciaisConsumer } from './configuracao-consumer';

describe('configuração de credenciais Consumer', () => {
  it('aceita principal e fallback sem expor ou transformar as senhas', () => {
    expect(
      validarEntradaCredenciaisConsumer({
        principal: { senha: 'senha-principal', usuario: 'SYSDBA' },
        fallback: { senha: 'senha-fallback', usuario: 'SYSDBA' },
      }),
    ).toEqual({
      principal: { senha: 'senha-principal', usuario: 'SYSDBA' },
      fallback: { senha: 'senha-fallback', usuario: 'SYSDBA' },
    });
  });

  it('recusa usuário inválido e senha ausente', () => {
    expect(() =>
      validarEntradaCredenciaisConsumer({ principal: { senha: '', usuario: 'usuário inválido' } }),
    ).toThrow('Usuário ou senha Consumer inválido.');
  });
});
