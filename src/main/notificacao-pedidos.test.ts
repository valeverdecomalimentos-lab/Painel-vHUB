import { expect, it, vi } from 'vitest';
import type { PersistenciaAtendimento, TransacaoAtendimento } from '@contracts/index';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { ok } from '@shared/result';
import { criarNotificadorPedidos } from './notificacao-pedidos';

const cenario = vi.hoisted(() => ({
  piscar: vi.fn(),
  mostrar: vi.fn(),
  foco: vi.fn(),
  restaurar: vi.fn(),
  aoFocar: vi.fn(),
  avisos: [] as unknown[],
}));
vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [
      {
        getParentWindow: () => null,
        isDestroyed: () => false,
        isFocused: () => false,
        flashFrame: cenario.piscar,
        once: cenario.aoFocar,
        isMinimized: () => true,
        restore: cenario.restaurar,
        show: cenario.mostrar,
        focus: cenario.foco,
      },
    ],
  },
  Notification: class {
    static isSupported() {
      return true;
    }
    constructor(opcoes: unknown) {
      cenario.avisos.push(opcoes);
    }
    on() {
      return this;
    }
    show() {
      return undefined;
    }
  },
}));
it('notifica novo pedido e solicitações, sem repetir por reimpressão ou expor dados pessoais', async () => {
  let pedido = { ...criarPedidoAssistido('id', '2026-10-20', 1), recebidoNaPrevia: true as const };
  const persistencia: PersistenciaAtendimento = {
    executar: <T>(operacao: (t: TransacaoAtendimento) => Promise<T>) =>
      operacao({
        obterPedidoAtivo: () => Promise.resolve(pedido),
        reservarEvento: () => Promise.resolve('reservado'),
        entradaAnteriorRetomada: () => Promise.resolve(false),
        atendimentoAutomaticoEstaBloqueado: () => Promise.resolve(false),
        registrarOptOut: () => Promise.resolve(),
        obterConversa: () => Promise.resolve(undefined),
        obterConfiguracao: () => Promise.resolve(undefined),
        salvarConversa: () => Promise.resolve(),
        enfileirarMensagem: () => Promise.resolve(),
        enfileirarProcessamento: () => Promise.resolve(),
        concluirEvento: () => Promise.resolve(),
      }).then(ok),
  };
  const notificar = criarNotificadorPedidos(persistencia, () => Promise.resolve('loja'));
  await notificar('outra', 'telefone-privado');
  expect(cenario.avisos).toHaveLength(0);
  await notificar('loja', 'telefone-privado');
  await notificar('loja', 'telefone-privado');
  expect(cenario.avisos).toHaveLength(1);
  expect(cenario.piscar).toHaveBeenCalledWith(true);
  pedido = { ...pedido, revisao: 2 };
  await notificar('loja', 'telefone-privado');
  expect(cenario.avisos).toHaveLength(1);
  expect(JSON.stringify(cenario.avisos)).not.toContain('telefone-privado');
});
