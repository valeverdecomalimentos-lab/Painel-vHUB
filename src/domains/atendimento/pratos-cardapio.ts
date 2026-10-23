export type PratoCardapio = Readonly<{
  id: string;
  nome: string;
  publicado: boolean;
  acompanhamentos: readonly string[];
  incluiGuarnicao: boolean;
  opcoesGuarnicao: readonly string[];
  opcoesSalada: readonly string[];
}>;

export function validarPratosCardapio(valor: unknown): readonly PratoCardapio[] {
  if (!Array.isArray(valor) || valor.length > 20)
    throw new Error('Cadastre até 20 pratos por publicação.');
  const pratos = valor.map(validarPrato);
  if (new Set(pratos.map((p) => p.id)).size !== pratos.length)
    throw new Error('Os pratos precisam de identificadores diferentes.');
  return pratos;
}

function validarPrato(valor: unknown): PratoCardapio {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Prato inválido.');
  const p = valor as Record<string, unknown>;
  const chaves = [
    'id',
    'nome',
    'publicado',
    'acompanhamentos',
    'incluiGuarnicao',
    'opcoesGuarnicao',
    'opcoesSalada',
  ];
  if (
    Object.keys(p).length !== chaves.length ||
    !chaves.every((c) => Object.hasOwn(p, c)) ||
    typeof p['id'] !== 'string' ||
    !/^[a-zA-Z\d_-]{1,64}$/.test(p['id']) ||
    typeof p['publicado'] !== 'boolean' ||
    typeof p['incluiGuarnicao'] !== 'boolean'
  )
    throw new Error('Prato inválido.');
  const prato = {
    id: p['id'],
    nome: texto(p['nome']),
    publicado: p['publicado'],
    acompanhamentos: opcoes(p['acompanhamentos']),
    incluiGuarnicao: p['incluiGuarnicao'],
    opcoesGuarnicao: opcoes(p['opcoesGuarnicao']),
    opcoesSalada: opcoes(p['opcoesSalada']),
  };
  validarEscolhas(prato);
  return prato;
}
function validarEscolhas(prato: PratoCardapio): void {
  if (!prato.opcoesSalada.length || (prato.incluiGuarnicao && !prato.opcoesGuarnicao.length))
    throw new Error('Informe opções de salada e, quando incluída, de guarnição.');
}

function opcoes(valor: unknown): readonly string[] {
  if (!Array.isArray(valor) || valor.length > 10) throw new Error('Use até 10 opções por grupo.');
  const itens = valor.map(texto);
  if (new Set(itens.map((i) => i.toLocaleLowerCase('pt-BR'))).size !== itens.length)
    throw new Error('Não repita opções no mesmo grupo.');
  return itens;
}

function texto(valor: unknown): string {
  if (
    typeof valor !== 'string' ||
    !valor.trim() ||
    valor.trim().length > 80 ||
    Array.from(valor).some((c) => c.charCodeAt(0) < 32)
  )
    throw new Error('Use nomes preenchidos de até 80 caracteres, sem quebras de linha.');
  return valor.trim();
}

export function descreverPratosCardapio(
  pratos: readonly PratoCardapio[],
  destacar = false,
  somenteNomes = false,
): string {
  return pratos
    .filter((p) => p.publicado)
    .map((p, i) => {
      const nome = destacar ? `*${String(i + 1)}. ${p.nome}*` : `${String(i + 1)}. ${p.nome}`;
      if (somenteNomes) return nome;
      return [
        nome,
        p.acompanhamentos.length ? `Acompanha: ${p.acompanhamentos.join(', ')}.` : '',
        p.incluiGuarnicao
          ? `Escolha a guarnição: ${p.opcoesGuarnicao.join(' ou ')}.`
          : 'Este prato não inclui guarnição extra.',
        `Salada incluída — escolha: ${p.opcoesSalada.join(' ou ')}.`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join(somenteNomes ? '\n' : '\n\n');
}
