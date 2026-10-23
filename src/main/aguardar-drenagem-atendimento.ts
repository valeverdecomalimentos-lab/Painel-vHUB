export async function aguardarDrenagemAtendimento(
  operacao: Promise<void>,
  limiteMs: number,
): Promise<boolean> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<false>((resolve) => {
    temporizador = setTimeout(() => {
      resolve(false);
    }, limiteMs);
    temporizador.unref();
  });
  try {
    return await Promise.race([operacao.then(() => true as const), limite]);
  } finally {
    if (temporizador !== undefined) clearTimeout(temporizador);
  }
}
