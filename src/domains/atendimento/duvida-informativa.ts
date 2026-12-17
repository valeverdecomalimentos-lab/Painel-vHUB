import { normalizarPedido } from './pedido-assistido';
import { possuiRestricaoSensivelPedido } from './restricoes-pedido';

export function ehDuvidaInformativa(texto: string): boolean {
  const pergunta = normalizarPedido(texto);
  if (
    possuiRestricaoSensivelPedido(texto) ||
    /\b(atendente|humano|saldo|divida|extrato|paguei|cpf|rg|cancelar|menu)\b/u.test(pergunta)
  )
    return false;
  if (/^(?:quero|gostaria|vou querer|me manda|pedido|lista:)\b/u.test(pergunta)) return false;
  if (
    /\b(?:adicion\w*|acrescent\w*|trocar|substitu\w*|corrigir|mais uma|mais um|sem )/u.test(
      pergunta,
    )
  )
    return false;
  return (
    texto.length <= 400 &&
    (texto.includes('?') ||
      /\b(?:nao entendi|nao entendo|pode explicar|me (?:ajuda|ajude|explica)|estou confus[oa]|to confus[oa]|nao sei escolher)\b/u.test(
        pergunta,
      ) ||
      /^(?:qual|quais|como|onde|quando|voces|o que|que horas|tem |aceita|funciona)/u.test(pergunta))
  );
}
