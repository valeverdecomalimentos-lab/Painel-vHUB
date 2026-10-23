import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { ClienteWhatsappWeb, MidiaWhatsapp } from './cliente-whatsapp-controlado';
import { limitarTempo } from './tempo-limite-whatsapp';

const LIMITE_MIDIA_BYTES = 16 * 1024 * 1024;
const MIME_POR_EXTENSAO = new Map([
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

export async function carregarMidiaCardapio(
  diretorio: string | undefined,
  arquivoId: string,
): Promise<MidiaWhatsapp> {
  const extensao = extname(arquivoId).toLowerCase();
  const mime = MIME_POR_EXTENSAO.get(extensao);
  if (
    diretorio === undefined ||
    mime === undefined ||
    !/^[a-f\d-]{36}\.(?:jpe?g|png|webp)$/.test(arquivoId)
  ) {
    throw new Error('MIDIA_INVALIDA');
  }
  const dados = await readFile(join(diretorio, arquivoId)).catch(() => null);
  if (dados === null || dados.length === 0 || dados.length > LIMITE_MIDIA_BYTES) {
    throw new Error('MIDIA_INVALIDA');
  }
  return { dadosBase64: dados.toString('base64'), mime, nomeArquivo: arquivoId };
}

export function enviarMidiaWhatsapp(entrada: {
  cliente: ClienteWhatsappWeb;
  destinatario: string;
  legenda: string;
  limiteMs: number;
  midia: MidiaWhatsapp;
  verificarVigencia?: () => Promise<void>;
}): Promise<string | undefined> {
  return limitarTempo(
    entrada.cliente.enviarMidia(
      entrada.destinatario,
      entrada.midia,
      entrada.legenda,
      Object.freeze({
        linkPreview: false,
        sendSeen: false,
        ...(entrada.verificarVigencia ? { verificarVigencia: entrada.verificarVigencia } : {}),
      }),
    ),
    entrada.limiteMs,
  );
}
