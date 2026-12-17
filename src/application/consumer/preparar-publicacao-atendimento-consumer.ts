import type { CatalogoExportadoConsumer } from '@contracts/catalogo-exportado-consumer';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import type { PerfilLoja } from '@contracts/perfil-loja';
import type { LiberacaoPedidoConsumer } from '@contracts/publicacao-pedido-consumer';
import type {
  EntradaPublicacaoAtendimentoConsumer,
  ResumoPublicacaoAtendimentoConsumer,
} from '@contracts/publicacao-atendimento-consumer';
import { pedidoEstaCompleto } from '@domains/atendimento/pedido-assistido';

type Contexto = Readonly<{
  lojaId: string;
  pedido: PedidoAtendimentoOperacional;
  perfil: PerfilLoja;
  catalogo: CatalogoExportadoConsumer;
  entrada: EntradaPublicacaoAtendimentoConsumer;
  agoraMs: number;
  gerarId: (chave: string) => string;
}>;

export class FalhaPreparacaoPublicacaoConsumer extends Error {}

export function prepararPublicacaoAtendimentoConsumer(contexto: Contexto): Readonly<{
  resumo: ResumoPublicacaoAtendimentoConsumer;
  liberacao: LiberacaoPedidoConsumer;
}> {
  const modalidade = conferirPedido(contexto);
  const produtos = mapearProdutos(contexto);
  const subtotalCentavos = produtos.reduce(
    (soma, produto) => soma + produto.precoUnitarioCentavos * produto.quantidade,
    0,
  );
  const totalCentavos = subtotalCentavos + contexto.entrada.taxaEntregaCentavos;
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0)
    throw new FalhaPreparacaoPublicacaoConsumer('Valor total inválido para publicação.');
  const endereco =
    contexto.pedido.pedido.modalidade === 'entrega'
      ? separarEndereco(contexto.pedido.pedido.endereco)
      : null;
  const nome = contexto.pedido.identidade?.nome;
  const telefone = contexto.pedido.identidade?.telefone;
  if (!nome || !telefone)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Confirme nome e telefone do cliente antes de publicar.',
    );
  const resumo: ResumoPublicacaoAtendimentoConsumer = {
    catalogoSha256: contexto.catalogo.sha256,
    pedidoId: contexto.pedido.pedido.id,
    revisao: contexto.pedido.pedido.revisao,
    modalidade,
    cliente: nome,
    endereco: contexto.pedido.pedido.endereco,
    produtos,
    subtotalCentavos,
    taxaEntregaCentavos: contexto.entrada.taxaEntregaCentavos,
    totalCentavos,
    metodoPagamento: contexto.entrada.metodoPagamento,
  };
  const liberacao = montarLiberacao(contexto, resumo, endereco, telefone);
  return { resumo, liberacao };
}

export function pedidoElegivelParaPublicacaoAutomaticaConsumer(
  registro: PedidoAtendimentoOperacional,
): boolean {
  const { pedido } = registro;
  const setorRestaurante =
    pedido.setor === 'restaurante' ||
    (pedido.setor === undefined && pedido.somenteQuentinhas === true);
  if (
    (!setorRestaurante && pedido.setor !== 'hortifruti') ||
    !pedidoEstaCompleto(pedido) ||
    precisaRevisaoHumana(registro)
  )
    return false;
  if (pedido.liberadoManualmente === true) return false;
  return (
    pedido.estado === 'aprovado' ||
    (pedido.estado === 'aguardando_revisao' && pedido.recebidoNaPrevia === true)
  );
}

