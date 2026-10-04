import { afterEach, describe, expect, it, vi } from 'vitest';
import { invocarIpcComLimite } from './invocar-ipc-com-limite';

afterEach(() => {
  vi.useRealTimers();
});

describe('invocarIpcComLimite', () => {
  it('retorna a resposta concluída dentro do limite', async () => {
    await expect(invocarIpcComLimite(Promise.resolve('ok'), 'timeout', 10)).resolves.toBe('ok');
  });

  it('rejeita uma invocação travada com mensagem controlada', async () => {
    vi.useFakeTimers();
    const resultado = invocarIpcComLimite(new Promise(() => undefined), 'tempo excedido', 100);
    const rejeicao = expect(resultado).rejects.toThrow('tempo excedido');

    await vi.advanceTimersByTimeAsync(100);

    await rejeicao;
  });
});
