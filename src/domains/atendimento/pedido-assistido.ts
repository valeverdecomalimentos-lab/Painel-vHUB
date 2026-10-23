import { validarPratosCardapio, type PratoCardapio } from './pratos-cardapio';
import { textoListaHortifruti, listaHortifrutiRecebida } from './lista-hortifruti';
import { organizacaoListaValida } from './organizacao-lista-hortifruti';
import { validarRecebimentoPedido, type RecebimentoPedido } from './recebimento-pedido';
import { validarPreferenciasIniciaisPedido } from './preferencias-iniciais-pedido';

export type EtapaPedido =
  | 'setor'
  | 'lista_hortifruti'
  | 'prato'
  | 'quantidade'
  | 'formato'
  | 'guarnicao'
  | 'salada'
  | 'observacao_item'
  | 'mais_itens'
  | 'modalidade'
  | 'endereco'
  | 'pagamento'
  | 'troco'
  | 'observacao_pedido'
  | 'confirmacao';
export type ModalidadePedido = 'entrega' | 'retirada' | 'local';
export type FormaPagamentoPedido = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'maquininha';
export type ItemPedidoAssistido = Readonly<{
  prato: PratoCardapio;
  quantidade: number | null;
  formato: string | null;
  guarnicao: string | null;
  salada: string | null;
  observacoes: string;
}>;
export type PedidoAssistido = RecebimentoPedido &
  Readonly<{
    id: string;
    revisao: number;
    dataCardapio: string;
    etapa: EtapaPedido;
    estado: 'rascunho' | 'aguardando_revisao' | 'aprovado' | 'cancelado';
    itens: readonly ItemPedidoAssistido[];
    modalidade: ModalidadePedido | null;
    endereco: string;
    formaPagamento?: FormaPagamentoPedido | null;
    liberadoManualmente?: true;
    somenteQuentinhas?: true;
    pagamentoNaRetirada?: true;
    quantidadePendente?: number;
    enderecoPendente?: string;
    troco?: string;
    enderecoCadastrado?: Readonly<{ validaAteEmMs: number; sessaoCanalId: string }>;
    observacoes: string;
    atualizadoEmMs: number;
    setor?: 'a_definir' | 'restaurante' | 'hortifruti';
    listaHortifruti?: string;
    listaHortifrutiOrganizada?: string;
    solicitacaoInicial?: string;
  }>;
export type AvancoPedido = Readonly<{
  pedido: PedidoAssistido;
  texto: string;
  exigeHumano: boolean;
}>;

