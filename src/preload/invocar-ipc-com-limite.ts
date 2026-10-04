const TEMPO_LIMITE_PADRAO_MS = 5_000;

export async function invocarIpcComLimite<T>(
  operacao: Promise<T>,
  mensagem: string,
  limiteMs = TEMPO_LIMITE_PADRAO_MS,
): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_resolver, rejeitar) => {
    temporizador = setTimeout(() => {
      rejeitar(new Error(mensagem));
    }, limiteMs);
  });
  try {
    return await Promise.race([operacao, limite]);
  } finally {
    if (temporizador !== undefined) clearTimeout(temporizador);
  }
}
