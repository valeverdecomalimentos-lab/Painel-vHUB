import { describe, expect, it } from 'vitest';
import { validarEventoMensagemRecebida } from './index';

function eventoValido(): unknown {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja-teste',
    contatoId: 'contato-teste',
    correlacao: 'evento-teste',
    direcao: 'recebida',
    recebidaEmMs: 1_000,
    conteudo: { tipo: 'texto', texto: 'Olá' },
  };
}

describe('contrato do canal de mensageria', () => {
  it('aceita evento textual mínimo da versão 1', () => {
    expect(validarEventoMensagemRecebida(eventoValido()).ok).toBe(true);
  });

  it('aceita mídia ainda não processada sem inventar transcrição', () => {
    const evento = {
      ...(eventoValido() as Record<string, unknown>),
      conteudo: { tipo: 'midia_nao_processada', categoria: 'audio' },
    };

    expect(validarEventoMensagemRecebida(evento).ok).toBe(true);
  });

  it.each([
    {},
    { ...(eventoValido() as Record<string, unknown>), versao: 2 },
    { ...(eventoValido() as Record<string, unknown>), correlacao: '' },
    { ...(eventoValido() as Record<string, unknown>), recebidaEmMs: -1 },
    { ...(eventoValido() as Record<string, unknown>), segredo: 'não permitido' },
  ])('rejeita payload fora do contrato sem ecoar seu conteúdo', (evento) => {
    const resultado = validarEventoMensagemRecebida(evento);

    expect(resultado).toEqual({
      ok: false,
      error: {
        codigo: 'EVENTO_MENSAGERIA_INVALIDO',
        mensagem: 'O evento recebido do canal não atende ao contrato versão 1.',
      },
    });
  });
});
