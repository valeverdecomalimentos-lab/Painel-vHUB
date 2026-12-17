import { BrowserWindow } from 'electron';
import pino from 'pino';
import type { PersistenciaAtendimento } from '@contracts/index';
import { pedidoPermiteImpressaoAutomatica } from '@domains/atendimento/impressao-automatica-pedido';
import { imprimirPedidoConferido } from './registrar-pedidos-atendimento';

type DependenciasImpressao = Parameters<typeof imprimirPedidoConferido>[0];
type Persistencia = DependenciasImpressao['persistencia'] & PersistenciaAtendimento;
const log = pino({ name: 'impressao-automatica' });

export function criarImpressorAutomaticoPedidos(
  persistencia: Persistencia,
  contexto: DependenciasImpressao['contexto'],
) {
  return async (
    loja: string,
    contato: string,
  ): Promise<(() => Promise<string | undefined>) | undefined> => {
    try {
      const perfil = await persistencia.obterPerfilLoja(loja);
      if (!perfil.impressaoAutomaticaPedidos || !perfil.impressoraNome) return undefined;
      const anterior = await lerPedidoAtivo(persistencia, loja, contato);
      return async () => {
        try {
          const pedido = await lerPedidoAtivo(persistencia, loja, contato);
          if (
            !pedido ||
            !pedidoPermiteImpressaoAutomatica(pedido) ||
            (anterior?.id === pedido.id && !!anterior.recebidoNaPrevia)
          )
            return;
          const pai = BrowserWindow.getAllWindows().find(
            (janela): janela is BrowserWindow =>
              janela instanceof BrowserWindow && !janela.isDestroyed(),
          );
          if (!pai) throw new Error('Janela principal indisponível.');
          const resultado = await imprimirPedidoConferido({
            persistencia,
            contexto,
            loja,
            entrada: { id: pedido.id, revisao: pedido.revisao, acao: 'recebido' },
            pai,
            automatica: true,
          });
          return resultado.correlacao;
        } catch {
          registrarFalhaImpressao();
          return undefined;
        }
      };
    } catch {
      registrarFalhaImpressao();
      return undefined;
    }
  };
}

async function lerPedidoAtivo(
  persistencia: PersistenciaAtendimento,
  loja: string,
  contato: string,
) {
  const leitura = await persistencia.executar((transacao) => {
    if (!transacao.obterPedidoAtivo) throw new Error('Consulta de pedido indisponível.');
    return transacao.obterPedidoAtivo(loja, contato);
  });
  if (!leitura.ok) throw new Error('Pedido indisponível para impressão automática.');
  return leitura.value;
}

function registrarFalhaImpressao(): void {
  log.warn(
    { codigo: 'IMPRESSAO_AUTOMATICA_NAO_CONFIRMADA' },
    'Confira o pedido e a fila da impressora antes de imprimir manualmente.',
  );
}
