import { err, ok, type Result } from '@shared/result';
import { resolverComandoOptOut, type EscopoOptOut } from './preferencias-mensagem';
import { simplificarSolicitacaoOpcao } from './escolhas-pedido';
import { DICA_NAVEGACAO_ATENDIMENTO, numerarOpcoesAtendimento } from './formatacao-atendimento';
import type { ListaComprasAtendimento } from './lista-compras-atendimento';

export const DURACAO_CONVERSA_PADRAO_MS = 12 * 60 * 60 * 1_000;

export type CodigoOpcaoMenu = 'cardapio' | 'delivery' | 'duvidas_atendente' | 'outros';

export type OpcaoMenuAtendimento = Readonly<{
  numero: 1 | 2 | 3 | 4;
  codigo: CodigoOpcaoMenu;
  rotulo: string;
}>;

export type MenuAtendimento = Readonly<{
  saudacao: string;
  opcoes: readonly OpcaoMenuAtendimento[];
  texto: string;
}>;

export type ConfiguracaoMenuAtendimento = Readonly<{
  nomeLoja: string;
  saudacao?: string;
  rotulos?: Readonly<Partial<Record<CodigoOpcaoMenu, string>>>;
}>;

export type ErroMenuAtendimento = Readonly<{
  codigo:
    | 'NOME_LOJA_OBRIGATORIO'
    | 'NOME_LOJA_INVALIDO'
    | 'SAUDACAO_INVALIDA'
    | 'ROTULO_INVALIDO'
    | 'TEXTO_MENU_INVALIDO';
  mensagem: string;
}>;

export type EstadoConversaAtendimento =
  | 'nova'
  | 'menu_apresentado'
  | 'menu_outros'
  | 'automatica'
  | 'aguardando_ferramenta'
  | 'aguardando_humano'
  | 'humana'
  | 'suprimida'
  | 'expirada'
  | 'encerrada';

export type ConversaAtendimento = Readonly<{
  estado: EstadoConversaAtendimento;
  ultimaInteracaoEmMs: number;
  listaCompras?: ListaComprasAtendimento;
}>;

export type EventoEntradaAtendimento = Readonly<{
  correlacao: string;
  direcao: 'recebida' | 'propria';
  mensagem: string;
  agoraEmMs: number;
  conversa?: ConversaAtendimento;
  duracaoConversaMs?: number;
  comandosMenu?: readonly string[];
}>;

const MARCA_ENTRADA_PERMITIDA: unique symbol = Symbol('entrada-permitida-atendimento');

export type EntradaPermitidaAtendimento = Readonly<
  EventoEntradaAtendimento & { [MARCA_ENTRADA_PERMITIDA]: true }
>;

export type DecisaoGateEntrada =
  | Readonly<{ acao: 'processar'; entrada: EntradaPermitidaAtendimento }>
  | Readonly<{ acao: 'registrar_opt_out'; escopo: EscopoOptOut }>
  | Readonly<{
      acao:
        | 'ignorar_duplicado'
        | 'ignorar_mensagem_propria'
        | 'ignorar_suprimido'
        | 'ignorar_evento_invalido';
    }>;

export type DecisaoEntrada =
  'apresentar_menu' | 'continuar_conversa' | 'aguardar_processamento' | 'ignorar_automacao';

export type EvidenciaEstoqueProduto = Readonly<{
  quantidade: number;
  produtoAtivo: boolean;
  estoqueControlado: boolean;
  coletadoEmMs: number;
  validoAteEmMs: number;
}>;

export type DisponibilidadeProduto =
  | 'disponivel'
  | 'ocultar_sem_estoque'
  | 'ocultar_indisponivel'
  | 'sugerir_com_indisponibilidade'
  | 'desconhecida';

const LIMITE_NOME_LOJA = 80;
const LIMITE_SAUDACAO = 240;
const LIMITE_ROTULO = 80;
const LIMITE_TEXTO_MENU = 800;

