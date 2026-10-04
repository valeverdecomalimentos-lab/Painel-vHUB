import { describe, expect, it } from 'vitest';
import { validarEnvioTesteWhatsapp } from './operacoes-integracoes';

describe('validarEnvioTesteWhatsapp', () => {
  it('aceita envio confirmado sem receber identificador de loja do renderer', () => {
    expect(
      validarEnvioTesteWhatsapp({
        telefone: '5511999999999',
        mensagem: 'Teste autorizado',
        confirmado: true,
      }),
    ).toEqual({
      telefone: '5511999999999',
      mensagem: 'Teste autorizado',
      confirmado: true,
    });
  });

  it('recusa envio sem confirmação explícita', () => {
    expect(() =>
      validarEnvioTesteWhatsapp({ telefone: '5511999999999', mensagem: 'Teste autorizado' }),
    ).toThrow('Confirme o telefone e a mensagem antes do envio.');
  });
});
