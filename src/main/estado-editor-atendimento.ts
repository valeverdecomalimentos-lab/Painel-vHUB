import type { EstadoConfiguracaoAtendimento } from '@contracts/configuracao-atendimento';

export function obterPersonalizacaoMenu(
  menu: Pick<EstadoConfiguracaoAtendimento, 'saudacao' | 'rotulos'> | undefined,
) {
  if (!menu) return {};
  return {
    ...(menu.saudacao === undefined ? {} : { saudacao: menu.saudacao }),
    ...(menu.rotulos === undefined ? {} : { rotulos: menu.rotulos }),
  };
}
export function obterCamposCardapio(
  configuracao:
    | Pick<EstadoConfiguracaoAtendimento, 'cardapioImagem' | 'cardapioTexto' | 'publicacaoCardapio'>
    | undefined,
) {
  return {
    cardapioImagem: configuracao?.cardapioImagem ?? null,
    cardapioTexto: configuracao?.cardapioTexto ?? '',
    publicacaoCardapio: configuracao?.publicacaoCardapio ?? null,
  };
}