const OPCOES_PADRAO = Object.freeze([
  Object.freeze({ numero: 1, codigo: 'cardapio', rotulo: 'Cardápio do dia' }),
  Object.freeze({ numero: 2, codigo: 'delivery', rotulo: 'Delivery e produtos' }),
  Object.freeze({
    numero: 3,
    codigo: 'duvidas_atendente',
    rotulo: 'Tirar dúvidas ou falar com atendente',
  }),
  Object.freeze({ numero: 4, codigo: 'outros', rotulo: 'Outros: finanças, PIX e mais opções' }),
] satisfies readonly OpcaoMenuAtendimento[]);

const COMANDOS_MENU_PADRAO = new Set(['menu', 'inicio', 'oi', 'ola']);

const SINONIMOS_OPCAO: Readonly<Record<CodigoOpcaoMenu, readonly string[]>> = {
  cardapio: ['1', 'cardapio', 'cardapio do dia', 'menu do dia', 'ver cardapio', 'ver o cardapio'],
  delivery: [
    '2',
    'delivery',
    'delivery e produtos',
    'produto',
    'produtos',
    'pedido',
    'pedidos',
    'fazer um pedido',
    'fazer pedido',
    'entrega',
  ],
  duvidas_atendente: [
    '3',
    'duvida',
    'duvidas',
    'atendente',
    'humano',
    'falar com atendente',
    'falar com humano',
    'tirar duvidas',
    'ajuda',
  ],
  outros: ['4', 'outros', 'financeiro', 'financas', 'pix'],
};

function normalizarComando(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:]+$/g, '')
    .trim();
}

function possuiQuebraDeLinha(valor: string): boolean {
  return /[\r\n]/.test(valor);
}

function criarOpcoes(
  rotulos: ConfiguracaoMenuAtendimento['rotulos'],
): Result<readonly OpcaoMenuAtendimento[], ErroMenuAtendimento> {
  const opcoes: OpcaoMenuAtendimento[] = [];
  for (const opcao of OPCOES_PADRAO) {
    const rotulo = rotulos?.[opcao.codigo]?.trim() ?? opcao.rotulo;
    if (rotulo.length === 0 || rotulo.length > LIMITE_ROTULO || possuiQuebraDeLinha(rotulo)) {
      return err({
        codigo: 'ROTULO_INVALIDO',
        mensagem: `O rótulo da opção ${String(opcao.numero)} deve ter entre 1 e ${String(LIMITE_ROTULO)} caracteres e ocupar uma linha.`,
      });
    }
    opcoes.push(Object.freeze({ ...opcao, rotulo }));
  }
  return ok(Object.freeze(opcoes));
}

export function criarMenuAtendimento(
  configuracao: ConfiguracaoMenuAtendimento,
): Result<MenuAtendimento, ErroMenuAtendimento> {
  const nomeLoja = configuracao.nomeLoja.trim();
  if (nomeLoja.length === 0) {
    return err({
      codigo: 'NOME_LOJA_OBRIGATORIO',
      mensagem: 'Informe o nome da loja para montar o atendimento.',
    });
  }
  if (nomeLoja.length > LIMITE_NOME_LOJA || possuiQuebraDeLinha(nomeLoja)) {
    return err({
      codigo: 'NOME_LOJA_INVALIDO',
      mensagem: `O nome da loja deve ter no máximo ${String(LIMITE_NOME_LOJA)} caracteres e ocupar uma linha.`,
    });
  }

  const saudacaoConfigurada = configuracao.saudacao?.trim();
  const saudacao =
    saudacaoConfigurada === undefined || saudacaoConfigurada.length === 0
      ? `Olá! Você está falando com ${nomeLoja}. Como podemos ajudar?`
      : saudacaoConfigurada;
  if (saudacao.length > LIMITE_SAUDACAO) {
    return err({
      codigo: 'SAUDACAO_INVALIDA',
      mensagem: `A saudação deve ter no máximo ${String(LIMITE_SAUDACAO)} caracteres.`,
    });
  }

  const resultadoOpcoes = criarOpcoes(configuracao.rotulos);
  if (!resultadoOpcoes.ok) return resultadoOpcoes;

  const linhas = numerarOpcoesAtendimento(resultadoOpcoes.value.map((opcao) => opcao.rotulo));
  const texto = [saudacao, linhas, DICA_NAVEGACAO_ATENDIMENTO].join('\n\n');
  if (texto.length > LIMITE_TEXTO_MENU) {
    return err({
      codigo: 'TEXTO_MENU_INVALIDO',
      mensagem: `O menu completo deve ter no máximo ${String(LIMITE_TEXTO_MENU)} caracteres.`,
    });
  }

  return ok(Object.freeze({ saudacao, opcoes: resultadoOpcoes.value, texto }));
}

