import { lerSaidaIsql, type CampoConsultaConsumer } from './leitor-saida-isql';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
export type { GrupoConsumer } from './grupo-consumer';
import type { GrupoConsumer } from './grupo-consumer';

type RequisitoSchema = Readonly<{
  colunas: readonly string[];
  grupo: GrupoConsumer;
  tabela: string;
}>;

export type TabelaSchemaConsumer = Readonly<{
  colunas: readonly string[];
  nome: string;
}>;

export type CompatibilidadeSchemaConsumer = Readonly<{
  compativel: boolean;
  faltas: readonly string[];
}>;

const CAMPOS_INVENTARIO: readonly CampoConsultaConsumer[] = [
  { alias: 'TABELA', coluna: 'RDB$RELATION_NAME', nome: 'tabela', tipo: 'texto' },
  { alias: 'COLUNA', coluna: 'RDB$FIELD_NAME', nome: 'coluna', tipo: 'texto' },
];

const REQUISITOS_SCHEMA: readonly RequisitoSchema[] = CONSULTAS_GRUPOS_CONSUMER.map(
  ({ grupo, consulta }) => ({
    grupo,
    tabela: consulta.tabela,
    colunas: consulta.campos.map((campo) => campo.coluna),
  }),
);

export function criarConsultaInventarioSchemaConsumer(): string {
  return [
    'SET BAIL ON;',
    'SET LIST ON;',
    'SET COUNT OFF;',
    'SELECT',
    '  TRIM(RF.RDB$RELATION_NAME) AS TABELA,',
    '  TRIM(RF.RDB$FIELD_NAME) AS COLUNA',
    'FROM RDB$RELATION_FIELDS RF',
    'JOIN RDB$RELATIONS R ON R.RDB$RELATION_NAME = RF.RDB$RELATION_NAME',
    'WHERE COALESCE(R.RDB$SYSTEM_FLAG, 0) = 0',
    'ORDER BY RF.RDB$RELATION_NAME, RF.RDB$FIELD_POSITION;',
    'QUIT;',
    '',
  ].join('\n');
}

export function lerInventarioSchemaConsumer(saida: string): readonly TabelaSchemaConsumer[] {
  const porTabela = new Map<string, Set<string>>();
  for (const registro of lerSaidaIsql(saida, CAMPOS_INVENTARIO)) {
    const tabela = normalizarNome(registro['tabela']);
    const coluna = normalizarNome(registro['coluna']);
    if (tabela === null || coluna === null)
      throw new Error('Inventário de schema Consumer inválido.');
    const colunas = porTabela.get(tabela) ?? new Set<string>();
    colunas.add(coluna);
    porTabela.set(tabela, colunas);
  }
  return [...porTabela.entries()]
    .map(([nome, colunas]) => ({ nome, colunas: [...colunas].sort() }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

export function validarCompatibilidadeSchemaConsumer(
  tabelas: readonly TabelaSchemaConsumer[],
): CompatibilidadeSchemaConsumer {
  const porNome = new Map(
    tabelas.map((tabela) => [
      normalizarNomeObrigatorio(tabela.nome),
      new Set(tabela.colunas.map(normalizarNomeObrigatorio)),
    ]),
  );
  const faltas: string[] = [];
  for (const requisito of REQUISITOS_SCHEMA) {
    const colunas = porNome.get(requisito.tabela);
    if (colunas === undefined) {
      faltas.push(`${requisito.grupo}:tabela`);
      continue;
    }
    for (const coluna of requisito.colunas) {
      if (!colunas.has(coluna)) faltas.push(`${requisito.grupo}:${coluna}`);
    }
  }
  return { compativel: faltas.length === 0, faltas };
}

function normalizarNome(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const normalizado = valor.trim().toUpperCase();
  return /^[A-Z][A-Z0-9_$]{0,62}$/.test(normalizado) ? normalizado : null;
}

function normalizarNomeObrigatorio(valor: string): string {
  const normalizado = normalizarNome(valor);
  if (normalizado === null) throw new Error('Nome inválido no inventário Consumer.');
  return normalizado;
}
