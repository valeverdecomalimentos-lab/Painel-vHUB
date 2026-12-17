import {
  pagamentoPodeSerNaRetirada,
  itemEmMontagemPedido,
  type PedidoAssistido,
} from './pedido-assistido';
import { numerarOpcoesAtendimento } from './formatacao-atendimento';
import { listaHortifrutiCompleta } from './lista-hortifruti';

export function resumirPedidoAssistido(pedido: PedidoAssistido, destacar = false): string {
  const resumo = [
    'RESUMO DO PEDIDO',
    ...(pedido.liberadoManualmente
      ? ['LIBERADO MANUALMENTE PELA LOJA · sem confirmação final do cliente.']
      : []),
    ...(pedido.solicitacaoInicial
      ? [`Solicitação inicial do cliente (para conferência):\n${pedido.solicitacaoInicial}`]
      : []),
    ...(pedido.setor === 'hortifruti'
      ? [
          descricaoListaHortifruti(pedido),
          ...(!listaHortifrutiCompleta(pedido.listaHortifruti ?? '')
            ? ['Nossa equipe vai conferir os produtos e as quantidades com você.']
            : []),
        ]
      : []),
    ...pedido.itens.map((i, n) =>
      [
        `${String(n + 1)}. ${i.prato.nome} — ${String(i.quantidade ?? '?')} un. — ${i.formato ?? 'formato a informar'}`,
        `Acompanha: ${i.prato.acompanhamentos.join(', ') || 'não informado'}`,
        i.prato.incluiGuarnicao
          ? `Guarnição: ${i.guarnicao ?? 'a escolher'}`
          : 'Sem guarnição extra incluída',
        `Salada: ${i.salada ?? 'a escolher'}`,
        i.observacoes ? `ATENÇÃO / OBSERVAÇÕES: ${i.observacoes}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    ),
    `Modalidade: ${pedido.modalidade ?? 'a informar'}`,
    enderecoDoResumo(pedido),
    `Forma de pagamento: ${rotuloPagamentoDoPedido(pedido)} · pagamento a conferir`,
    ...resumoTroco(pedido),
    pedido.observacoes ? `OBSERVAÇÕES GERAIS: ${pedido.observacoes}` : '',
    ...resumoSolicitacoes(pedido),
    pedido.setor === 'hortifruti'
      ? 'Nossa equipe vai confirmar os produtos, o valor e a entrega ou retirada.'
      : 'Nossa equipe vai conferir os itens e confirmar o valor e o preparo do seu pedido.',
  ]
    .filter(Boolean)
    .join('\n\n');
  return destacar
    ? resumo.replace(
        /^(RESUMO DO PEDIDO|\d+\..*|ATENÇÃO \/ OBSERVAÇÕES:.*|OBSERVAÇÕES GERAIS:.*)$/gm,
        '*$1*',
      )
    : resumo;
}
function enderecoDoResumo(pedido: PedidoAssistido): string {
  const endereco = enderecoParaConferencia(pedido);
  return (pedido.modalidade === 'entrega' || pedido.enderecoPendente) && endereco
    ? `Endereço: ${endereco}`
    : '';
}
export function enderecoParaConferencia(pedido: PedidoAssistido): string {
  return pedido.enderecoPendente
    ? `${pedido.enderecoPendente} · parcial, faltam número/bairro`
    : pedido.endereco;
}
function resumoSolicitacoes(pedido: PedidoAssistido): string[] {
  return (pedido.solicitacoesCliente ?? []).map(
    (s) => `ATENÇÃO / ${s.aposImpressao ? 'APÓS IMPRESSÃO' : 'SOLICITAÇÃO DO CLIENTE'}: ${s.texto}`,
  );
}
function descricaoListaHortifruti(pedido: PedidoAssistido): string {
  return `Hortifruti — pedido para conferência:\n${pedido.listaHortifrutiOrganizada ?? pedido.listaHortifruti ?? 'a informar'}`;
}

export function perguntarEtapaPedido(pedido: PedidoAssistido): string {
  if (pedido.esclarecimentoPendente)
    return 'Antes de finalizar, preciso esclarecer as quentinhas. Diga a quantidade, o prato, a guarnição e a salada de cada combinação. O que já estava anotado continua salvo.';
  const item = itemEmMontagemPedido(pedido);
  const perguntas: Record<PedidoAssistido['etapa'], string> = {
    setor: `*Seu pedido é de qual setor?*\n\n${numerarOpcoesAtendimento(['Restaurante', 'Hortifruti e produtos'])}\n\nEnvie o número ou escreva *RESTAURANTE* ou *HORTIFRUTI*.\n\n*ATENDENTE* chama a loja.`,
    lista_hortifruti:
      '*Produtos do hortifruti*\n\nEscreva seu pedido do seu jeito, em uma mensagem ou em várias linhas.\nExemplo: 2 kg de banana e 1 abacaxi.\n\nA loja conferirá produtos, quantidades, estoque e preço.\n\n*LISTA:* com o pedido completo corrige os produtos. *ATENDENTE* chama a loja.',
    prato:
      'Envie o número ou escreva o nome do prato.\n\n*MENU* cancela o pedido que estávamos montando e volta ao início.\n*ATENDENTE* chama nossa equipe.',
    quantidade: perguntarQuantidade(pedido),
    formato: perguntarFormato(pedido),
    guarnicao: `*Escolha a guarnição*\n\n${numerarOpcoesAtendimento(item?.prato.opcoesGuarnicao ?? [])}\n\nEnvie o número ou o nome.\nA salada será escolhida em seguida.`,
    salada: `*Escolha a salada*\n\n${numerarOpcoesAtendimento(item?.prato.opcoesSalada ?? [])}\n\nEnvie o número ou o nome.`,
    observacao_item: `*Alguma observação para este prato?*\n\nPode escrever "sem feijão" ou "feijão separado".\n\n${numerarOpcoesAtendimento(['Continuar · FINALIZAR', 'Adicionar prato · MAIS'])}\n\n*SEM OBSERVAÇÕES* também continua.`,
    mais_itens: `*Quer adicionar outro prato?*\n\n${numerarOpcoesAtendimento(['Continuar · FINALIZAR', 'Adicionar prato · MAIS'])}\n\nEnvie o número ou escreva *FINALIZAR* ou *MAIS*.`,
    modalidade: perguntarModalidade(pedido),
    endereco:
      '*Qual o endereço completo de entrega?*\n\nEnvie rua, número e bairro. Se houver complemento ou ponto de referência, pode incluir.',
    pagamento: perguntarPagamento(pedido),
    troco:
      '*Precisa de troco?*\n\nEnvie *SEM TROCO* ou informe para qual valor.\nExemplo: *troco para 50*. A loja confere o total e o troco.',
    observacao_pedido:
      '*Alguma observação ou produto extra?*\n\nPode escrever aqui.\n\n*1 - Sem observações*\nOu escreva *SEM OBSERVAÇÕES*.',
    confirmacao: `${resumirPedidoAssistido(pedido, true)}\n\n*Está tudo certo?*\n\n${numerarOpcoesAtendimento(['Confirmar pedido · CONFIRMAR', 'Pedir ajuste · CORRIGIR'])}\n\n*MENU* cancela este pedido ainda não enviado e volta ao início.\nApós sua confirmação, nossa equipe confere os detalhes e avisa sobre o preparo.`,
  };
  const podeAdicionar =
    pedido.setor !== 'hortifruti' &&
    ['modalidade', 'pagamento'].includes(pedido.etapa) &&
    pedido.itens.length < 8;
  return (
    (pedido.itemEmMontagem === undefined
      ? ''
      : `*Quentinha ${String(pedido.itemEmMontagem + 1)} de ${String(pedido.itens.length)} · ${item?.prato.nome ?? ''}*\n\n`) +
    perguntas[pedido.etapa] +
    (podeAdicionar
      ? '\n\nQuer outra quentinha, com outro prato, guarnição ou salada? Envie *MAIS* para adicionar à mesma comanda antes de finalizar.'
      : '')
  );
}
function rotuloFormaPagamentoPedido(forma: PedidoAssistido['formaPagamento']): string {
  if (!forma) return 'Não informada';
  return {
    pix: 'PIX',
    debito: 'Débito',
    credito: 'Crédito',
    dinheiro: 'Dinheiro',
    maquininha: 'Maquininha · cartão ou PIX',
  }[forma];
}
export function rotuloPagamentoDoPedido(pedido: PedidoAssistido): string {
  return pagamentoPodeSerNaRetirada(pedido) && !pedido.formaPagamento
    ? 'Na retirada · forma a combinar na loja'
    : rotuloFormaPagamentoPedido(pedido.formaPagamento);
}

function perguntarModalidade(pedido: PedidoAssistido): string {
  return pedido.setor === 'hortifruti' || pedido.somenteQuentinhas
    ? `*Como deseja receber o pedido?*\n\n${numerarOpcoesAtendimento(['Entrega', 'Retirada na loja'])}\n\nEnvie *1* ou *2*, ou escreva *ENTREGA* ou *RETIRADA*.`
    : `*Como deseja receber o pedido?*\n\n${numerarOpcoesAtendimento(['Entrega', 'Retirada', 'Local'])}\n\nPode informar junto como prefere pagar. Exemplo: *retirada, PIX*.\nEnvie o número ou escreva *ENTREGA*, *RETIRADA* ou *LOCAL*.\n\nObservações são opcionais: pode escrever *sem feijão* ou *feijão separado*. *MAIS* adiciona outro prato.`;
}

function perguntarPagamento(pedido: PedidoAssistido): string {
  return pedido.somenteQuentinhas
    ? `*Vai pagar em dinheiro?*\n\n${numerarOpcoesAtendimento(['Sim, dinheiro', 'Não, cartão ou PIX'])}\n\nA maquininha acompanha a entrega. Se for dinheiro, vamos conferir o troco.`
    : `*Como prefere pagar?*\n\n${numerarOpcoesAtendimento(['PIX', 'DÉBITO', 'CRÉDITO', 'DINHEIRO'])}\n\nEnvie o número ou o nome.${pedido.setor === 'hortifruti' ? '\n\nDepois, nossa equipe confere o pedido com você.\nPara corrigir antes, envie *LISTA:* com todos os produtos.' : ''}`;
}

function perguntarQuantidade(pedido: PedidoAssistido): string {
  const item = itemEmMontagemPedido(pedido);
  return pedido.somenteQuentinhas
    ? `*Prato: ${item?.prato.nome ?? 'a escolher'}*\n\n*Quantas quentinhas iguais deste prato?*\nEnvie só a quantidade. Exemplo: *1* ou *2*.\n\nPara guarnições ou saladas diferentes, monte uma por vez e envie *MAIS* ao terminar as escolhas.`
    : item?.formato
      ? `*Prato: ${item.prato.nome} · ${item.formato}*\n\n*Quantas unidades?*\nEnvie só a quantidade. Exemplo: *1* ou *2*.`
      : `*Prato: ${item?.prato.nome ?? 'a escolher'}*\n\n*Quantas e qual o formato?*\nExemplo: *1 QT* ou *1qt* (uma quentinha).\n\nTambém aceita *EX* e *RF*.`;
}
function perguntarFormato(pedido: PedidoAssistido): string {
  return pedido.somenteQuentinhas
    ? '*Quantas quentinhas?*\nEnvie só a quantidade.'
    : `*Qual o formato?*\n\n${numerarOpcoesAtendimento(['QT · quentinha', 'EX', 'RF'])}\n\nEnvie o número ou escreva *QT*, *EX* ou *RF*.`;
}
function resumoTroco(pedido: PedidoAssistido): string[] {
  return pedido.formaPagamento === 'dinheiro'
    ? [`Troco: ${pedido.troco?.trim() ? pedido.troco : 'a informar'}`]
    : [];
}