function conferirPedido({
  pedido: registro,
  entrada,
  catalogo,
  agoraMs,
}: Contexto): 'entrega' | 'retirada' {
  const pedido = registro.pedido;
  if (pedido.id !== entrada.id || pedido.revisao !== entrada.revisao)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'O pedido mudou. Atualize a tela antes de publicar.',
    );
  if (catalogo.sha256 !== entrada.catalogoSha256)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'O cardápio Consumer mudou. Confira preços e códigos novamente.',
    );
  if (pedido.modalidade !== 'entrega' && pedido.modalidade !== 'retirada')
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Confirme entrega ou retirada antes de publicar no Consumer.',
    );
  if (!pedidoElegivel(registro))
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Publique somente pedido aberto de restaurante ou hortifruti para entrega ou retirada.',
    );
  if (pedido.modalidade === 'retirada' && entrada.taxaEntregaCentavos !== 0)
    throw new FalhaPreparacaoPublicacaoConsumer('Retirada não pode incluir taxa de entrega.');
  conferirPagamento(
    pedido.formaPagamento,
    entrada.metodoPagamento,
    pedido.modalidade,
    pedido.pagamentoNaRetirada === true,
  );
  const entregaEmMs = Date.parse(entrada.previsaoEntregaEm);
  if (
    pedido.modalidade === 'entrega' &&
    (entregaEmMs <= agoraMs || entregaEmMs > agoraMs + 24 * 60 * 60_000)
  )
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Informe uma previsão de entrega futura, dentro das próximas 24 horas.',
    );
  return pedido.modalidade;
}

function pedidoElegivel(registro: PedidoAtendimentoOperacional): boolean {
  const pedido = registro.pedido;
  const setorRestaurante =
    pedido.setor === 'restaurante' ||
    (pedido.setor === undefined && pedido.somenteQuentinhas === true);
  if (!setorRestaurante && pedido.setor !== 'hortifruti') return false;
  if (registro.concluidoEmMs !== undefined) return false;
  if (pedido.estado === 'aprovado') return true;
  if (!setorRestaurante || !pedidoEstaCompleto(pedido) || precisaRevisaoHumana(registro))
    return false;
  return pedido.estado === 'aguardando_revisao' && pedido.recebidoNaPrevia === true;
}

function precisaRevisaoHumana(registro: PedidoAtendimentoOperacional): boolean {
  const pedido = registro.pedido;
  return Boolean(
    (pedido.requerAtendente ?? false) ||
    (pedido.liberadoManualmente ?? false) ||
    registro.concluidoEmMs !== undefined ||
    pedido.solicitacoesCliente?.length,
  );
}

function conferirPagamento(
  forma: PedidoAtendimentoOperacional['pedido']['formaPagamento'],
  metodo: EntradaPublicacaoAtendimentoConsumer['metodoPagamento'],
  modalidade: PedidoAtendimentoOperacional['pedido']['modalidade'],
  pagamentoNaRetirada: boolean,
): void {
  const esperado = { pix: 'PIX', debito: 'DEBIT', credito: 'CREDIT', dinheiro: 'CASH' } as const;
  if (!forma) {
    if (modalidade === 'retirada' && pagamentoNaRetirada && metodo === 'OTHER') return;
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Confirme a forma de pagamento com o cliente antes de publicar.',
    );
  }
  if (forma === 'maquininha') {
    if (metodo === 'CREDIT_DEBIT' || metodo === 'DEBIT' || metodo === 'CREDIT') return;
    throw new FalhaPreparacaoPublicacaoConsumer(
      'A forma de pagamento difere da escolhida pelo cliente.',
    );
  }
  if (esperado[forma] !== metodo)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'A forma de pagamento difere da escolhida pelo cliente.',
    );
}

function buscarProdutoRestaurante(
  contexto: Contexto,
  nome: string,
): {
  produto: Contexto['catalogo']['produtos'][number] | undefined;
  padrao: boolean;
} {
  const vinculo = contexto.perfil.produtosPadraoConsumer?.find(
    (item) => normalizar(item.nomePedido) === normalizar(nome),
  );
  if (vinculo?.unidade === 'KG')
    throw new FalhaPreparacaoPublicacaoConsumer(
      `Produto por peso em ${nome.trim()} aguarda homologação no Consumer.`,
    );
  const encontrados = contexto.catalogo.produtos.filter((produto) =>
    vinculo ? produto.codigo === vinculo.codigo : normalizar(produto.nome) === normalizar(nome),
  );
  const produto = encontrados[0];
  if (
    encontrados.length > 1 ||
    (produto && produto.precoCentavos <= 0) ||
    (vinculo && (!produto || normalizar(produto.nome) !== normalizar(vinculo.nomeProduto)))
  )
    throw new FalhaPreparacaoPublicacaoConsumer(
      `Confira o código e o preço do item ${nome.trim()} no cardápio Consumer.`,
    );
  return { produto, padrao: Boolean(vinculo) };
}

