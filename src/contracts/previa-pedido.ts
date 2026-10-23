export const PEDIDO_PREVIA = 'atendimento:pedido:previa';
export type PreviaPedido = Readonly<{ html: string; formato: '80mm' | 'a4' }>;
export function validarPreviaPedido(valor: unknown): PreviaPedido {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Prévia inválida.');
  const r = valor as Record<string, unknown>;
  if (
    Object.keys(r).length !== 2 ||
    (r['formato'] !== '80mm' && r['formato'] !== 'a4') ||
    !htmlPreviaValido(r['html'])
  )
    throw new Error('Prévia inválida.');
  return { html: r['html'], formato: r['formato'] };
}
function htmlPreviaValido(html: unknown): html is string {
  return (
    typeof html === 'string' &&
    html.length <= 6_150_000 &&
    html.startsWith('<!doctype html>') &&
    html.endsWith('</html>') &&
    html.includes(
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
    ) &&
    !/<(?:script|iframe|object|embed|form)\b/i.test(html)
  );
}
