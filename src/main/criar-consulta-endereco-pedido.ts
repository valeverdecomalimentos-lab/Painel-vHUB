import type {
  ConsultaEnderecoPedido,
  RegistroFalhaEnderecoPedido,
} from '@contracts/endereco-pedido';
import type { AdapterWhatsappWeb } from '@infrastructure/whatsapp';
type Fonte = Readonly<{
  registrarFalha: RegistroFalhaEnderecoPedido;
  sessao: () => Readonly<{
    lojaId: string | null;
    adapter: Pick<
      AdapterWhatsappWeb,
      'obterIdentificadorSessao' | 'obterTelefoneVerificado'
    > | null;
  }>;
  consultar: (
    loja: string,
    telefone: string,
  ) => Promise<Readonly<{ endereco: string; validaAteEmMs: number }> | undefined>;
}>;
export function criarConsultaEnderecoPedido(fonte: Fonte): ConsultaEnderecoPedido {
  return async ({ lojaId, contatoId }) => {
    try {
      const atual = fonte.sessao();
      if (!atual.adapter || atual.lojaId !== lojaId) return undefined;
      const sessaoCanalId = atual.adapter.obterIdentificadorSessao();
      const telefone = await atual.adapter.obterTelefoneVerificado(contatoId);
      if (!sessaoCanalId || !telefone) return undefined;
      const endereco = await fonte.consultar(lojaId, telefone);
      const depois = fonte.sessao();
      if (
        !endereco ||
        Date.now() > endereco.validaAteEmMs ||
        depois.adapter !== atual.adapter ||
        depois.lojaId !== lojaId ||
        depois.adapter.obterIdentificadorSessao() !== sessaoCanalId
      )
        return undefined;
      return { ...endereco, sessaoCanalId };
    } catch {
      fonte.registrarFalha('ENDERECO_PEDIDO_INDISPONIVEL');
      return undefined;
    }
  };
}