function resolverProdutoRestaurante(
  contexto: Contexto,
  item: Contexto['pedido']['pedido']['itens'][number],
): ResumoPublicacaoAtendimentoConsumer['produtos'][number] {
  if (item.quantidade === null || !item.formato)
    throw new FalhaPreparacaoPublicacaoConsumer('Quantidade ou formato do pedido incompleto.');
  const nome = `${item.formato} ${item.prato.nome}`;
  const { produto: especifico, padrao } = buscarProdutoRestaurante(contexto, nome);
  const generico = especifico ? null : buscarProdutoGenericoRestaurante(contexto, item.formato);
  const produto = especifico ?? generico;
  if (!produto)
    throw new FalhaPreparacaoPublicacaoConsumer(
      `Configure um produto genérico para ${item.formato} ou cadastre ${nome.trim()} no Consumer.`,
    );
  return {
    codigo: produto.codigo,
    nome: produto.nome,
    quantidade: item.quantidade,
    precoUnitarioCentavos: produto.precoCentavos,
    unidade: 'UN',
    ...(padrao || generico ? { linhaPedido: `Prato do dia: ${item.prato.nome}` } : {}),
  };
}

function buscarProdutoGenericoRestaurante(
  contexto: Contexto,
  formato: string,
): Contexto['catalogo']['produtos'][number] | null {
  const padrao = contexto.perfil.produtosGenericosRestauranteConsumer?.find(
    (item) => normalizar(item.formato) === normalizar(formato),
  );
  if (!padrao) return null;
  const encontrados = contexto.catalogo.produtos.filter(
    (produto) => produto.codigo === padrao.codigo,
  );
  const produto = encontrados[0];
  if (
    encontrados.length !== 1 ||
    !produto ||
    normalizar(produto.nome) !== normalizar(padrao.nomeProduto) ||
    produto.precoCentavos <= 0
  )
    throw new FalhaPreparacaoPublicacaoConsumer(
      `Confira código, nome e preço do produto genérico ${formato} no catálogo Consumer.`,
    );
  return produto;
}

function mapearProdutos(contexto: Contexto): ResumoPublicacaoAtendimentoConsumer['produtos'] {
  if (contexto.pedido.pedido.setor === 'hortifruti') return mapearProdutosHortifruti(contexto);
  return contexto.pedido.pedido.itens.map((item) => resolverProdutoRestaurante(contexto, item));
}

function mapearProdutosHortifruti(
  contexto: Contexto,
): ResumoPublicacaoAtendimentoConsumer['produtos'] {
  const pedido = contexto.pedido.pedido;
  const linhas = (pedido.listaHortifruti ?? '')
    .split(/[\n;]/u)
    .map((linha) => linha.trim())
    .filter(Boolean);
  const mapeamentos = contexto.entrada.itensHortifruti;
  if (!linhas.length || linhas.length > 30 || mapeamentos?.length !== linhas.length)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Associe cada linha do hortifruti a um código, quantidade e unidade do Consumer.',
    );
  return linhas.map((linha, indice) => {
    const mapeamento = mapeamentos[indice];
    if (!mapeamento)
      throw new FalhaPreparacaoPublicacaoConsumer('Mapeamento de hortifruti incompleto.');
    const encontrados = contexto.catalogo.produtos.filter(
      (produto) => produto.codigo === mapeamento.codigo,
    );
    const produto = encontrados[0];
    if (encontrados.length !== 1 || !produto || produto.precoCentavos <= 0)
      throw new FalhaPreparacaoPublicacaoConsumer(
        `Confira o código e o preço de "${linha}" na exportação do Consumer.`,
      );
    return {
      codigo: produto.codigo,
      nome: produto.nome,
      quantidade: mapeamento.quantidade,
      precoUnitarioCentavos: produto.precoCentavos,
      unidade: mapeamento.unidade.trim(),
      linhaPedido: linha,
    };
  });
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('pt-BR');
}

