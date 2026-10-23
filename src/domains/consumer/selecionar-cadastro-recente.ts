type CadastroComCriacao = Readonly<{ criadoEm?: string | null }>;

export function selecionarCadastroRecente<T extends CadastroComCriacao>(
  cadastros: readonly T[],
  origemEmMs: number | null,
): T | undefined {
  if (cadastros.length < 2) return cadastros[0];
  if (origemEmMs === null || !Number.isSafeInteger(origemEmMs) || origemEmMs <= 0) return undefined;
  let escolhido: T | undefined;
  let maiorData = 0;
  let empate = false;
  for (const cadastro of cadastros) {
    const data = instanteCriacao(cadastro.criadoEm);
    if (data === undefined || data > origemEmMs) return undefined;
    if (data > maiorData) {
      maiorData = data;
      escolhido = cadastro;
      empate = false;
    } else if (data === maiorData) empate = true;
  }
  return empate ? undefined : escolhido;
}

function instanteCriacao(valor: string | null | undefined): number | undefined {
  if (
    !valor ||
    !/^\d{4}-\d{2}-\d{2}(?:[T ](?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(
      valor,
    )
  )
    return undefined;
  const calendario = Date.parse(`${valor.slice(0, 10)}T12:00:00Z`);
  if (
    !Number.isFinite(calendario) ||
    new Date(calendario).toISOString().slice(0, 10) !== valor.slice(0, 10)
  )
    return undefined;
  const semFuso = !/(Z|[+-]\d{2}:\d{2})$/.test(valor);
  const local = valor.length === 10 ? `${valor}T00:00:00` : valor.replace(' ', 'T');
  const instante = Date.parse(semFuso ? `${local}-03:00` : local);
  return Number.isSafeInteger(instante) && instante > 0 ? instante : undefined;
}
