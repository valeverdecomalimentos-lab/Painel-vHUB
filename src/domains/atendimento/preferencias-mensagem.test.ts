import { describe, expect, it } from 'vitest';
import {
  aplicarOptOut,
  aplicarReentradaExplicita,
  criarConfirmacaoOptOut,
  criarMenuPreferenciasMensagem,
  criarPreferenciasIniciaisAutorizadas,
  criarPreferenciasDesconhecidas,
  podeReceberMensagemProativa,
  resolverComandoOptOut,
} from './preferencias-mensagem';

describe('preferências de mensagem', () => {
  it.each([
    ['PARAR', 'todas_proativas'],
    ['Não quero mais mensagens!', 'todas_proativas'],
    ['parar promoções', 'divulgacao_promocional'],
    ['PARAR MENSAGENS AUTOMÁTICAS', 'promocoes_automaticas'],
    ['sem lembretes', 'retencao_personalizada'],
    ['não quero cobranças', 'cobranca_assistida'],
  ] as const)('resolve %s como %s', (mensagem, escopo) => {
    expect(resolverComandoOptOut(mensagem)).toBe(escopo);
  });

  it('não infere opt-out de frase desconhecida', () => {
    expect(resolverComandoOptOut('quero falar com alguém')).toBeUndefined();
  });

  it('bloqueia somente a finalidade escolhida', () => {
    const preferencias = aplicarReentradaExplicita(
      aplicarReentradaExplicita(criarPreferenciasDesconhecidas(), 'divulgacao_promocional'),
      'retencao_personalizada',
    );

    const atualizadas = aplicarOptOut(preferencias, 'divulgacao_promocional');

    expect(atualizadas.divulgacao_promocional).toBe('recusada');
    expect(atualizadas.retencao_personalizada).toBe('autorizada');
  });

  it('bloqueia todas as finalidades proativas sem bloquear atendimento solicitado', () => {
    const preferencias = aplicarOptOut(criarPreferenciasDesconhecidas(), 'todas_proativas');

    expect(Object.values(preferencias).every((estado) => estado === 'recusada')).toBe(true);
  });

  it('exige autorização explícita para mensagem proativa', () => {
    const desconhecidas = criarPreferenciasDesconhecidas();
    const autorizadas = aplicarReentradaExplicita(desconhecidas, 'retencao_personalizada');

    expect(podeReceberMensagemProativa(desconhecidas, 'retencao_personalizada')).toBe(false);
    expect(podeReceberMensagemProativa(autorizadas, 'retencao_personalizada')).toBe(true);
  });

  it('inicializa a loja com as finalidades autorizadas pela política operacional', () => {
    const preferencias = criarPreferenciasIniciaisAutorizadas();

    expect(podeReceberMensagemProativa(preferencias, 'retencao_personalizada')).toBe(true);
    expect(aplicarOptOut(preferencias, 'retencao_personalizada').retencao_personalizada).toBe(
      'recusada',
    );
  });

  it('gera menu de escolha e confirmação determinística', () => {
    expect(criarMenuPreferenciasMensagem().opcoes).toHaveLength(5);
    expect(criarConfirmacaoOptOut('todas_proativas')).toContain('mensagens proativas');
  });
});
