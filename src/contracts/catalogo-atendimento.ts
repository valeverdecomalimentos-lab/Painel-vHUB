export type RespostaCatalogoAtendimento = Readonly<{
  nomes: readonly string[];
  validaAteEmMs: number;
}>;
export type ConsultaCatalogoAtendimento = (
  consulta: Readonly<{ lojaId: string; termo: string }>,
) => Promise<RespostaCatalogoAtendimento | undefined>;
