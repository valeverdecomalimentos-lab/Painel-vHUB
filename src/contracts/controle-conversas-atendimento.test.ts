import { describe, expect, it } from 'vitest';
import {
  validarEntradaRetomadaBot,
  validarResultadoConversasSuspensas,
  validarResultadoRetomadaBot,
} from './controle-conversas-atendimento';

const ENTRADA = { contatoId: '5511999999999', ultimaInteracaoEmMs: 1000, confirmado: true };

describe('contrato de controle de conversas', () => {
  it('aceita confirmação individual e endereço LID observado', () => {
    expect(validarEntradaRetomadaBot(ENTRADA)).toEqual(ENTRADA);
    expect(
      validarEntradaRetomadaBot({ ...ENTRADA, contatoId: '123456789012@lid' }).contatoId,
    ).toContain('@lid');
    expect(validarEntradaRetomadaBot({ ...ENTRADA, contatoId: '1@lid' }).contatoId).toBe('1@lid');
  });
  it.each([
    { ...ENTRADA, confirmado: false },
    { ...ENTRADA, lojaId: 'loja-alheia' },
    { ...ENTRADA, contatoId: 'todos' },
    { ...ENTRADA, contatoId: '5511999999999@g.us' },
    { ...ENTRADA, ultimaInteracaoEmMs: NaN },
    { ...ENTRADA, ultimaInteracaoEmMs: -1 },
  ])('recusa entrada inválida %#', (entrada) => {
    expect(() => validarEntradaRetomadaBot(entrada)).toThrow();
  });
  it('valida lista sem habilitar estados suprimidos e sem aceitar campos extras', () => {
    const conversa = {
      contatoId: ENTRADA.contatoId,
      estado: 'humana',
      ultimaInteracaoEmMs: 1000,
      ultimaEntradaEmMs: 2000,
    };
    expect(validarResultadoConversasSuspensas({ ok: true, valor: [conversa] })).toMatchObject({
      ok: true,
    });
    expect(() =>
      validarResultadoConversasSuspensas({
        ok: true,
        valor: [{ ...conversa, estado: 'suprimida' }],
      }),
    ).toThrow();
    expect(() =>
      validarResultadoConversasSuspensas({ ok: true, valor: [{ ...conversa, mensagem: 'extra' }] }),
    ).toThrow();
  });
  it('valida comprovante e envelope de erro sem expor payload arbitrário', () => {
    expect(validarResultadoRetomadaBot({ ok: true, valor: { retomadaEmMs: 2000 } })).toEqual({
      ok: true,
      valor: { retomadaEmMs: 2000 },
    });
    expect(
      validarResultadoRetomadaBot({
        ok: false,
        erro: { codigo: 'RECUSADA', mensagem: 'Atualize a lista.' },
      }),
    ).toMatchObject({ ok: false });
    expect(() =>
      validarResultadoRetomadaBot({ ok: true, valor: { retomadaEmMs: 2000, texto: 'extra' } }),
    ).toThrow();
  });
});
