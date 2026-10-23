import { afterEach, expect, it, vi } from 'vitest';
import { aguardarDrenagemAtendimento } from './aguardar-drenagem-atendimento';

afterEach(() => {
  vi.useRealTimers();
});
it('conclui drenagem normal e remove o temporizador', async () => {
  vi.useFakeTimers();
  expect(await aguardarDrenagemAtendimento(Promise.resolve(), 1000)).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
it('corta espera sem fingir conclusão e mantém rejeição tardia observada', async () => {
  vi.useFakeTimers();
  let falhar!: (erro: Error) => void;
  const pendente = new Promise<void>((_resolve, reject) => {
    falhar = reject;
  });
  const fim = aguardarDrenagemAtendimento(pendente, 1000);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await fim).toBe(false);
  falhar(new Error('falha tardia sintética'));
  await Promise.resolve();
  expect(vi.getTimerCount()).toBe(0);
});
it('propaga falha de drenagem e limpa timer antes do encerramento conservador', async () => {
  vi.useFakeTimers();
  await expect(
    aguardarDrenagemAtendimento(Promise.reject(new Error('falha sintética')), 1000),
  ).rejects.toThrow('falha sintética');
  expect(vi.getTimerCount()).toBe(0);
});
