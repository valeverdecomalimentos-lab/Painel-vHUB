type TipoCampoConsumer = 'booleano' | 'data' | 'inteiro' | 'numero' | 'texto';

export type CampoConsultaConsumer = Readonly<{
  alias: string;
  coluna: string;
  expressao?: string;
  nome: string;
  tipo: TipoCampoConsumer;
}>;

export type ConsultaConsumer = Readonly<{
  alias?: string;
  campos: readonly CampoConsultaConsumer[];
  chave: string;
  juncao?: string;
  tabela: string;
}>;

type ValorConsumer = boolean | number | string | null;
type RegistroConsumer = Readonly<Record<string, ValorConsumer>>;

interface EstadoLeitura {
  anterior: CampoConsultaConsumer | null;
  atual: Record<string, ValorConsumer> | null;
  registros: Record<string, ValorConsumer>[];
}

type LinhaIsql = Readonly<{
  campos: readonly CampoConsultaConsumer[];
  estado: EstadoLeitura;
  linha: string;
  primeiroAlias: string;
  porAlias: ReadonlyMap<string, CampoConsultaConsumer>;
}>;

export function criarConsultaConsumer(definicao: ConsultaConsumer): string {
  const campos = definicao.campos
    .map((campo) => `    ${expressaoSql(campo, definicao)} AS ${campo.alias}`)
    .join(',\n');
  const chave = definicao.campos.find((campo) => campo.nome === definicao.chave);
  if (chave === undefined)
    throw new Error('A consulta Consumer precisa declarar sua chave primária.');
  const tabela = `${definicao.tabela}${definicao.alias === undefined ? '' : ` ${definicao.alias}`}`;
  const ordem = definicao.alias === undefined ? chave.coluna : `${definicao.alias}.${chave.coluna}`;
  return [
    'SET BAIL ON;',
    'SET LIST ON;',
    'SET COUNT OFF;',
    `SELECT\n${campos}`,
    `FROM ${tabela}${definicao.juncao === undefined ? '' : `\n${definicao.juncao}`}`,
    `ORDER BY ${ordem};`,
    'QUIT;',
    '',
  ].join('\n');
}

export function lerSaidaIsql(
  saida: string,
  campos: readonly CampoConsultaConsumer[],
): RegistroConsumer[] {
  const porAlias = new Map(campos.map((campo) => [campo.alias.toUpperCase(), campo]));
  const primeiroAlias = campos[0]?.alias.toUpperCase();
  if (primeiroAlias === undefined) throw new Error('A consulta Consumer precisa declarar campos.');
  const estado: EstadoLeitura = { anterior: null, atual: null, registros: [] };
  for (const linhaOriginal of saida.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    interpretarLinha({
      campos,
      estado,
      linha: linhaOriginal.replace(/^SQL>\s*/i, ''),
      primeiroAlias,
      porAlias,
    });
  }
  registrarAtual(estado);
  return estado.registros;
}

function interpretarLinha({ campos, estado, linha, primeiroAlias, porAlias }: LinhaIsql): void {
  if (ehErroIsql(linha)) {
    throw new Error('O isql reportou uma falha ao consultar o backup Consumer.');
  }
  const encontrado = encontrarCampo(linha, porAlias);
  if (encontrado === null) {
    adicionarLinhaTexto(linha, estado);
    return;
  }
  const { campo, valor } = encontrado;
  if (
    campo.alias.toUpperCase() === primeiroAlias &&
    estado.atual?.[campos[0]?.nome ?? ''] !== undefined
  ) {
    registrarAtual(estado);
  }
  estado.atual ??= {};
  estado.atual[campo.nome] = interpretarValor(valor, campo.tipo);
  estado.anterior = campo;
}

function ehErroIsql(linha: string): boolean {
  return /^(?:Database:|Statement failed|Dynamic SQL Error|-SQL error)/i.test(linha.trim());
}

function encontrarCampo(
  linha: string,
  porAlias: ReadonlyMap<string, CampoConsultaConsumer>,
): Readonly<{ campo: CampoConsultaConsumer; valor: string }> | null {
  const encontrado = /^\s*([A-Za-z][A-Za-z0-9_]*)\s+(.*)$/.exec(linha);
  const campo = encontrado === null ? undefined : porAlias.get(encontrado[1]?.toUpperCase() ?? '');
  return campo === undefined || encontrado === null ? null : { campo, valor: encontrado[2] ?? '' };
}

function adicionarLinhaTexto(linha: string, estado: EstadoLeitura): void {
  if (estado.atual === null || estado.anterior?.tipo !== 'texto' || !linha.trim()) return;
  estado.atual[estado.anterior.nome] =
    `${String(estado.atual[estado.anterior.nome] ?? '')}\n${linha}`;
}

function registrarAtual(estado: EstadoLeitura): void {
  if (estado.atual === null || Object.keys(estado.atual).length === 0) return;
  estado.registros.push(estado.atual);
  estado.atual = null;
  estado.anterior = null;
}

function expressaoSql(campo: CampoConsultaConsumer, definicao: ConsultaConsumer): string {
  const valor =
    campo.expressao ??
    `${definicao.alias === undefined ? '' : `${definicao.alias}.`}${campo.coluna}`;
  return campo.tipo === 'texto'
    ? `REPLACE(REPLACE(${valor}, ASCII_CHAR(13), ' '), ASCII_CHAR(10), ' ')`
    : valor;
}

function interpretarValor(valor: string, tipo: TipoCampoConsumer): ValorConsumer {
  const fonte = valor.trim();
  if (!fonte || /^<null>$/i.test(fonte)) return null;
  if (tipo === 'texto') return valor;
  if (tipo === 'data') return normalizarData(fonte);
  if (tipo === 'booleano') return interpretarBooleano(fonte);
  return interpretarNumero(fonte, tipo === 'inteiro');
}

function interpretarNumero(valor: string, inteiro: boolean): number | string {
  const normalizado = valor.includes('.') || !valor.includes(',') ? valor : valor.replace(',', '.');
  const numero = Number(normalizado);
  return !Number.isFinite(numero) || (inteiro && !Number.isSafeInteger(numero)) ? valor : numero;
}

function interpretarBooleano(valor: string): boolean | string {
  if (['1', 'S', 'Y', 'SIM', 'TRUE', 'T'].includes(valor.toUpperCase())) return true;
  if (['0', 'N', 'NAO', 'NÃO', 'FALSE', 'F'].includes(valor.toUpperCase())) return false;
  return valor;
}

function normalizarData(valor: string): string {
  const partes =
    /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?)?(?:\s*([+-]\d{2}:?\d{2}|Z))?$/i.exec(
      valor,
    );
  if (partes?.[2] === undefined) return valor;
  const milissegundos = partes[3] === undefined ? '' : `.${partes[3].slice(0, 3).padEnd(3, '0')}`;
  return `${partes[1] ?? ''}T${partes[2]}${milissegundos}${partes[4] ?? ''}`;
}
