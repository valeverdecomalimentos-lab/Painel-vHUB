import { numerarOpcoesAtendimento } from './formatacao-atendimento';

export type FinalidadeProativa =
  'divulgacao_promocional' | 'retencao_personalizada' | 'cobranca_assistida';

export type EscopoOptOut = FinalidadeProativa | 'promocoes_automaticas' | 'todas_proativas';

export type EstadoPreferencia = 'desconhecida' | 'autorizada' | 'recusada';

export type PreferenciasMensagem = Readonly<Record<FinalidadeProativa, EstadoPreferencia>>;

export type MenuPreferenciasMensagem = Readonly<{
  texto: string;
  opcoes: readonly Readonly<{ numero: 1 | 2 | 3 | 4 | 5; escopo?: EscopoOptOut; rotulo: string }>[];
}>;

const COMANDOS_POR_ESCOPO: Readonly<Record<EscopoOptOut, readonly string[]>> = {
  divulgacao_promocional: [
    'parar promocoes',
    'nao quero promocoes',
    'sem promocoes',
    'parar divulgacao',
  ],
  retencao_personalizada: [
    'parar lembretes',
    'sem lembretes',
    'parar recomendacoes',
    'nao quero lembretes',
  ],
  cobranca_assistida: ['parar cobrancas', 'nao quero cobrancas', 'sem cobrancas'],
  promocoes_automaticas: [
    'parar automaticas',
    'parar mensagens automaticas',
    'nao quero mensagens automaticas',
  ],
  todas_proativas: [
    'parar',
    'sair',
    'cancelar',
    'nao quero',
    'pare',
    'parar tudo',
    'nao quero mais mensagens',
  ],
};

const FINALIDADES_POR_ESCOPO: Readonly<Record<EscopoOptOut, readonly FinalidadeProativa[]>> = {
  divulgacao_promocional: ['divulgacao_promocional'],
  retencao_personalizada: ['retencao_personalizada'],
  cobranca_assistida: ['cobranca_assistida'],
  promocoes_automaticas: ['divulgacao_promocional', 'retencao_personalizada'],
  todas_proativas: ['divulgacao_promocional', 'retencao_personalizada', 'cobranca_assistida'],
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

export function criarPreferenciasDesconhecidas(): PreferenciasMensagem {
  return Object.freeze({
    divulgacao_promocional: 'desconhecida',
    retencao_personalizada: 'desconhecida',
    cobranca_assistida: 'desconhecida',
  });
}

export function criarPreferenciasIniciaisAutorizadas(): PreferenciasMensagem {
  return Object.freeze({
    divulgacao_promocional: 'autorizada',
    retencao_personalizada: 'autorizada',
    cobranca_assistida: 'autorizada',
  });
}

export function resolverComandoOptOut(mensagem: string): EscopoOptOut | undefined {
  const comando = normalizarComando(mensagem);
  return (Object.keys(COMANDOS_POR_ESCOPO) as EscopoOptOut[]).find((escopo) =>
    COMANDOS_POR_ESCOPO[escopo].includes(comando),
  );
}

export function aplicarOptOut(
  preferencias: PreferenciasMensagem,
  escopo: EscopoOptOut,
): PreferenciasMensagem {
  const atualizadas = { ...preferencias };
  for (const finalidade of FINALIDADES_POR_ESCOPO[escopo]) atualizadas[finalidade] = 'recusada';
  return Object.freeze(atualizadas);
}

export function aplicarReentradaExplicita(
  preferencias: PreferenciasMensagem,
  finalidade: FinalidadeProativa,
): PreferenciasMensagem {
  return Object.freeze({ ...preferencias, [finalidade]: 'autorizada' });
}

export function podeReceberMensagemProativa(
  preferencias: PreferenciasMensagem,
  finalidade: FinalidadeProativa,
): boolean {
  return preferencias[finalidade] === 'autorizada';
}

export function criarMenuPreferenciasMensagem(): MenuPreferenciasMensagem {
  const opcoes = Object.freeze([
    Object.freeze({ numero: 1, escopo: 'divulgacao_promocional', rotulo: 'Parar promoções' }),
    Object.freeze({ numero: 2, escopo: 'retencao_personalizada', rotulo: 'Parar lembretes' }),
    Object.freeze({ numero: 3, escopo: 'cobranca_assistida', rotulo: 'Parar cobranças cordiais' }),
    Object.freeze({
      numero: 4,
      escopo: 'todas_proativas',
      rotulo: 'Parar todas as mensagens proativas',
    }),
    Object.freeze({ numero: 5, rotulo: 'Voltar' }),
  ] satisfies MenuPreferenciasMensagem['opcoes']);
  const texto = [
    '*Escolha quais mensagens você não quer receber:*',
    numerarOpcoesAtendimento(opcoes.map((opcao) => opcao.rotulo)),
    'O atendimento continua disponível quando você falar com a loja.',
  ].join('\n\n');
  return Object.freeze({ texto, opcoes });
}

export function criarConfirmacaoOptOut(escopo: EscopoOptOut): string {
  const descricao: Readonly<Record<EscopoOptOut, string>> = {
    divulgacao_promocional: 'promoções e divulgações',
    retencao_personalizada: 'lembretes personalizados',
    cobranca_assistida: 'cobranças cordiais por mensagem',
    promocoes_automaticas: 'promoções e lembretes automáticos',
    todas_proativas: 'mensagens proativas',
  };
  return `Pronto. Você não receberá mais ${descricao[escopo]}. O atendimento continua disponível quando você falar com a loja. Envie *PREFERÊNCIAS* para ajustar por categoria.`;
}
