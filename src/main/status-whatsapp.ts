import type { StatusWhatsapp } from '@contracts/operacoes-integracoes';
import type { StatusWhatsappWeb } from '@infrastructure/whatsapp';

export function converterStatusWhatsapp(status: StatusWhatsappWeb): StatusWhatsapp {
  return {
    estado: status.estado,
    qrDataUrl: status.qrDataUrl ?? null,
    numeroConectado: status.numeroConectado ?? null,
    ultimoErro: status.erro ?? null,
    mensagensRecebidas: status.mensagensRecebidas,
    ultimaMensagemRecebidaEm:
      status.ultimaMensagemRecebidaEmMs === undefined
        ? null
        : new Date(status.ultimaMensagemRecebidaEmMs).toISOString(),
    atualizadoEm: new Date(status.atualizadoEmMs).toISOString(),
  };
}

export function criarStatusWhatsappDesconectado(): StatusWhatsapp {
  return {
    estado: 'desconectado',
    qrDataUrl: null,
    numeroConectado: null,
    ultimoErro: null,
    mensagensRecebidas: 0,
    ultimaMensagemRecebidaEm: null,
    atualizadoEm: new Date().toISOString(),
  };
}
