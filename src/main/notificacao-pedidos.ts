import { BrowserWindow, Notification } from 'electron';
import type { PersistenciaAtendimento } from '@contracts/index';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';

export function criarNotificadorPedidos(
  persistencia: PersistenciaAtendimento,
  lojaAtiva: () => Promise<string>,
) {
  const avisados = new Map<string, string>();
  return async (loja: string, contato: string): Promise<void> => {
    if (loja !== (await lojaAtiva())) return;
    const leitura = await persistencia.executar(
      (t) => t.obterPedidoAtivo?.(loja, contato) ?? Promise.resolve(undefined),
    );
    if (!leitura.ok) return;
    const pedido = leitura.value;
    if (!pedido?.recebidoNaPrevia) return;
    const chave = JSON.stringify([loja, pedido.id]);
    const recebidas = `${String(pedido.solicitacoesCliente?.length ?? 0)}:${String(!!pedido.requerAtendente)}`;
    if (avisados.get(chave) === recebidas) return;
    if (avisados.size >= 1000) avisados.clear();
    avisados.set(chave, recebidas);
    exibirAvisoPedido(pedido);
  };
}
function exibirAvisoPedido(pedido: PedidoAssistido): void {
  const janela = BrowserWindow.getAllWindows().find((j) => !j.getParentWindow());
  if (!janela || janela.isDestroyed()) return;
  if (!janela.isFocused()) {
    janela.flashFrame(true);
    janela.once('focus', () => {
      if (!janela.isDestroyed()) janela.flashFrame(false);
    });
  }
  if (!Notification.isSupported()) return;
  const aviso = new Notification({
    title: 'Pedido para cozinha — vHUB',
    body:
      pedido.producaoEmMs === undefined
        ? 'Há um pedido ou correção para conferir e imprimir em Pedidos e cozinha.'
        : 'Chegou um acréscimo ou correção após a impressão. Confira em Pedidos e cozinha.',
  });
  aviso.on('click', () => {
    if (janela.isDestroyed()) return;
    if (janela.isMinimized()) janela.restore();
    janela.show();
    janela.focus();
  });
  aviso.show();
}
