import type { DatabaseSync } from 'node:sqlite';

type RegistroConsumer = Readonly<Record<string, boolean | number | string | null>>;
const CAMPOS_TELEFONE = ['telefonePrincipal', 'telefoneRecados'] as const;
const CAMPOS_COMPLEMENTARES = [
  ...CAMPOS_TELEFONE,
  'criadoEm',
  'endereco',
  'numero',
  'bairro',
  'complemento',
  'cidade',
  'uf',
  'cep',
  'referencia',
];

export function complementarDadosContatos(
  banco: DatabaseSync,
  snapshotId: number,
  contatos: readonly RegistroConsumer[],
): number {
  if (!contatos.every((c) => CAMPOS_TELEFONE.every((campo) => Object.hasOwn(c, campo)))) return 0;
  const anteriores = banco
    .prepare(
      `SELECT chave, registro_json FROM registros_consumer
    WHERE snapshot_id = ? AND grupo = 'contatos'`,
    )
    .all(snapshotId) as unknown as readonly Readonly<{ chave: string; registro_json: string }>[];
  if (anteriores.length !== contatos.length)
    throw new Error('Contagens de contatos divergentes no mesmo backup.');
  const novos = new Map(contatos.map((c) => [String(c['id']), c]));
  const complementos = lerComplementosContatos(banco, snapshotId);
  let quantidade = 0;
  for (const anterior of anteriores) {
    const registroBase = JSON.parse(anterior.registro_json) as RegistroConsumer;
    const confirmado = complementos.get(anterior.chave);
    if (
      confirmado &&
      Object.keys(confirmado).some(
        (campo) => confirmado[campo] !== novos.get(anterior.chave)?.[campo],
      )
    )
      throw new Error('Complemento já confirmado diverge da extração.');
    const base = { ...registroBase, ...confirmado };
    const novo = novos.get(anterior.chave);
    if (!novo || Object.keys(base).some((campo) => base[campo] !== novo[campo]))
      throw new Error('O mesmo backup produziu dados diferentes; complemento recusado.');
    const faltantes = CAMPOS_COMPLEMENTARES.filter(
      (campo) => !Object.hasOwn(base, campo) && Object.hasOwn(novo, campo),
    );
    if (!faltantes.length) continue;
    const complemento = JSON.stringify({
      ...complementos.get(anterior.chave),
      ...Object.fromEntries(
        faltantes.map((campo) => {
          const valor = novo[campo];
          if (valor !== null && typeof valor !== 'string')
            throw new Error('Dado complementar Consumer inválido.');
          return [campo, valor];
        }),
      ),
    });
    quantidade += Number(
      banco
        .prepare(
          `INSERT INTO complementos_contatos_consumer (snapshot_id, chave, registro_json)
      VALUES (?, ?, ?) ON CONFLICT (snapshot_id, chave) DO UPDATE SET registro_json = excluded.registro_json`,
        )
        .run(snapshotId, anterior.chave, complemento).changes,
    );
  }
  return quantidade;
}

export function lerComplementosContatos(
  banco: DatabaseSync,
  snapshotId: number,
): ReadonlyMap<string, RegistroConsumer> {
  const linhas = banco
    .prepare(
      'SELECT chave, registro_json FROM complementos_contatos_consumer WHERE snapshot_id = ?',
    )
    .all(snapshotId) as unknown as readonly Readonly<{ chave: string; registro_json: string }>[];
  return new Map(
    linhas.map((l) => {
      const registro: unknown = JSON.parse(l.registro_json);
      if (
        typeof registro !== 'object' ||
        registro === null ||
        Array.isArray(registro) ||
        !Object.keys(registro).length ||
        !Object.keys(registro).every((c) => CAMPOS_COMPLEMENTARES.includes(c))
      )
        throw new Error('Complemento de contato inválido.');
      const complemento = registro as RegistroConsumer;
      if (Object.values(complemento).some((v) => v !== null && typeof v !== 'string'))
        throw new Error('Complemento de contato inválido.');
      return [l.chave, complemento];
    }),
  );
}
