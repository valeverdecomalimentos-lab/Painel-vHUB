export type EnderecoCadastradoPedido = Readonly<{
  endereco: string;
  validaAteEmMs: number;
  sessaoCanalId: string;
}>;
export type ConsultaEnderecoPedido = (
  referencia: Readonly<{ lojaId: string; contatoId: string }>,
) => Promise<EnderecoCadastradoPedido | undefined>;
export type RegistroFalhaEnderecoPedido = (codigo: 'ENDERECO_PEDIDO_INDISPONIVEL') => void;
