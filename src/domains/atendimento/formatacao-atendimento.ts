export const DICA_NAVEGACAO_ATENDIMENTO =
  'Dica: use o teclado numérico e envie o número da opção, ou escreva o que deseja.\n\n*MENU* volta ao início. *ATENDENTE* chama a loja.';

export function numerarOpcoesAtendimento(opcoes: readonly string[]): string {
  return opcoes.map((opcao, indice) => `*${String(indice + 1)} - ${opcao}*`).join('\n');
}
