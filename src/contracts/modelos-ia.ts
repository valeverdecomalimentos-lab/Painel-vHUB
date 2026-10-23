export const IA_MODELOS_GEMINI_LISTAR = 'configuracoes:ia:gemini:modelos';
export type ModeloGemini = Readonly<{ id: string; nome: string }>;
export function modeloGeminiValido(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length <= 100 &&
    /^gemini-[a-zA-Z\d][a-zA-Z\d._-]*$/.test(valor)
  );
}
export function validarModelosGemini(valor: unknown): readonly ModeloGemini[] {
  if (!Array.isArray(valor) || valor.length > 100) throw new Error('Catálogo IA inválido.');
  const modelos = valor.map((item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item))
      throw new Error('Modelo IA inválido.');
    const m = item as Record<string, unknown>;
    if (
      Object.keys(m).length !== 2 ||
      !modeloGeminiValido(m['id']) ||
      typeof m['nome'] !== 'string' ||
      !m['nome'].trim() ||
      m['nome'].length > 160 ||
      Array.from(m['nome']).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    )
      throw new Error('Modelo IA inválido.');
    return { id: m['id'], nome: m['nome'] };
  });
  if (new Set(modelos.map((m) => m.id)).size !== modelos.length)
    throw new Error('Catálogo IA duplicado.');
  return modelos;
}
