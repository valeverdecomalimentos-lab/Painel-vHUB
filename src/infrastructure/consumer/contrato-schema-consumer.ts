import { lerSaidaIsql, type CampoConsultaConsumer } from './leitor-saida-isql';

export type GrupoConsumer =
  | 'categorias'
  | 'contaCorrente'
  | 'contatos'
  | 'entregas'
  | 'formasPagamento'
  | 'itensPedido'
  | 'origensPedido'
  | 'pagamentos'
  | 'pedidos'
  | 'produtoDetalhes'
  | 'produtos'
  | 'tiposEntrega';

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

const REQUISITOS_SCHEMA: readonly RequisitoSchema[] = [
  { grupo: 'contatos', tabela: 'CONTATOS', colunas: ['CODIGO', 'NOME', 'FONECELULAR'] },
  { grupo: 'categorias', tabela: 'ETIQUETAS', colunas: ['CODIGO', 'DESCRICAO'] },
  {
    grupo: 'produtos',
    tabela: 'PRODUTOS',
    colunas: ['CODIGO', 'NOME', 'PRECOVENDA', 'ESTOQUEATUAL'],
  },
  { grupo: 'produtoDetalhes', tabela: 'PRODUTODETALHE', colunas: ['CODIGO', 'CODIGOPRODUTO'] },
  { grupo: 'origensPedido', tabela: 'PEDIDOORIGEM', colunas: ['CODIGO', 'DESCRICAO'] },
  { grupo: 'pedidos', tabela: 'PEDIDOS', colunas: ['CODIGO', 'DATAFECHAMENTO', 'VALORTOTAL'] },
  {
    grupo: 'itensPedido',
    tabela: 'ITENSPEDIDO',
    colunas: ['CODIGO', 'CODIGOPEDIDO', 'QUANTIDADE'],
  },
  { grupo: 'pagamentos', tabela: 'PAGAMENTOS', colunas: ['CODIGO', 'CODIGOPEDIDO', 'VALOR'] },
  { grupo: 'formasPagamento', tabela: 'FORMASPAGAMENTO', colunas: ['CODIGO', 'DESCRICAO'] },
  { grupo: 'contaCorrente', tabela: 'CONTACORRENTE', colunas: ['CODIGO', 'CODIGOCLIENTE'] },
  { grupo: 'entregas', tabela: 'DELIVERY', colunas: ['CODIGOPEDIDO'] },
  { grupo: 'tiposEntrega', tabela: 'TIPOENTREGA', colunas: ['CODIGO', 'DESCRICAO'] },
];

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