export function avaliarGateEntradaAtendimento(
  entrada: Readonly<{
    evento: EventoEntradaAtendimento;
    correlacaoJaProcessada: boolean;
    atendimentoAutomaticoBloqueado: boolean;
  }>,
): DecisaoGateEntrada {
  const correlacao = entrada.evento.correlacao.trim();
  if (correlacao.length === 0 || !Number.isFinite(entrada.evento.agoraEmMs)) {
    return { acao: 'ignorar_evento_invalido' };
  }
  if (entrada.evento.direcao === 'propria') return { acao: 'ignorar_mensagem_propria' };
  if (entrada.correlacaoJaProcessada) return { acao: 'ignorar_duplicado' };

  const escopoOptOut = resolverComandoOptOut(entrada.evento.mensagem);
  if (escopoOptOut) return { acao: 'registrar_opt_out', escopo: escopoOptOut };
  if (entrada.atendimentoAutomaticoBloqueado) return { acao: 'ignorar_suprimido' };

  return {
    acao: 'processar',
    entrada: Object.freeze({
      ...entrada.evento,
      correlacao,
      [MARCA_ENTRADA_PERMITIDA]: true as const,
    }),
  };
}

function automacaoEstaSuspensa(conversa: ConversaAtendimento | undefined): boolean {
  return (
    conversa?.estado === 'aguardando_humano' ||
    conversa?.estado === 'humana' ||
    conversa?.estado === 'suprimida'
  );
}

function conversaPrecisaDeMenu(
  entrada: EntradaPermitidaAtendimento,
  duracaoConversaMs: number,
): boolean {
  const conversa = entrada.conversa;
  if (!conversa) return true;
  if (!Number.isFinite(entrada.agoraEmMs)) return true;
  if (!Number.isFinite(conversa.ultimaInteracaoEmMs)) return true;
  if (conversa.ultimaInteracaoEmMs > entrada.agoraEmMs) return true;
  if (['nova', 'expirada', 'encerrada'].includes(conversa.estado)) return true;
  return entrada.agoraEmMs - conversa.ultimaInteracaoEmMs >= duracaoConversaMs;
}

export function decidirEntradaAtendimento(entrada: EntradaPermitidaAtendimento): DecisaoEntrada {
  if (clientePedeMenu(entrada)) return 'apresentar_menu';
  if (automacaoEstaSuspensa(entrada.conversa)) return 'ignorar_automacao';
  if (entrada.conversa?.estado === 'aguardando_ferramenta') return 'aguardar_processamento';

  const duracaoConfigurada = entrada.duracaoConversaMs ?? DURACAO_CONVERSA_PADRAO_MS;
  const duracao =
    Number.isFinite(duracaoConfigurada) && duracaoConfigurada > 0
      ? duracaoConfigurada
      : DURACAO_CONVERSA_PADRAO_MS;
  const comandosMenu = new Set([
    ...COMANDOS_MENU_PADRAO,
    ...(entrada.comandosMenu ?? []).map(normalizarComando).filter(Boolean),
  ]);
  if (
    conversaPrecisaDeMenu(entrada, duracao) ||
    comandosMenu.has(normalizarComando(entrada.mensagem))
  ) {
    return 'apresentar_menu';
  }

  return 'continuar_conversa';
}