type Endereco = Readonly<{
  streetName: string;
  streetNumber: string;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
  complement?: string;
  reference?: string;
}>;

function separarEndereco(texto: string): Endereco {
  const partes = texto.split(',').map((parte) => parte.trim());
  const campo = (indice: number) => partes[indice] ?? '';
  const posicaoCep = encontrarPosicaoCep(partes);
  const posicaoUf = encontrarPosicaoUf(partes, posicaoCep);
  const cep = posicaoCep > -1 ? campo(posicaoCep).replace(/\D/gu, '') : '';
  const referencia = posicaoCep > -1 ? partes.slice(posicaoCep + 1).join(', ') : '';
  return {
    streetName: campo(0) || texto.trim() || 'Não informado',
    streetNumber: inferirNumeroEndereco(campo(1)),
    neighborhood: inferirBairro(partes, campo, posicaoCep),
    city: inferirCidade(partes, campo, posicaoCep, posicaoUf),
    state: posicaoUf > -1 ? campo(posicaoUf).toUpperCase() : 'Não informado',
    postalCode: cep.length === 8 ? cep : '00000000',
    ...(posicaoCep === 6 ? { complement: partes[2] } : {}),
    ...(referencia ? { reference: referencia } : {}),
  };
}

function encontrarPosicaoCep(partes: readonly string[]): number {
  return partes.findIndex(
    (parte, indice) => indice >= 5 && /^(?:CEP\s*:?\s*)?\d{5}-?\d{3}$/iu.test(parte),
  );
}

function encontrarPosicaoUf(partes: readonly string[], posicaoCep: number): number {
  if (posicaoCep > -1) return posicaoCep - 1;
  return partes.findIndex((parte) => /^[A-Z]{2}$/iu.test(parte));
}

function inferirNumeroEndereco(valor: string): string {
  return /(?:\d|\bs\s*\/\s*n\b|sem número)/iu.test(valor) ? valor : 'S/N';
}

function inferirBairro(
  partes: readonly string[],
  campo: (indice: number) => string,
  posicaoCep: number,
): string {
  if (posicaoCep > -1) return campo(posicaoCep - 3);
  if (partes.length > 2 && campo(2) && !/^[A-Z]{2}$/iu.test(campo(2))) return campo(2);
  return 'Não informado';
}

function inferirCidade(
  partes: readonly string[],
  campo: (indice: number) => string,
  posicaoCep: number,
  posicaoUf: number,
): string {
  if (posicaoCep > -1) return campo(posicaoCep - 2);
  if (partes.length > 0 && posicaoUf > 2) return campo(posicaoUf - 1);
  return 'Não informado';
}

function montarLiberacao(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
  endereco: Endereco | null,
  telefone: string,
): LiberacaoPedidoConsumer {
  const { pedido } = contexto;
  const instante = new Date(pedido.pedido.atualizadoEmMs).toISOString();
  const base = {
    lojaId: contexto.lojaId,
    pedidoLocalId: pedido.pedido.id,
    revisao: pedido.pedido.revisao,
    publicacaoId: pedido.pedido.id,
    operadorId: 'operador-local',
  };
  const comum = montarCamposComuns(contexto, resumo, telefone, instante);
  if (pedido.pedido.modalidade === 'retirada') {
    return {
      ...base,
      pedido: {
        ...comum,
        orderType: 'TAKEOUT',
        takeout: {
          mode: 'DEFAULT',
          takeoutDateTime: instante,
          observations: pedido.pedido.observacoes || null,
        },
        indoor: null,
        delivery: null,
      },
    };
  }
  if (!endereco) throw new FalhaPreparacaoPublicacaoConsumer('Endereço de entrega ausente.');
  return {
    ...base,
    pedido: {
      ...comum,
      orderType: 'DELIVERY',
      delivery: montarEntrega(contexto, resumo, endereco),
      indoor: null,
      takeout: null,
    },
  };
}

