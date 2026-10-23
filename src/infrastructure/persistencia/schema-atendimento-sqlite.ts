import type { DatabaseSync } from 'node:sqlite';

type LinhaNome = Readonly<{ name: string }>;
type LinhaIntegridade = Readonly<{ quick_check: string }>;
type LinhaColuna = Readonly<{
  dflt_value: string | null;
  name: string;
  notnull: number;
  pk: number;
}>;

const COLUNAS_SCHEMA_ATUAL = {
  configuracoes_atendimento: ['loja_id', 'configuracao_json'],
  conversas_atendimento: ['loja_id', 'contato_id', 'estado', 'ultima_interacao_em_ms'],
  eventos_atendimento: ['loja_id', 'correlacao', 'contato_id', 'recebida_em_ms', 'resultado'],
  migrations_atendimento: ['versao', 'aplicada_em_ms'],
  outbox_atendimento: [
    'idempotencia',
    'loja_id',
    'contato_id',
    'correlacao_origem',
    'finalidade',
    'criada_em_ms',
    'mensagem_json',
    'estado',
    'identificador_externo',
    'atualizada_em_ms',
  ],
  preferencias_atendimento: ['loja_id', 'contato_id', 'escopo', 'registrada_em_ms'],
  processamentos_atendimento: ['loja_id', 'correlacao', 'contato_id', 'motivo', 'criado_em_ms'],
} as const;

const CHAVES_PRIMARIAS = {
  configuracoes_atendimento: ['loja_id'],
  conversas_atendimento: ['loja_id', 'contato_id'],
  eventos_atendimento: ['loja_id', 'correlacao'],
  migrations_atendimento: ['versao'],
  outbox_atendimento: ['idempotencia'],
  preferencias_atendimento: ['loja_id', 'contato_id', 'escopo'],
  processamentos_atendimento: ['loja_id', 'correlacao', 'motivo'],
} as const;

const COLUNAS_NAO_NULAS = {
  configuracoes_atendimento: ['configuracao_json'],
  conversas_atendimento: ['loja_id', 'contato_id', 'estado', 'ultima_interacao_em_ms'],
  eventos_atendimento: ['loja_id', 'correlacao', 'contato_id', 'recebida_em_ms'],
  migrations_atendimento: ['aplicada_em_ms'],
  outbox_atendimento: [
    'loja_id',
    'contato_id',
    'correlacao_origem',
    'finalidade',
    'criada_em_ms',
    'mensagem_json',
    'estado',
  ],
  preferencias_atendimento: ['loja_id', 'contato_id', 'escopo', 'registrada_em_ms'],
  processamentos_atendimento: ['loja_id', 'correlacao', 'contato_id', 'motivo', 'criado_em_ms'],
} as const;

const INDICES_OBRIGATORIOS = new Set([
  'eventos_atendimento_contato_idx',
  'outbox_atendimento_pendente_idx',
]);

type TabelaAtendimento = keyof typeof COLUNAS_SCHEMA_ATUAL;

export function validarSchemaAtendimento(banco: DatabaseSync): void {
  const integridade = banco.prepare('PRAGMA quick_check').get() as LinhaIntegridade;
  if (integridade.quick_check !== 'ok') falharSchema('corrompida');
  const indices = new Set(
    (
      banco
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'")
        .all() as LinhaNome[]
    ).map((linha) => linha.name),
  );
  for (const indice of INDICES_OBRIGATORIOS) {
    if (!indices.has(indice)) falharSchema('incompleta');
  }
  for (const tabela of Object.keys(COLUNAS_SCHEMA_ATUAL) as TabelaAtendimento[]) {
    validarTabela(banco, tabela);
  }
}

function validarTabela(banco: DatabaseSync, tabela: TabelaAtendimento): void {
  const colunas = banco.prepare(`PRAGMA table_info(${tabela})`).all() as LinhaColuna[];
  const porNome = new Map(colunas.map((coluna) => [coluna.name, coluna]));
  for (const nome of COLUNAS_SCHEMA_ATUAL[tabela]) {
    if (!porNome.has(nome)) falharSchema('incompleta');
  }
  const chavePrimaria = colunas
    .filter((coluna) => coluna.pk > 0)
    .sort((a, b) => a.pk - b.pk)
    .map((coluna) => coluna.name);
  if (JSON.stringify(chavePrimaria) !== JSON.stringify(CHAVES_PRIMARIAS[tabela])) {
    falharSchema('incompatível');
  }
  for (const nome of COLUNAS_NAO_NULAS[tabela]) {
    if (porNome.get(nome)?.notnull !== 1) falharSchema('incompatível');
  }
  if (tabela === 'outbox_atendimento' && porNome.get('estado')?.dflt_value !== "'pendente'") {
    falharSchema('incompatível');
  }
}

function falharSchema(estado: 'corrompida' | 'incompleta' | 'incompatível'): never {
  throw new Error(`A base local de atendimento está ${estado}.`);
}
export function validarRetencaoAtendimento(valor: number): number {
  if (!Number.isSafeInteger(valor) || valor <= 0)
    throw new Error('Política de retenção do atendimento inválida.');
  return valor;
}
