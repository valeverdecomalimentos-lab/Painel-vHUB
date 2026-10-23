import type {
  MensagemRecebidaClienteWhatsapp,
  MensagemHumanaClienteWhatsapp,
} from './cliente-whatsapp-controlado';

export type MensagemWhatsappHumana = Readonly<{
  contatoId: string;
  correlacao: string;
}>;
export function normalizarMensagemHumana(
  mensagem: MensagemHumanaClienteWhatsapp,
): MensagemWhatsappHumana | null {
  const contatoId = identificarContato(mensagem.destinatario);
  if (!contatoId || !mensagem.correlacao.trim() || mensagem.correlacao.length > 160) return null;
  return { contatoId, correlacao: mensagem.correlacao };
}

export type MensagemWhatsappRecebida = Readonly<{
  contatoId: string;
  conteudo:
    | Readonly<{ tipo: 'texto'; texto: string }>
    | Readonly<{
        tipo: 'midia_nao_processada';
        categoria: 'audio' | 'documento' | 'imagem' | 'video' | 'outro';
      }>;
  correlacao: string;
  recebidaEmMs: number;
  observadaEmMs?: number;
  sequenciaRecepcao?: number;
}>;

const LIMITE_MENSAGEM = 4_096;

export function normalizarMensagemRecebida(
  mensagem: MensagemRecebidaClienteWhatsapp,
): MensagemWhatsappRecebida | null {
  const contatoId = identificarContato(mensagem.remetente);
  if (contatoId === null) return null;
  if (!mensagem.correlacao.trim() || mensagem.correlacao.length > 160) return null;
  if (
    !Number.isSafeInteger(mensagem.recebidaEmSegundos) ||
    mensagem.recebidaEmSegundos < 0 ||
    mensagem.recebidaEmSegundos > Math.floor(Number.MAX_SAFE_INTEGER / 1_000)
  ) {
    return null;
  }
  const texto = mensagem.corpo.trim();
  if (mensagem.tipo === 'chat' && texto.length > LIMITE_MENSAGEM) return null;
  const conteudo =
    mensagem.tipo === 'chat' && texto.length > 0
      ? ({ tipo: 'texto', texto } as const)
      : ({ tipo: 'midia_nao_processada', categoria: categoriaMidia(mensagem.tipo) } as const);
  return {
    contatoId,
    conteudo,
    correlacao: mensagem.correlacao,
    recebidaEmMs: mensagem.recebidaEmSegundos * 1_000,
  };
}

function identificarContato(remetente: string): string | null {
  if (/^\d{8,15}@c\.us$/.test(remetente)) return remetente.slice(0, -5);
  return /^\d{1,20}@lid$/.test(remetente) ? remetente : null;
}

function categoriaMidia(tipo: string): 'audio' | 'documento' | 'imagem' | 'video' | 'outro' {
  if (tipo === 'audio' || tipo === 'ptt') return 'audio';
  if (tipo === 'document') return 'documento';
  if (tipo === 'image' || tipo === 'sticker') return 'imagem';
  if (tipo === 'video') return 'video';
  return 'outro';
}
