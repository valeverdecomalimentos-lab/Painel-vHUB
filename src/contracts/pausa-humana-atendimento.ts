export const DURACAO_PAUSA_HUMANA_MS = 10 * 60 * 1000;
export type MensagemHumanaAtendimento = Readonly<{
  lojaId: string;
  contatoId: string;
  correlacao: string;
  observadaEmMs: number;
}>;
export function validarMensagemHumana(valor: MensagemHumanaAtendimento): void {
  if (
    !valor.lojaId.trim() ||
    valor.lojaId.length > 160 ||
    !/^(?:\d{8,15}|\d{1,20}@lid)$/.test(valor.contatoId) ||
    !valor.correlacao.trim() ||
    valor.correlacao.length > 160 ||
    !Number.isSafeInteger(valor.observadaEmMs) ||
    valor.observadaEmMs < 0 ||
    valor.observadaEmMs > Number.MAX_SAFE_INTEGER - DURACAO_PAUSA_HUMANA_MS
  )
    throw new Error('Evento de atendimento humano inválido.');
}
