import pino from 'pino';
const log = pino({ name: 'resposta-http-ia' });
export async function lerRespostaIa(resposta: Response, limite = 65536): Promise<string> {
  const leitor = resposta.body?.getReader() as ReadableStreamDefaultReader<Uint8Array> | undefined;
  if (!leitor) throw new Error('Resposta sem conteúdo.');
  const partes: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const parte = await leitor.read();
      if (parte.done) break;
      bytes += parte.value.length;
      if (bytes > limite) throw new Error('Resposta excede limite.');
      partes.push(parte.value);
    }
    return Buffer.concat(partes).toString('utf8');
  } finally {
    await leitor.cancel().catch(() => {
      log.warn(
        { codigo: 'IA_PEDIDO_LIMPEZA_LEITOR' },
        'Não foi possível confirmar encerramento do leitor de resposta.',
      );
    });
  }
}
export async function descartarRespostaIa(resposta: Response): Promise<void> {
  try {
    await resposta.body?.cancel();
  } catch {
    log.warn(
      { codigo: 'IA_PEDIDO_LIMPEZA_LEITOR' },
      'Não foi possível confirmar encerramento do leitor de resposta.',
    );
  }
}
