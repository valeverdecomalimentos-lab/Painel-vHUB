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
  conferirPedido(contexto);
  const produtos = mapearProdutos(contexto);
  const subtotalCentavos = produtos.reduce(
    (soma, produto) => soma + produto.precoUnitarioCentavos * produto.quantidade,
    0,
  );
  const totalCentavos = subtotalCentavos + contexto.entrada.taxaEntregaCentavos;
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0)
    throw new FalhaPreparacaoPublicacaoConsumer('Valor total inválido para publicação.');
  const endereco = separarEndereco(contexto.pedido.pedido.endereco);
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

function conferirPedido({ pedido: registro, entrada, catalogo, agoraMs }: Contexto): void {
  const pedido = registro.pedido;
  if (pedido.id !== entrada.id || pedido.revisao !== entrada.revisao)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'O pedido mudou. Atualize a tela antes de publicar.',
    );
  if (catalogo.sha256 !== entrada.catalogoSha256)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'O cardápio Consumer mudou. Confira preços e códigos novamente.',
    );
  if (!pedidoElegivel(registro))
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Somente pedido completo de restaurante para entrega pode ser publicado.',
    );
  conferirPagamento(pedido.formaPagamento, entrada.metodoPagamento);
  const entregaEmMs = Date.parse(entrada.previsaoEntregaEm);
  if (entregaEmMs <= agoraMs || entregaEmMs > agoraMs + 24 * 60 * 60_000)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Informe uma previsão de entrega futura, dentro das próximas 24 horas.',
    );
}

function pedidoElegivel(registro: PedidoAtendimentoOperacional): boolean {
  const pedido = registro.pedido;
  const estadoValido =
    (pedido.estado === 'aguardando_revisao' && pedido.recebidoNaPrevia === true) ||
    pedido.estado === 'aprovado';
  const revisaoHumana =
    pedido.requerAtendente === true ||
    pedido.liberadoManualmente === true ||
    registro.concluidoEmMs !== undefined ||
    (pedido.solicitacoesCliente?.length ?? 0) > 0;
  return (
    pedido.setor === 'restaurante' &&
    pedido.modalidade === 'entrega' &&
    pedidoEstaCompleto(pedido) &&
    !revisaoHumana &&
    estadoValido
  );
}

function conferirPagamento(
  forma: PedidoAtendimentoOperacional['pedido']['formaPagamento'],
  metodo: EntradaPublicacaoAtendimentoConsumer['metodoPagamento'],
): void {
  const esperado = { pix: 'PIX', debito: 'DEBIT', credito: 'CREDIT', dinheiro: 'CASH' } as const;
  if (!forma || (forma === 'maquininha' && metodo === 'CASH'))
    throw new FalhaPreparacaoPublicacaoConsumer('Confirme a forma de pagamento com o cliente.');
  if (forma !== 'maquininha' && esperado[forma] !== metodo)
    throw new FalhaPreparacaoPublicacaoConsumer(
      'A forma de pagamento difere da escolhida pelo cliente.',
    );
}

function mapearProdutos(contexto: Contexto): ResumoPublicacaoAtendimentoConsumer['produtos'] {
  return contexto.pedido.pedido.itens.map((item) => {
    const nome = `${item.formato ?? ''} ${item.prato.nome}`;
    const encontrados = contexto.catalogo.produtos.filter(
      (produto) =>
        normalizar(produto.nome) === normalizar(nome) &&
        normalizar(produto.categoria) === 'restaurante',
    );
    const produto = encontrados[0];
    if (encontrados.length !== 1 || !produto || produto.precoCentavos <= 0)
      throw new FalhaPreparacaoPublicacaoConsumer(
        `Confira o código e o preço do item ${nome.trim()} no cardápio Consumer.`,
      );
    if (item.quantidade === null)
      throw new FalhaPreparacaoPublicacaoConsumer('Quantidade do pedido incompleta.');
    return {
      codigo: produto.codigo,
      nome: produto.nome,
      quantidade: item.quantidade,
      precoUnitarioCentavos: produto.precoCentavos,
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
}>;

function separarEndereco(texto: string): Endereco {
  const partes = texto.split(',').map((parte) => parte.trim());
  const [streetName, streetNumber, neighborhood, city, state, cep] = partes;
  if (
    partes.length !== 6 ||
    !streetName ||
    !streetNumber ||
    !neighborhood ||
    !city ||
    !state ||
    !cep ||
    !/^[A-Z]{2}$/u.test(state) ||
    !/^\d{5}-?\d{3}$/u.test(cep)
  )
    throw new FalhaPreparacaoPublicacaoConsumer(
      'Confira o endereço: rua, número, bairro, cidade, UF e CEP.',
    );
  return { streetName, streetNumber, neighborhood, city, state, postalCode: cep.replace('-', '') };
}

function montarLiberacao(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
  endereco: Endereco,
  telefone: string,
): LiberacaoPedidoConsumer {
  const { pedido, entrada } = contexto;
  const instante = new Date(pedido.pedido.atualizadoEmMs).toISOString();
  const total = resumo.totalCentavos / 100;
  return {
    lojaId: contexto.lojaId,
    pedidoLocalId: pedido.pedido.id,
    revisao: pedido.pedido.revisao,
    publicacaoId: pedido.pedido.id,
    operadorId: 'operador-local',
    pedido: {
      displayId: pedido.pedido.id.slice(0, 8).toUpperCase(),
      orderType: 'DELIVERY',
      salesChannel: 'PARTNER',
      orderTiming: 'IMMEDIATE',
      createdAt: instante,
      preparationStartDateTime: instante,
      merchant: { id: contexto.lojaId, name: contexto.perfil.nomeLoja },
      items: montarItens(contexto, resumo),
      total: {
        subTotal: resumo.subtotalCentavos / 100,
        deliveryFee: entrada.taxaEntregaCentavos / 100,
        orderAmount: total,
      },
      payments: {
        pending: total,
        prepaid: 0,
        methods: [
          {
            method: entrada.metodoPagamento,
            type: 'OFFLINE',
            currency: 'BRL',
            value: total,
            prepaid: false,
          },
        ],
      },
      customer: montarCliente(contexto, resumo, telefone),
      delivery: montarEntrega(contexto, resumo, endereco),
      indoor: null,
      takeout: null,
      extraInfo: pedido.pedido.observacoes || null,
    },
  };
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
    deliveryAddress: { country: 'BR', ...endereco, formattedAddress: resumo.endereco },
    observations: contexto.pedido.pedido.observacoes || null,
  };
}

function montarItens(
  contexto: Contexto,
  resumo: ResumoPublicacaoAtendimentoConsumer,
): LiberacaoPedidoConsumer['pedido']['items'] {
  return resumo.produtos.map((produto, indice) => {
    const item = contexto.pedido.pedido.itens[indice];
    if (!item) throw new FalhaPreparacaoPublicacaoConsumer('Item do pedido não encontrado.');
    const observacoes = [
      item.guarnicao ? `Guarnição: ${item.guarnicao}` : '',
      item.salada ? `Salada: ${item.salada}` : '',
      item.observacoes,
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
      observations: observacoes || null,
      options: null,
      index: indice,
      unit: 'UN',
    };
  });
}
