export type SolicitacaoFinanceiraAtendimento = Readonly<{
  lojaId: string;
  contatoId: string;
  tipo: 'saldo' | 'compras' | 'detalhes';
  compraId?: number;
}>;
export type RespostaFinanceiraAtendimento = Readonly<{
  texto: string;
  exigeHumano: boolean;
  validaAteEmMs?: number;
  sessaoCanalId?: string;
}>;
export type ConsultaFinanceiraAtendimento = (
  solicitacao: SolicitacaoFinanceiraAtendimento,
) => Promise<RespostaFinanceiraAtendimento>;
