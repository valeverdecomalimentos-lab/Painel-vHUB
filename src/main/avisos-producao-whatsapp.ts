import type { AtendimentoWhatsapp } from './atendimento-whatsapp';

type Sessao = Readonly<{
  lojaId: string | null;
  canal: Parameters<AtendimentoWhatsapp['enviarAvisoProducao']>[0] | null;
  atendimento: AtendimentoWhatsapp | null;
}>;
export function criarAvisosProducaoWhatsapp(sessao: () => Sessao) {
  return {
    sessaoWhatsapp: (loja: string) => {
      const atual = sessao();
      return atual.lojaId === loja && atual.canal?.consultarStatus?.().estado === 'pronto'
        ? atual.canal.obterIdentificadorSessao?.()
        : undefined;
    },
    enviarAvisoProducao: async (loja: string, correlacao: string) => {
      const atual = sessao();
      if (atual.lojaId !== loja || !atual.canal || !atual.atendimento) return;
      await atual.atendimento.enviarAvisoProducao(atual.canal, loja, correlacao);
    },
  };
}
