export function personalizarMensagemCampanha(
  mensagem: string,
  contexto: Readonly<{ nome: string; loja: string }>,
): string {
  const permitidos: Readonly<Record<string, string>> = {
    nome: contexto.nome,
    primeiro_nome: contexto.nome.trim().split(/\s+/u)[0] ?? '',
    loja: contexto.loja,
  };
  const texto = mensagem.replace(/\{\{([^{}]+)\}\}/gu, (_trecho, chave: string) => {
    const valor = permitidos[chave.trim()];
    if (valor === undefined) throw new Error('Use somente {{nome}}, {{primeiro_nome}} e {{loja}}.');
    return valor;
  });
  if (/[{}]/u.test(texto)) throw new Error('Confira os campos de personalização da mensagem.');
  return `${texto.trim()}\n\nPara não receber divulgações, envie SAIR ou PARAR PROMOÇÕES.`;
}

export function normalizarCelularCampanha(valor: string | null | undefined): string | null {
  if (!valor || !/^\+?[\d\s().-]+(?:@c\.us)?$/u.test(valor)) return null;
  const digitos = valor.replace(/@c\.us$/u, '').replace(/\D/gu, '');
  const nacional = digitos.replace(/^55(?=\d{11}$)/u, '');
  return /^[1-9]\d9\d{8}$/u.test(nacional) && !/^(\d)\1+$/u.test(nacional) ? `55${nacional}` : null;
}
