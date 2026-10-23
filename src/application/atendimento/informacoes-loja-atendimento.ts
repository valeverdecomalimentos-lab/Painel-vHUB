import type {
  ReferenciaContinuidade,
  ContextoRespostaAtendimento,
} from '@contracts/continuidade-atendimento';
import { cardapioEstaVigente } from '@domains/atendimento/publicacao-cardapio';
import { normalizarPedido } from '@domains/atendimento/pedido-assistido';

export function informacoesLojaAtendimento(
  ref: ReferenciaContinuidade,
): NonNullable<ContextoRespostaAtendimento['informacoes']> {
  const loja = ref.lojaPublica ?? {
    nomeLoja: ref.configuracao.menu.nomeLoja,
    horario: '',
    endereco: '',
    telefone: '',
  };
  const pub = ref.configuracao.publicacaoCardapio;
  const vigente = cardapioEstaVigente(pub, ref.preparadaEmMs);
  const informacoes = [
    {
      id: 'nome_loja',
      texto: `Você está falando com ${loja.nomeLoja}.`,
    },
    { id: 'horario', texto: loja.horario ? `Nosso horário cadastrado é: ${loja.horario}.` : '' },
    { id: 'endereco_loja', texto: loja.endereco ? `A loja fica em ${loja.endereco}.` : '' },
    { id: 'contato_loja', texto: loja.telefone ? `O telefone da loja é ${loja.telefone}.` : '' },
    ...informacoesRoteiro(ref),
    { id: 'cardapio_dia', texto: vigente ? (ref.configuracao.cardapioTexto ?? '') : '' },
    { id: 'continuacao', texto: vigente ? (pub?.mensagemAposConfirmacao ?? '') : '' },
  ];
  return informacoes.filter((i) => !!i.texto.trim());
}
function informacoesRoteiro(ref: ReferenciaContinuidade) {
  const setor = ref.pedido ? (ref.pedido.setor ?? 'restaurante') : undefined;
  return [
    {
      id: 'recebimento',
      texto:
        'Você pode escolher entrega ou retirada na loja. Entrega e detalhes do atendimento são conferidos pela equipe.',
    },
    {
      id: 'pagamento',
      texto:
        setor === 'restaurante' && ref.pedido?.somenteQuentinhas
          ? 'Pode informar dinheiro ou cartão/PIX. A maquininha acompanha a entrega. Se for dinheiro, informe se precisa de troco.'
          : 'Você pode informar PIX, débito, crédito ou dinheiro. Nossa equipe confere os detalhes do pagamento.',
    },
    {
      id: 'como_pedir',
      texto:
        setor === 'hortifruti'
          ? 'Escreva a lista de produtos e quantidades do seu jeito. Depois informe entrega ou retirada e pagamento. A loja confere estoque e preço. LISTA: com o pedido completo corrige os produtos.'
          : setor === 'restaurante'
            ? 'Pode escrever prato, quantidade, guarnição e salada juntos ou responder por etapas. Para outra combinação, envie MAIS antes de finalizar. Depois informe entrega ou retirada. Nos novos pedidos de quentinha, pagamento só é perguntado para entrega; na retirada é combinado na loja.'
            : 'Envie MENU para escolher o cardápio do dia ou delivery e produtos. Nossa equipe ajuda com dúvidas e detalhes do pedido.',
    },
  ];
}

export function informacoesSobrePergunta(
  contexto: ContextoRespostaAtendimento,
  pergunta: string,
  propostas: readonly string[] = [],
): string {
  const texto = normalizarPedido(pergunta);
  const assuntos = [
    { id: 'horario', padrao: /\b(horario|hora|abre|abrem|fecha|fecham|funciona|funcionamento)\b/u },
    { id: 'endereco_loja', padrao: /\b(onde|endereco da loja|localizacao)\b/u },
    { id: 'contato_loja', padrao: /\b(telefone da loja|numero da loja|contato da loja)\b/u },
    {
      id: 'pagamento',
      padrao: /\b(formas de pagamento|como (?:paga|pagar)|pix|cartao|dinheiro|debito|credito)\b/u,
    },
    { id: 'recebimento', padrao: /\b(entregam|faz entrega|delivery|retirada|retirar|buscar)\b/u },
    { id: 'como_pedir', padrao: /\b(como (?:peco|pedir|faco)|varias quentinhas)\b/u },
  ]
    .filter((a) => a.padrao.test(texto))
    .map((a) => a.id);
  const ids = [...new Set([...assuntos, ...propostas])].slice(0, 4);
  return ids
    .map((id) => contexto.informacoes?.find((i) => i.id === id)?.texto)
    .filter(Boolean)
    .join('\n\n');
}
