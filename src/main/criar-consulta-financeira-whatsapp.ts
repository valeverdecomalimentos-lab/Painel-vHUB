import type {
  ConsultaFinanceiraAtendimento,
  SolicitacaoFinanceiraAtendimento,
} from '@contracts/consulta-financeira-atendimento';
import type { AdapterWhatsappWeb } from '@infrastructure/whatsapp';
type Fonte = Readonly<{
  sessao: () => Readonly<{
    lojaId: string | null;
    adapter: Pick<
      AdapterWhatsappWeb,
      'obterIdentificadorSessao' | 'obterTelefoneVerificado'
    > | null;
  }>;
  consultar: ConsultaFinanceiraAtendimento;
  registrarFalha: () => void;
}>;
export function criarConsultaFinanceiraWhatsapp(fonte: Fonte): ConsultaFinanceiraAtendimento {
  return async (solicitacao) => {
    const atual = fonte.sessao();
    const sessaoCanalId = atual.adapter?.obterIdentificadorSessao();
    const telefone = await atual.adapter?.obterTelefoneVerificado(solicitacao.contatoId);
    if (
      !telefone ||
      !sessaoCanalId ||
      atual.lojaId !== solicitacao.lojaId ||
      atual.adapter !== fonte.sessao().adapter ||
      !listaPertenceASessao(solicitacao, sessaoCanalId)
    )
      return indisponivel();
    const resposta = await fonte.consultar({ ...solicitacao, contatoId: telefone }).catch(() => {
      fonte.registrarFalha();
      return indisponivel();
    });
    const depois = fonte.sessao();
    if (
      depois.adapter !== atual.adapter ||
      depois.lojaId !== solicitacao.lojaId ||
      depois.adapter?.obterIdentificadorSessao() !== sessaoCanalId
    )
      return indisponivel();
    return { ...resposta, sessaoCanalId };
  };
}
function listaPertenceASessao(
  solicitacao: SolicitacaoFinanceiraAtendimento,
  sessao: string | undefined,
): boolean {
  return (solicitacao.listaCompras?.sessaoCanalId ?? sessao) === sessao;
}
function indisponivel() {
  return {
    texto:
      'Não consegui localizar sua conta com segurança por este WhatsApp. Nossa equipe vai ajudar com a consulta, sem expor seus dados.',
    exigeHumano: true,
  };
}