export function criarPedidoAssistido(
  id: string,
  data: string,
  agora: number,
  somenteQuentinhas = false,
): PedidoAssistido {
  return {
    id,
    revisao: 0,
    dataCardapio: data,
    etapa: 'prato',
    estado: 'rascunho',
    itens: [],
    modalidade: null,
    endereco: '',
    formaPagamento: null,
    observacoes: '',
    atualizadoEmMs: agora,
    ...(somenteQuentinhas ? { somenteQuentinhas: true as const } : {}),
  };
}
export function normalizarPedido(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
export function textoPedido(valor: unknown, limite: number): string {
  if (
    typeof valor !== 'string' ||
    valor.length > limite ||
    Array.from(valor).some((c) => c.charCodeAt(0) < 32)
  )
    throw new Error('Texto do pedido inválido.');
  return valor.trim();
}
export function validarPedidoAssistido(valor: unknown): PedidoAssistido {
  const p = registroPedido(valor);
  const id = textoPedido(p['id'], 256);
  const dataCardapio = textoPedido(p['dataCardapio'], 10);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(dataCardapio)) throw new Error('Pedido inválido.');
  const etapa = p['etapa'] as EtapaPedido;
  const estado = p['estado'] as PedidoAssistido['estado'];
  if (!ETAPAS.includes(etapa) || !ESTADOS.includes(estado)) throw new Error('Pedido inválido.');
  const modalidade = p['modalidade'] as ModalidadePedido | null;
  if (modalidade !== null && !['entrega', 'retirada', 'local'].includes(modalidade))
    throw new Error('Modalidade inválida.');
  if (!Array.isArray(p['itens']) || p['itens'].length > 8) throw new Error('Itens inválidos.');
  const pedido = {
    id,
    dataCardapio,
    etapa,
    estado,
    modalidade,
    revisao: inteiroPedido(p['revisao']),
    atualizadoEmMs: inteiroPedido(p['atualizadoEmMs']),
    itens: p['itens'].map(validarItemPedido),
    endereco: textoPedido(p['endereco'], 240),
    observacoes: textoPedido(p['observacoes'], 400),
    ...validarComplementosPedido(p),
  };
  validarCoerenciaSetor(pedido);
  validarPoliticaDelivery(pedido);
  validarLiberacaoPedido(pedido);
  return pedido;
}
function validarPoliticaDelivery(pedido: PedidoAssistido): void {
  if (
    pedido.somenteQuentinhas &&
    (pedido.modalidade === 'local' ||
      pedido.itens.some((i) => i.formato !== null && i.formato !== 'QT'))
  )
    throw new Error('Este roteiro aceita somente quentinhas para entrega ou retirada.');
}
function validarLiberacaoPedido(pedido: PedidoAssistido): void {
  if (pedido.liberadoManualmente && (pedido.estado !== 'aprovado' || !pedidoTemConteudo(pedido)))
    throw new Error('Liberação manual inválida.');
  if (
    !['rascunho', 'cancelado'].includes(pedido.estado) &&
    !pedidoEstaCompleto(pedido) &&
    !pedido.liberadoManualmente
  )
    throw new Error('Pedido incompleto não pode ser confirmado.');
}
export function pedidoTemConteudo(pedido: PedidoAssistido): boolean {
  if (pedido.setor === 'a_definir') return false;
  return pedido.setor === 'hortifruti'
    ? listaHortifrutiRecebida(pedido.listaHortifruti ?? '')
    : pedido.itens.length > 0;
}
export function proximaEtapaRestaurante(pedido: PedidoAssistido): EtapaPedido {
  const item = pedido.itens.at(-1);
  if (!item) return 'prato';
  if (item.quantidade === null) return 'quantidade';
  if (!item.formato && !pedido.somenteQuentinhas) return 'formato';
  if (item.prato.incluiGuarnicao && !item.guarnicao) return 'guarnicao';
  if (!item.salada) return 'salada';
  if (!pedido.modalidade) return 'modalidade';
  if (pedido.modalidade === 'entrega' && (!pedido.endereco || pedido.enderecoPendente))
    return 'endereco';
  return proximaEtapaPagamento(pedido);
}
export function proximaEtapaPagamento(pedido: PedidoAssistido): EtapaPedido {
  if (pagamentoPodeSerNaRetirada(pedido)) return 'confirmacao';
  if (!pedido.formaPagamento) return 'pagamento';
  return pedido.somenteQuentinhas && pedido.formaPagamento === 'dinheiro' && !pedido.troco
    ? 'troco'
    : 'confirmacao';
}
function validarCoerenciaSetor(p: PedidoAssistido): void {
  if (p.setor === 'a_definir') {
    if (p.etapa !== 'setor' || p.itens.length || p.listaHortifruti !== undefined)
      throw new Error('Pedido sem setor incoerente.');
    return;
  }
  if (p.setor === 'hortifruti') {
    if (
      [
        'setor',
        'prato',
        'quantidade',
        'formato',
        'guarnicao',
        'salada',
        'observacao_item',
        'mais_itens',
      ].includes(p.etapa) ||
      p.itens.length
    )
      throw new Error('Pedido de hortifruti incoerente.');
    return;
  }
  if (['setor', 'lista_hortifruti'].includes(p.etapa) || p.listaHortifruti !== undefined)
    throw new Error('Pedido de restaurante incoerente.');
}
function validarComplementosPedido(p: Record<string, unknown>) {
  return {
    ...validarRecebimentoPedido(p),
    ...validarDetalhesDelivery(p),
    ...validarLiberacaoManual(p['liberadoManualmente']),
    ...validarListaOrganizada(p),
    ...(p['solicitacaoInicial'] === undefined
      ? {}
      : { solicitacaoInicial: textoListaHortifruti(p['solicitacaoInicial']) }),
    ...(Object.hasOwn(p, 'formaPagamento')
      ? { formaPagamento: validarFormaPagamentoPedido(p['formaPagamento']) }
      : {}),
    ...(p['enderecoCadastrado'] === undefined
      ? {}
      : { enderecoCadastrado: validarOrigemEndereco(p['enderecoCadastrado']) }),
    ...validarSetorPedido(p),
  };
}
function validarDetalhesDelivery(p: Record<string, unknown>) {
  if (p['somenteQuentinhas'] !== undefined && p['somenteQuentinhas'] !== true)
    throw new Error('Política do pedido inválida.');
  return {
    ...(p['somenteQuentinhas'] === true ? { somenteQuentinhas: true as const } : {}),
    ...validarPreferenciasIniciaisPedido(p),
    ...(p['troco'] === undefined ? {} : { troco: textoPedido(p['troco'], 80) }),
  };
}
function validarLiberacaoManual(valor: unknown): Readonly<{ liberadoManualmente?: true }> {
  if (valor === undefined) return {};
  if (valor !== true) throw new Error('Liberação manual inválida.');
  return { liberadoManualmente: true };
}
function validarListaOrganizada(p: Record<string, unknown>) {
  if (p['listaHortifrutiOrganizada'] === undefined) return {};
  const organizada = textoListaHortifruti(p['listaHortifrutiOrganizada']);
  if (
    p['setor'] !== 'hortifruti' ||
    !organizacaoListaValida(textoListaHortifruti(p['listaHortifruti']), organizada)
  )
    throw new Error('Organização não corresponde ao pedido original.');
  return { listaHortifrutiOrganizada: organizada };
}
export function possuiSolicitacaoLivrePedido(texto: string): boolean {
  if (
    !listaHortifrutiRecebida(texto) ||
    /\b(saldos?|dividas?|extratos?|cpf|rg|financeiro|financas|menu|inicio|cardapio|atendente|humano|ajuda|duvidas?|cancelar|corrigir|resumo)\b/.test(
      normalizarPedido(texto),
    )
  )
    return false;
  return (
    /(?:^|[\n;])\s*[.•-]?\s*\d{1,3}\s*(?:\p{L}{3,}|(?:qt|ex|rf)\b)/iu.test(texto) ||
    /\b(quentinhas?|executivos?|refei[cç][aã]o para dois)\b/i.test(texto) ||
    /^(?:eu\s+)?(?:quero|gostaria(?:\s+de)?|preciso(?:\s+de)?)\s+(?:\d{1,3}\s*)?\p{L}{2}/iu.test(
      texto.trim(),
    )
  );
}
function validarSetorPedido(
  p: Record<string, unknown>,
): Pick<PedidoAssistido, 'setor' | 'listaHortifruti'> {
  const setor = p['setor'];
  if (
    setor !== undefined &&
    setor !== 'a_definir' &&
    setor !== 'restaurante' &&
    setor !== 'hortifruti'
  )
    throw new Error('Setor inválido.');
  return {
    ...(setor === undefined ? {} : { setor }),
    ...(p['listaHortifruti'] === undefined
      ? {}
      : { listaHortifruti: textoListaHortifruti(p['listaHortifruti']) }),
  };
}
function validarOrigemEndereco(valor: unknown) {
  const r = registroPedido(valor);
  const sessaoCanalId = textoPedido(r['sessaoCanalId'], 160);
  if (Object.keys(r).length !== 2 || !sessaoCanalId)
    throw new Error('Origem de endereço inválida.');
  return { validaAteEmMs: inteiroPedido(r['validaAteEmMs']), sessaoCanalId };
}
function validarItemPedido(valor: unknown): ItemPedidoAssistido {
  const i = registroPedido(valor);
  const prato = validarPratosCardapio([i['prato']])[0];
  if (!prato?.publicado) throw new Error('Prato inválido.');
  const quantidade = i['quantidade'];
  if (
    quantidade !== null &&
    (!Number.isInteger(quantidade) || Number(quantidade) < 1 || Number(quantidade) > 50)
  )
    throw new Error('Quantidade inválida.');
  const guarnicao = textoOpcional(i['guarnicao']);
  const salada = textoOpcional(i['salada']);
  if (
    (guarnicao !== null && !prato.opcoesGuarnicao.includes(guarnicao)) ||
    (!prato.incluiGuarnicao && guarnicao !== null) ||
    escolhaInvalida(salada, prato.opcoesSalada)
  )
    throw new Error('Escolha inválida.');
  return {
    prato,
    quantidade: quantidade as number | null,
    formato: textoOpcional(i['formato']),
    guarnicao,
    salada,
    observacoes: textoPedido(i['observacoes'], 240),
  };
}
function escolhaInvalida(escolha: string | null, opcoes: readonly string[]): boolean {
  return escolha !== null && !opcoes.includes(escolha);
}
function textoOpcional(valor: unknown): string | null {
  return valor === null ? null : textoPedido(valor, 80) || null;
}
function inteiroPedido(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < 0)
    throw new Error('Número do pedido inválido.');
  return valor;
}
function registroPedido(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Pedido inválido.');
  return valor as Record<string, unknown>;
}
export function pedidoEstaCompleto(pedido: PedidoAssistido): boolean {
  return (
    pedidoTemItensCompletos(pedido) &&
    pedido.modalidade !== null &&
    (pagamentoPodeSerNaRetirada(pedido) ||
      (pedido.formaPagamento !== null &&
        (!pedido.somenteQuentinhas || pedido.formaPagamento !== 'dinheiro' || !!pedido.troco))) &&
    (pedido.modalidade !== 'entrega' || (!!pedido.endereco && !pedido.enderecoPendente))
  );
}
export function pagamentoPodeSerNaRetirada(pedido: PedidoAssistido): boolean {
  return pedido.pagamentoNaRetirada === true && pedido.modalidade === 'retirada';
}
function pedidoTemItensCompletos(pedido: PedidoAssistido): boolean {
  if (pedido.setor === 'a_definir') return false;
  if (pedido.setor === 'hortifruti')
    return pedido.itens.length === 0 && listaHortifrutiRecebida(pedido.listaHortifruti ?? '');
  return (
    pedido.itens.length > 0 &&
    pedido.itens.every(
      (i) =>
        i.quantidade !== null &&
        !!i.formato &&
        !!i.salada &&
        (!i.prato.incluiGuarnicao || !!i.guarnicao),
    )
  );
}
const ETAPAS: readonly EtapaPedido[] = [
  'setor',
  'lista_hortifruti',
  'prato',
  'quantidade',
  'formato',
  'guarnicao',
  'salada',
  'observacao_item',
  'mais_itens',
  'modalidade',
  'endereco',
  'pagamento',
  'troco',
  'observacao_pedido',
  'confirmacao',
];
const ESTADOS: readonly PedidoAssistido['estado'][] = [
  'rascunho',
  'aguardando_revisao',
  'aprovado',
  'cancelado',
];
function validarFormaPagamentoPedido(valor: unknown): FormaPagamentoPedido | null {
  if (valor === null) return null;
  if (
    valor !== 'pix' &&
    valor !== 'debito' &&
    valor !== 'credito' &&
    valor !== 'dinheiro' &&
    valor !== 'maquininha'
  )
    throw new Error('Forma de pagamento inválida.');
  return valor;
}