function clientePedeMenu(entrada: EntradaPermitidaAtendimento): boolean {
  return entrada.conversa?.estado !== 'suprimida' && solicitaReinicioMenu(entrada.mensagem);
}
export function solicitaReinicioMenu(mensagem: string): boolean {
  return ['menu', 'inicio', 'voltar ao menu', 'voltar ao inicio', 'reiniciar atendimento'].includes(
    simplificarSolicitacaoOpcao(normalizarComando(mensagem)),
  );
}

export function resolverOpcaoMenu(
  mensagem: string,
  sinonimosPersonalizados: Readonly<Partial<Record<CodigoOpcaoMenu, readonly string[]>>> = {},
): CodigoOpcaoMenu | undefined {
  if (solicitaCardapioNatural(mensagem)) return 'cardapio';
  const normalizada = simplificarSolicitacaoOpcao(
    normalizarComando(mensagem).replace(
      /^(?:b dia|bom dia|boa tarde|boa noite|oi|ola)[,!.\s]+(?=[1-4]$)/u,
      '',
    ),
  );
  if (resolverComandoOptOut(normalizada)) return undefined;
  const correspondencias = (Object.keys(SINONIMOS_OPCAO) as CodigoOpcaoMenu[]).filter((codigo) => {
    const sinonimos = [...SINONIMOS_OPCAO[codigo], ...(sinonimosPersonalizados[codigo] ?? [])].map(
      normalizarComando,
    );
    return sinonimos.includes(normalizada);
  });
  return correspondencias.length === 1 ? correspondencias[0] : undefined;
}
function solicitaCardapioNatural(mensagem: string): boolean {
  const texto = normalizarComando(mensagem)
    .replace(/^(?:bom dia|boa tarde|boa noite|oi|ola)[,.!\s]+/u, '')
    .replace(/\s+/gu, ' ');
  return /^(?:(?:qual (?:e )?|tem |manda |mande |envia |envie |me manda |me envia |pode (?:me )?(?:mandar|enviar) )?o )?cardapio(?: de hoje| do dia| hoje)?(?: por favor)?$/u.test(
    texto,
  );
}

function evidenciaEstoqueInvalida(evidencia: EvidenciaEstoqueProduto, agoraEmMs: number): boolean {
  if (!evidencia.estoqueControlado) return true;
  if (!Number.isFinite(agoraEmMs)) return true;
  if (!Number.isFinite(evidencia.coletadoEmMs)) return true;
  if (!Number.isFinite(evidencia.validoAteEmMs)) return true;
  if (!Number.isFinite(evidencia.quantidade) || evidencia.quantidade < 0) return true;
  if (evidencia.coletadoEmMs > agoraEmMs) return true;
  if (evidencia.validoAteEmMs < agoraEmMs) return true;
  return evidencia.validoAteEmMs < evidencia.coletadoEmMs;
}

export function avaliarDisponibilidadeProduto(
  entrada: Readonly<{
    evidencia?: EvidenciaEstoqueProduto;
    oferecerSemEstoque: boolean;
    agoraEmMs: number;
  }>,
): DisponibilidadeProduto {
  const evidencia = entrada.evidencia;
  if (!evidencia) return 'desconhecida';
  if (!evidencia.produtoAtivo) return 'ocultar_indisponivel';
  if (evidenciaEstoqueInvalida(evidencia, entrada.agoraEmMs)) return 'desconhecida';
  if (evidencia.quantidade > 0) return 'disponivel';
  return entrada.oferecerSemEstoque ? 'sugerir_com_indisponibilidade' : 'ocultar_sem_estoque';
}
