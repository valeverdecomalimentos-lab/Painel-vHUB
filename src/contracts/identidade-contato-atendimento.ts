export type IdentidadeContatoAtendimento = Readonly<{
  nome: string | null;
  telefone: string | null;
}>;
export type ConsultaIdentidadeContatos = (
  lojaId: string,
  contatos: readonly string[],
) => Promise<readonly IdentidadeContatoAtendimento[]>;

export function validarIdentidadeContato(valor: unknown): IdentidadeContatoAtendimento {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Identidade de contato inválida.');
  const r = valor as Record<string, unknown>;
  if (Object.keys(r).length !== 2 || !Object.hasOwn(r, 'nome') || !Object.hasOwn(r, 'telefone'))
    throw new Error('Identidade de contato inválida.');
  const nome = validarNome(r['nome']);
  const telefone = r['telefone'];
  if (telefone !== null && (typeof telefone !== 'string' || !/^\d{8,15}$/.test(telefone)))
    throw new Error('Telefone do contato inválido.');
  if (nome !== null && telefone === null) throw new Error('Nome sem telefone verificado.');
  return { nome, telefone };
}
function validarNome(nome: unknown): string | null {
  if (
    nome !== null &&
    (typeof nome !== 'string' ||
      !nome.trim() ||
      nome.length > 160 ||
      Array.from(nome).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127))
  )
    throw new Error('Nome do contato inválido.');
  return nome === null ? null : nome.trim();
}
export function rotuloContatoAtendimento(
  contatoId: string,
  identidade?: IdentidadeContatoAtendimento,
): string {
  return (
    identidade?.nome ??
    identidade?.telefone ??
    (/^\d{8,15}$/.test(contatoId) ? contatoId : 'Contato sem telefone verificado')
  );
}
