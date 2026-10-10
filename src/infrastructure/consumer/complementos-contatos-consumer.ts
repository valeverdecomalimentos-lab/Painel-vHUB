import type { DatabaseSync } from 'node:sqlite';

type RegistroConsumer = Readonly<Record<string, boolean | number | string | null>>;
const CAMPOS_TELEFONE = ['telefonePrincipal', 'telefoneRecados'] as const;

export function complementarTelefonesContatos(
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
  let quantidade = 0;
  for (const anterior of anteriores) {
    const base = JSON.parse(anterior.registro_json) as RegistroConsumer;
    const novo = novos.get(anterior.chave);
    if (!novo || Object.keys(base).some((campo) => base[campo] !== novo[campo]))
      throw new Error('O mesmo backup produziu dados diferentes; complemento recusado.');
    if (CAMPOS_TELEFONE.every((campo) => Object.hasOwn(base, campo))) continue;
    const complemento = JSON.stringify(
      Object.fromEntries(
        CAMPOS_TELEFONE.map((campo) => {
          const valor = novo[campo];
          if (valor !== null && typeof valor !== 'string')
            throw new Error('Telefone Consumer inválido.');
          return [campo, valor];
        }),
      ),
    );
    const existente = banco
      .prepare(
        'SELECT registro_json FROM complementos_contatos_consumer WHERE snapshot_id = ? AND chave = ?',
      )
      .get(snapshotId, anterior.chave) as Readonly<{ registro_json: string }> | undefined;
    if (existente && existente.registro_json !== complemento)
      throw new Error('Complemento já confirmado diverge da extração.');
    quantidade += Number(
      banco
        .prepare(
          `INSERT INTO complementos_contatos_consumer (snapshot_id, chave, registro_json)
      VALUES (?, ?, ?) ON CONFLICT (snapshot_id, chave) DO NOTHING`,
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
        Object.keys(registro).length !== 2 ||
        !CAMPOS_TELEFONE.every((c) => Object.hasOwn(registro, c))
      )
        throw new Error('Complemento de telefone inválido.');
      const complemento = registro as RegistroConsumer;
      if (Object.values(complemento).some((v) => v !== null && typeof v !== 'string'))
        throw new Error('Complemento de telefone inválido.');
      return [l.chave, complemento];
    }),
  );
}
