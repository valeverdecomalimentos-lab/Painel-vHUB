export type ListaComprasAtendimento = Readonly<{
  compraIds: readonly number[];
  clienteId: number;
  snapshotId: number;
  validaAteEmMs: number;
  sessaoCanalId?: string;
}>;
