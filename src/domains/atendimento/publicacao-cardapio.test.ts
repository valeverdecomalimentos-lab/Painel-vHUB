import { describe, expect, it } from 'vitest';
import {
  cardapioEstaVigente,
  dataOperacionalAtendimento,
  prazoPublicacaoCardapio,
  validarPublicacaoCardapio,
} from './publicacao-cardapio';

describe('publicação diária do cardápio', () => {
  it('valida data de calendário, tamanho das opções e recusa campos desconhecidos', () => {
    expect(
      validarPublicacaoCardapio({ data: '2026-10-10', opcoesPedidos: ' QT com aipim ' }),
    ).toEqual({ data: '2026-10-10', opcoesPedidos: 'QT com aipim' });
    expect(() => validarPublicacaoCardapio({ data: '2026-02-30', opcoesPedidos: '' })).toThrow();
    expect(() =>
      validarPublicacaoCardapio({ data: '2026-10-10', opcoesPedidos: 'a'.repeat(3001) }),
    ).toThrow();
    expect(() =>
      validarPublicacaoCardapio({
        data: '2026-10-10',
        opcoesPedidos: '',
        confirmarAutomaticamente: true,
      }),
    ).toThrow();
  });
  it('considera a virada do dia em São Paulo e fecha a validade da saída no mesmo dia', () => {
    const publicacao = { data: '2026-10-10', opcoesPedidos: '' };
    expect(dataOperacionalAtendimento(Date.parse('2026-10-11T02:59:59.999Z'))).toBe('2026-10-10');
    expect(cardapioEstaVigente(publicacao, Date.parse('2026-10-11T02:59:59.999Z'))).toBe(true);
    expect(cardapioEstaVigente(publicacao, Date.parse('2026-10-11T03:00:00.000Z'))).toBe(false);
    expect(prazoPublicacaoCardapio(publicacao)).toBe(Date.parse('2026-10-11T02:59:59.999Z'));
  });
  it('aceita a continuação configurada e recusa texto maior que o limite', () => {
    expect(
      validarPublicacaoCardapio({
        data: '2026-10-10',
        opcoesPedidos: '',
        mensagemAposConfirmacao: ' Temos suco natural. ',
      }),
    ).toEqual({
      data: '2026-10-10',
      opcoesPedidos: '',
      mensagemAposConfirmacao: 'Temos suco natural.',
    });
    expect(() =>
      validarPublicacaoCardapio({
        data: '2026-10-10',
        opcoesPedidos: '',
        mensagemAposConfirmacao: 'a'.repeat(801),
      }),
    ).toThrow();
  });
  it('publicação antiga, futura, ausente ou sem data não é servida', () => {
    const agora = Date.parse('2026-10-10T12:00:00Z');
    expect(cardapioEstaVigente(null, agora)).toBe(false);
    expect(cardapioEstaVigente(undefined, agora)).toBe(false);
    expect(cardapioEstaVigente({ data: '2026-10-09', opcoesPedidos: 'Ontem' }, agora)).toBe(false);
    expect(cardapioEstaVigente({ data: '2026-10-11', opcoesPedidos: 'Amanhã' }, agora)).toBe(false);
  });
});
