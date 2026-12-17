import { describe, expect, it } from 'vitest';
import { getPushBlockReason } from './push-validated.mjs';

const sincronizado = {
  branch: 'painel/consumer-v2',
  upstream: 'origin/painel/consumer-v2',
  clean: true,
};

describe('getPushBlockReason', () => {
  it('permite um commit limpo na branch de trabalho sincronizada', () => {
    expect(getPushBlockReason(sincronizado)).toBeNull();
  });

  it.each([
    [
      { ...sincronizado, branch: 'main', upstream: 'origin/main' },
      'só publica na branch painel/consumer-v2',
    ],
    [{ ...sincronizado, clean: false }, 'não commitadas'],
    [{ ...sincronizado, branch: 'hotfix/outro' }, 'só publica na branch painel/consumer-v2'],
    [{ ...sincronizado, upstream: '' }, 'Configure o upstream'],
  ])('bloqueia estado inseguro: %s', (state, expectedMessage) => {
    expect(getPushBlockReason(state)).toContain(expectedMessage);
  });
});
