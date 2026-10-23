import type { PerfilLoja } from '@contracts/perfil-loja';
import {
  validarIdentidadeContato,
  type IdentidadeContatoAtendimento,
} from '@contracts/identidade-contato-atendimento';
import {
  pedidoTemConteudo,
  validarPedidoAssistido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import {
  rotuloPagamentoDoPedido,
  enderecoParaConferencia,
} from '@domains/atendimento/resumo-pedido';
import { criarDocumentoLoja, type GrupoDocumentoLoja } from './documento-loja';
export function criarDocumentoPedido(
  perfil: PerfilLoja,
  valor: PedidoAssistido,
  contato: IdentidadeContatoAtendimento,
  logo: string | null,
): string {
  const pedido = validarPedidoAssistido(valor);
  if (
    pedido.estado !== 'aprovado' &&
    !(pedido.estado === 'aguardando_revisao' && pedido.recebidoNaPrevia) &&
    !(pedido.estado === 'rascunho' && pedidoTemConteudo(pedido))
  )
    throw new Error('Pedido não aprovado ou indisponível para impressão.');
  const identidade = validarIdentidadeContato(contato);
  return criarDocumentoLoja(
    perfil,
    {
      titulo: pedido.estado === 'rascunho' ? 'Rascunho para cozinha' : 'Comanda de cozinha',
      subtitulo:
        pedido.estado === 'rascunho'
          ? 'RASCUNHO · CONFERIR ANTES DO PREPARO'
          : pedido.setor === 'hortifruti'
            ? 'PEDIDO · HORTIFRUTI'
            : 'COMANDA · COZINHA',
      texto: '',
      grupos: [
        grupoCliente(pedido, identidade),
        ...gruposItensPedido(pedido),
        grupoInformacoesPedido(pedido),
      ],
    },
    logo,
  );
}
function grupoInformacoesPedido(pedido: PedidoAssistido): GrupoDocumentoLoja {
  const modalidade =
    pedido.modalidade === 'local'
      ? 'Consumo no local'
      : pedido.modalidade === 'retirada'
        ? 'Retirada'
        : pedido.modalidade === 'entrega'
          ? 'Entrega'
          : 'Não informada';
  return {
    campos: [
      ...(pedido.solicitacoesCliente ?? []).map((s) => ({
        rotulo: s.aposImpressao
          ? 'ACRÉSCIMO / CORREÇÃO APÓS IMPRESSÃO · CONFERIR'
          : 'SOLICITAÇÃO DO CLIENTE · CONFERIR',
        texto: s.texto,
        atencao: true,
      })),
      ...(pedido.observacoes
        ? [{ rotulo: 'ATENÇÃO · PEDIDO', texto: pedido.observacoes, atencao: true }]
        : []),
      { rotulo: 'Modalidade', texto: modalidade },
      ...camposEnderecoPedido(pedido),
      {
        rotulo: 'Forma de pagamento',
        texto: `${rotuloPagamentoDoPedido(pedido)} · recebimento não confirmado`,
      },
      ...(pedido.formaPagamento === 'dinheiro'
        ? [
            {
              rotulo: 'TROCO · CONFERIR',
              texto: pedido.troco?.trim() ? pedido.troco : 'Não informado',
              atencao: true,
            },
          ]
        : []),
    ],
  };
}
function camposEnderecoPedido(pedido: PedidoAssistido) {
  if (pedido.modalidade !== 'entrega' && !pedido.enderecoPendente) return [];
  return [
    {
      rotulo:
        pedido.modalidade === 'entrega'
          ? 'Endereço de entrega'
          : 'Endereço informado · conferir modalidade',
      texto: enderecoParaConferencia(pedido) || 'Não informado',
    },
  ];
}
function gruposItensPedido(pedido: PedidoAssistido): GrupoDocumentoLoja[] {
  return [
    ...(pedido.solicitacaoInicial && pedido.setor !== 'hortifruti'
      ? [
          {
            campos: [
              {
                rotulo: 'Solicitação inicial · conferir',
                texto: pedido.solicitacaoInicial,
                atencao: true,
              },
            ],
          },
        ]
      : []),
    ...(pedido.setor === 'hortifruti'
      ? [
          {
            titulo: 'Produtos solicitados',
            campos: [
              {
                rotulo: 'Pedido recebido · conferir produtos e quantidades',
                texto: pedido.listaHortifrutiOrganizada ?? pedido.listaHortifruti ?? '',
              },
            ],
          },
        ]
      : pedido.itens.map(grupoItem)),
  ];
}
function grupoCliente(
  pedido: PedidoAssistido,
  identidade: IdentidadeContatoAtendimento,
): GrupoDocumentoLoja {
  return {
    campos: [
      ...(pedido.estado === 'rascunho'
        ? [
            {
              rotulo: 'RASCUNHO IMPRESSO PELA LOJA',
              texto:
                'Cliente ainda pode complementar ou corrigir escolhas. Confira campos não informados antes do preparo e da entrega.',
              atencao: true,
            },
          ]
        : pedido.liberadoManualmente
          ? [
              {
                rotulo: 'LIBERADO MANUALMENTE PELA LOJA',
                texto:
                  'Sem confirmação final do cliente. Confira os campos não informados antes do preparo e da entrega.',
                atencao: true,
              },
            ]
          : []),
      {
        rotulo: 'Cliente',
        texto: identidade.nome ?? identidade.telefone ?? 'Sem telefone verificado',
      },
      { rotulo: 'WhatsApp', texto: identidade.telefone ?? 'Não verificado — confira com a loja' },
      {
        rotulo: 'Atualizado · revisão',
        texto: `${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(pedido.atualizadoEmMs)} · ${String(pedido.revisao)}`,
      },
    ],
  };
}
function grupoItem(item: PedidoAssistido['itens'][number], indice: number): GrupoDocumentoLoja {
  return {
    titulo: `Prato ${String(indice + 1)} · ${item.quantidade === null ? 'Quantidade não informada' : `${String(item.quantidade)} un.`} · ${item.formato ?? 'Formato não informado'}`,
    campos: [
      { rotulo: 'Prato', texto: item.prato.nome },
      { rotulo: 'Acompanhamento', texto: item.prato.acompanhamentos.join(', ') || 'Não informado' },
      {
        rotulo: 'Guarnição',
        texto: item.prato.incluiGuarnicao ? (item.guarnicao ?? 'Não informada') : 'Não incluída',
      },
      { rotulo: 'Salada', texto: item.salada ?? 'Não informada' },
      ...(item.observacoes
        ? [{ rotulo: 'ATENÇÃO · ESTE PRATO', texto: item.observacoes, atencao: true }]
        : []),
    ],
  };
}
