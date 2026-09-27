import { describe, expect, it } from 'vitest';
import { applicationError, err, ok } from './index';

describe('kernel compartilhado', () => {
  it('cria resultado de sucesso', () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it('cria resultado de falha', () => {
    const failure = applicationError('UNAVAILABLE', 'Dependência indisponível', true);
    expect(err(failure)).toEqual({ ok: false, error: failure });
  });
});
