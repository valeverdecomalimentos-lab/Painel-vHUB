class TempoLimiteWhatsapp extends Error {}

export function limitarTempo<T>(operacao: Promise<T>, limiteMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const temporizador = setTimeout(() => {
      reject(new TempoLimiteWhatsapp('A operação do WhatsApp excedeu o tempo limite.'));
    }, limiteMs);
    temporizador.unref();
    void operacao.then(
      (valor) => {
        clearTimeout(temporizador);
        resolve(valor);
      },
      (erro: unknown) => {
        clearTimeout(temporizador);
        reject(erro instanceof Error ? erro : new Error('Falha desconhecida no WhatsApp.'));
      },
    );
  });
}
