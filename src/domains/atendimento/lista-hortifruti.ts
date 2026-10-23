export function textoListaHortifruti(valor: unknown): string {
  if (
    typeof valor !== 'string' ||
    valor.length > 2000 ||
    Array.from(valor).some(
      (c) => (c.charCodeAt(0) < 32 && c !== '\n' && c !== '\r') || c.charCodeAt(0) === 127,
    )
  )
    throw new Error('Lista de hortifruti inválida.');
  return valor.replace(/\r\n/g, '\n').trim();
}
export function listaHortifrutiCompleta(texto: string): boolean {
  const linhas = texto
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  return linhas.length > 0 && linhas.length <= 30 && linhas.every(linhaComQuantidade);
}
export function listaHortifrutiRecebida(texto: string): boolean {
  let lista: string;
  try {
    lista = textoListaHortifruti(texto);
  } catch {
    return false;
  }
  if (!/\p{L}{2}/u.test(lista) || ehComandoIsoladoLista(lista)) return false;
  const linhas = lista
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lista.length > 0 && linhas.length <= 30;
}
function ehComandoIsoladoLista(texto: string): boolean {
  const comando = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[.!?,;:]+$/u, '')
    .replace(/^(?:eu\s+)?(?:quero|gostaria(?:\s+de)?|preciso(?:\s+de)?|prefiro)\s+/u, '');
  return (
    [
      'mais',
      'finalizar',
      'continuar',
      'ok',
      'sim',
      'nao',
      'nada',
      'nenhuma',
      'nenhum',
      'sem nada',
      'sem observacao',
      'sem observacoes',
      'nao tenho',
      'vazio',
      'vazia',
      'obrigado',
      'obrigada',
      'oi',
      'ola',
      'bom dia',
      'boa tarde',
      'boa noite',
      'menu',
      'inicio',
      'atendente',
      'humano',
      'corrigir',
      'resumo',
      'cancelar',
      'cancela',
      'lista',
      'qt',
      'ex',
      'rf',
      'pedido',
      'pedidos',
      'entrega',
      'retirada',
      'local',
      'delivery',
      'pix',
      'debito',
      'credito',
      'dinheiro',
    ].includes(comando) || /^\d*\s*(?:kg|g|un|l)\s*\d*$/u.test(comando)
  );
}
function linhaComQuantidade(linha: string): boolean {
  const unidades = '(?:kg|g|un(?:idade)?s?|litros?|l|ma[cç]os?|bandejas?|pacotes?|caixas?)';
  const quantidade = '(\\d{1,5}(?:[.,]\\d{1,3})?)';
  const antes = new RegExp(
    `^${quantidade}\\s*${unidades}\\s+(?:de\\s+)?([\\p{L}][\\p{L}\\d .()/-]{1,79})$`,
    'iu',
  ).exec(linha);
  const depois = new RegExp(
    `^[\\p{L}][\\p{L}\\d .()/-]{1,79}\\s*[:=-]?\\s+${quantidade}\\s*${unidades}$`,
    'iu',
  ).exec(linha);
  const numero = antes?.[1] ?? depois?.[1];
  return numero !== undefined && Number(numero.replace(',', '.')) > 0;
}