function montarCamposComuns(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
  telefone: string,
  instante: string,
) {
  const total = resumo.totalCentavos / 100;
  return {
    displayId: numeroExibicao(contexto),
    salesChannel: 'PARTNER',
    orderTiming: 'IMMEDIATE',
    createdAt: instante,
    preparationStartDateTime: instante,
    merchant: { id: contexto.lojaId, name: contexto.perfil.nomeLoja },
    items: montarItens(contexto, resumo),
    total: {
      subTotal: resumo.subtotalCentavos / 100,
      deliveryFee: contexto.entrada.taxaEntregaCentavos / 100,
      orderAmount: total,
    },
    payments: {
      pending: total,
      prepaid: 0,
      methods: [
        {
          method: contexto.entrada.metodoPagamento,
          type: 'OFFLINE',
          currency: 'BRL',
          value: total,
          prepaid: false,
        },
      ],
    },
    customer: montarCliente(contexto, resumo, telefone),
    extraInfo: contexto.pedido.pedido.observacoes || null,
  };
}

function numeroExibicao(contexto: Contexto): string {
  const chave = contexto.gerarId(`${contexto.lojaId}:pedido:${contexto.pedido.pedido.id}`);
  return String(100_000_000 + (Number.parseInt(chave.slice(0, 8), 16) % 900_000_000));
}

function montarCliente(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
  telefone: string,
) {
  return {
    id: contexto.gerarId(`${contexto.lojaId}:cliente:${telefone}`),
    name: resumo.cliente,
    phone: {
      number: telefone,
      localizer: contexto.gerarId(`${contexto.pedido.pedido.id}:localizador`),
      localizerExpiration: new Date(
        Date.parse(contexto.entrada.previsaoEntregaEm) + 24 * 60 * 60_000,
      ).toISOString(),
    },
  };
}

function montarEntrega(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
  endereco: Endereco,
) {
  return {
    mode: 'DEFAULT',
    deliveredBy: 'MERCHANT',
    pickupCode: contexto.pedido.pedido.id.replace(/-/gu, '').slice(-8),
    deliveryDateTime: contexto.entrada.previsaoEntregaEm,
    deliveryAddress: {
      country: 'BR',
      ...endereco,
      formattedAddress: resumo.endereco,
      // O simulador Consumer envia o par zero quando o endereço não tem geolocalização.
      coordinates: { latitude: 0, longitude: 0 },
    },
    observations: contexto.pedido.pedido.observacoes || null,
  };
}

function montarItens(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
): LiberacaoPedidoConsumer['pedido']['items'] {
  return resumo.produtos.map((produto, indice) => {
    const item = contexto.pedido.pedido.itens[indice];
    if (!item && !produto.linhaPedido)
      throw new FalhaPreparacaoPublicacaoConsumer('Item do pedido não encontrado.');
    const observacoes = [
      produto.linhaPedido,
      item?.guarnicao ? `Guarnição: ${item.guarnicao}` : '',
      item?.salada ? `Salada: ${item.salada}` : '',
      item?.observacoes,
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      id: contexto.gerarId(`${contexto.pedido.pedido.id}:item:${String(indice)}`),
      name: produto.nome,
      externalCode: produto.codigo,
      quantity: produto.quantidade,
      unitPrice: produto.precoUnitarioCentavos / 100,
      totalPrice: (produto.precoUnitarioCentavos * produto.quantidade) / 100,
      observations: observacoes.length > 0 ? observacoes : null,
      options: null,
      index: indice,
      unit: produto.unidade,
    };
  });
}
