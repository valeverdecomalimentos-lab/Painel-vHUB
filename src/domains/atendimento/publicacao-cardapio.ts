export type PublicacaoCardapio = Readonly<{ data: string; opcoesPedidos: string }>;

export function validarPublicacaoCardapio(valor: unknown): PublicacaoCardapio | null | undefined {
  if (valor === undefined || valor === null) return valor;
  if (typeof valor !== 'object' || Array.isArray(valor))
    throw new Error('Publicação do cardápio inválida.');
  const registro = valor as Record<string, unknown>;
  const { data, opcoesPedidos } = registro;
  if (
    Object.keys(registro).length !== 2 ||
    !dataValida(data) ||
    typeof opcoesPedidos !== 'string' ||
    opcoesPedidos.trim().length > 3000
  )
    throw new Error('Informe uma data válida e até 3000 caracteres de opções de pedidos.');
  return { data, opcoesPedidos: opcoesPedidos.trim() };
}

export function dataOperacionalAtendimento(agoraEmMs: number): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(agoraEmMs));
  const obter = (tipo: string): string => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${obter('year')}-${obter('month')}-${obter('day')}`;
}

export function cardapioEstaVigente(
  publicacao: PublicacaoCardapio | null | undefined,
  agoraEmMs: number,
): boolean {
  return (
    publicacao != null &&
    dataValida(publicacao.data) &&
    publicacao.data === dataOperacionalAtendimento(agoraEmMs)
  );
}

export function prazoPublicacaoCardapio(publicacao: PublicacaoCardapio): number {
  return Date.parse(`${publicacao.data}T23:59:59.999-03:00`);
}

function dataValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const instante = Date.parse(`${valor}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === valor;
}
