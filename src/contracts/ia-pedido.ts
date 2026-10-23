import type { ProvedorIa } from './configuracao-ia';
import { modeloGeminiValido } from './modelos-ia';
import { validarDiagnosticoIa, type ResultadoTesteIa } from './diagnostico-ia';
export const IA_PEDIDO_OBTER = 'configuracoes:ia-pedido:obter';
export const IA_PEDIDO_SALVAR = 'configuracoes:ia-pedido:salvar';
export const IA_PEDIDO_TESTAR = 'configuracoes:ia-pedido:testar';
export type ConfiguracaoIaPedido = Readonly<{
  habilitada: boolean;
  provedor: ProvedorIa | 'local';
  endpointLocal?: string;
  modelo: string;
  contextoLoja: string;
  timeoutMs: number;
  maxTokensSaida: number;
  maxConsultasPedido: number;
  maxConsultasDia: number;
  maxCaracteresContexto: number;
}>;
type CampoEscolhaIa =
  | 'prato'
  | 'quantidade'
  | 'formato'
  | 'guarnicao'
  | 'salada'
  | 'observacao'
  | 'lista_hortifruti'
  | 'modalidade'
  | 'pagamento';
export type EscolhaIaPedido = Readonly<{ campo: CampoEscolhaIa; valor: string; trecho: string }>;
export type InterpretacaoIaPedido = Readonly<{
  escolhas: readonly EscolhaIaPedido[];
  exigeHumano: boolean;
}>;
export type ContextoInterpretacaoPedido = Readonly<{
  mensagem: string;
  contextoLoja: string;
  regrasDia: string;
  pratos: readonly Readonly<{
    numero: number;
    nome: string;
    acompanhamentos: readonly string[];
    incluiGuarnicao: boolean;
    opcoesGuarnicao: readonly string[];
    opcoesSalada: readonly string[];
  }>[];
  etapa: string;
  somenteQuentinhas?: true;
  quantidadePendente?: number;
  itemAtual: Readonly<{
    nome: string;
    quantidade: number | null;
    formato: string | null;
    guarnicao: string | null;
    salada: string | null;
  }> | null;
}>;
export type ProvedorInterpretacaoPedido = Readonly<{
  interpretar: (
    config: ConfiguracaoIaPedido,
    contexto: ContextoInterpretacaoPedido,
  ) => Promise<InterpretacaoIaPedido | undefined>;
}>;
export interface ConfiguracaoIaPedidos {
  obterConfiguracaoIaPedido(lojaId: string): Promise<ConfiguracaoIaPedido>;
  salvarConfiguracaoIaPedido(lojaId: string, config: ConfiguracaoIaPedido): Promise<void>;
  reservarConsultaIaPedido(
    entrada: Readonly<{
      lojaId: string;
      contatoId: string;
      pedidoId: string;
      revisao: number;
      correlacao: string;
      recebidaEmMs: number;
      observadaEmMs?: number;
      sequenciaRecepcao?: number;
      mensagem: string;
      finalidade?: 'organizar_hortifruti';
    }>,
  ): Promise<boolean>;
  reservarTesteIaPedido(lojaId: string, correlacao: string): Promise<boolean>;
}
export function configuracaoIaPedidoInicial(): ConfiguracaoIaPedido {
  return {
    habilitada: false,
    provedor: 'gemini',
    endpointLocal: 'http://127.0.0.1:11434/v1',
    modelo: '',
    contextoLoja: '',
    timeoutMs: 8000,
    maxTokensSaida: 1024,
    maxConsultasPedido: 12,
    maxConsultasDia: 200,
    maxCaracteresContexto: 12000,
  };
}
export function validarConfiguracaoIaPedido(valor: unknown): ConfiguracaoIaPedido {
  const c = registro(valor);
  if (
    !camposConfiguracaoValidos(c) ||
    typeof c['habilitada'] !== 'boolean' ||
    !provedorPedidoValido(c['provedor'])
  )
    throw new Error('Configuração IA inválida.');
  const modelo = texto(c['modelo'], 100);
  const provedor = c['provedor'];
  conferirModeloPedido(modelo, provedor, c['habilitada']);
  return {
    habilitada: c['habilitada'],
    provedor,
    endpointLocal: validarEndpointLocalIa(c['endpointLocal'] ?? 'http://127.0.0.1:11434/v1'),
    modelo,
    contextoLoja: texto(c['contextoLoja'], 2000),
    timeoutMs: inteiro(c['timeoutMs'], 1000, 15000),
    maxTokensSaida: inteiro(c['maxTokensSaida'], 256, 2048),
    maxConsultasPedido: inteiro(c['maxConsultasPedido'], 1, 30),
    maxConsultasDia: inteiro(c['maxConsultasDia'], 1, 5000),
    maxCaracteresContexto: inteiro(c['maxCaracteresContexto'], 2000, 16000),
  };
}
function conferirModeloPedido(
  modelo: string,
  provedor: ConfiguracaoIaPedido['provedor'],
  habilitada: boolean,
): void {
  const padrao = provedor === 'local' ? /^[a-zA-Z\d][a-zA-Z\d._:/-]*$/ : /^[a-zA-Z\d._-]+$/;
  if ((modelo && !padrao.test(modelo)) || (habilitada && !modelo))
    throw new Error('Informe o identificador do modelo disponível na sua conta.');
  if (provedor === 'gemini' && modelo && !modeloGeminiValido(modelo))
    throw new Error('Escolha um modelo Gemini. A chave de API pertence somente ao cofre.');
  if (provedor === 'local' && /(?:^|[:/-])cloud(?:$|[:/-])/i.test(modelo))
    throw new Error('Escolha um modelo baixado localmente, não uma variante cloud.');
}
function camposConfiguracaoValidos(c: Record<string, unknown>): boolean {
  const campos = [
    'habilitada',
    'provedor',
    'modelo',
    'contextoLoja',
    'timeoutMs',
    'maxTokensSaida',
    'maxConsultasPedido',
    'maxConsultasDia',
    'maxCaracteresContexto',
    'endpointLocal',
  ];
  const chaves = Object.keys(c);
  return [9, 10].includes(chaves.length) && chaves.every((chave) => campos.includes(chave));
}
function provedorPedidoValido(valor: unknown): valor is ConfiguracaoIaPedido['provedor'] {
  return typeof valor === 'string' && ['gemini', 'openai', 'local'].includes(valor);
}
export function validarEndpointLocalIa(valor: unknown): string {
  if (
    typeof valor !== 'string' ||
    !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?\/v1\/?$/.test(valor)
  )
    throw new Error('Use somente servidor IA neste computador, com URL http://127.0.0.1:porta/v1.');
  const url = new URL(valor.replace('localhost', '127.0.0.1'));
  return `${url.origin}/v1`;
}
export function validarInterpretacaoIaPedido(valor: unknown): InterpretacaoIaPedido {
  const r = registro(valor);
  if (
    Object.keys(r).length !== 2 ||
    typeof r['exigeHumano'] !== 'boolean' ||
    !Array.isArray(r['escolhas']) ||
    r['escolhas'].length > 8
  )
    throw new Error('Interpretação inválida.');
  return {
    exigeHumano: r['exigeHumano'],
    escolhas: r['escolhas'].map((e: unknown) => {
      const c = registro(e);
      const campo = c['campo'] as CampoEscolhaIa;
      if (
        Object.keys(c).length !== 3 ||
        ![
          'prato',
          'quantidade',
          'formato',
          'guarnicao',
          'salada',
          'observacao',
          'lista_hortifruti',
          'modalidade',
          'pagamento',
        ].includes(campo)
      )
        throw new Error('Campo IA inválido.');
      const limite = campo === 'lista_hortifruti' ? 2000 : 240;
      return { campo, valor: texto(c['valor'], limite), trecho: texto(c['trecho'], limite) };
    }),
  };
}
export function validarTesteIaPedido(valor: unknown): ResultadoTesteIa {
  const r = registro(valor);
  const chaves = Object.keys(r);
  if (
    ![1, 2].includes(chaves.length) ||
    chaves.some((c) => !['disponivel', 'diagnostico'].includes(c)) ||
    typeof r['disponivel'] !== 'boolean'
  )
    throw new Error('Resposta de teste IA inválida.');
  return {
    disponivel: r['disponivel'],
    ...(r['diagnostico'] === undefined
      ? {}
      : { diagnostico: validarDiagnosticoIa(r['diagnostico']) }),
  };
}
function registro(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Valor IA inválido.');
  return valor as Record<string, unknown>;
}
function texto(valor: unknown, limite: number): string {
  if (
    typeof valor !== 'string' ||
    valor.length > limite ||
    Array.from(valor).some((c) => c.charCodeAt(0) < 32 && !['\t', '\n', '\r'].includes(c))
  )
    throw new Error('Texto IA inválido.');
  return valor.trim();
}
function inteiro(valor: unknown, min: number, max: number): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < min || valor > max)
    throw new Error('Limite IA inválido.');
  return valor;
}
