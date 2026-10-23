import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import { FalhaDrivePublico, FalhaRestauracaoConsumer } from '@infrastructure/consumer';
import { FalhaCofreCredenciaisConsumer, FalhaMidiaCardapio } from '@infrastructure/configuracao';

export function falhaIntegracao<T>(
  erro: unknown,
  codigoPadrao: string,
  mensagemPadrao: string,
): ResultadoOperacao<T> {
  if (
    erro instanceof FalhaWhatsappWeb ||
    erro instanceof FalhaDrivePublico ||
    erro instanceof FalhaRestauracaoConsumer ||
    erro instanceof FalhaCofreCredenciaisConsumer ||
    erro instanceof FalhaMidiaCardapio
  )
    return { ok: false, erro: { codigo: erro.codigo, mensagem: erro.message } };
  return {
    ok: false,
    erro: {
      codigo: codigoPadrao,
      mensagem: erro instanceof Error && erro.message.length <= 240 ? erro.message : mensagemPadrao,
    },
  };
}
