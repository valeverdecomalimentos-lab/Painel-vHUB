import { ipcMain } from 'electron';
import {
  CONSUMER_PARCEIRO_SERVICO_ESTADO,
  CONSUMER_PARCEIRO_SERVICO_INICIAR,
  CONSUMER_PARCEIRO_SERVICO_PARAR,
  type EstadoServicoParceiroConsumer,
} from '@contracts/configuracao-parceiro-consumer';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import type { ServicoParceiroConsumerLocal } from './servico-parceiro-consumer-local';

type Executar = (
  operacao: () => Promise<EstadoServicoParceiroConsumer>,
) => Promise<ResultadoOperacao<EstadoServicoParceiroConsumer>>;

export function registrarServicoParceiroConsumer(
  servico: ServicoParceiroConsumerLocal,
  executar: Executar,
): void {
  ipcMain.handle(CONSUMER_PARCEIRO_SERVICO_ESTADO, () =>
    executar(() => Promise.resolve(servico.estado())),
  );
  ipcMain.handle(CONSUMER_PARCEIRO_SERVICO_INICIAR, async () => {
    const resultado = await executar(() => servico.iniciar());
    return resultado.ok
      ? resultado
      : {
          ...resultado,
          erro: {
            ...resultado.erro,
            mensagem:
              'Não foi possível iniciar a API local. Confira o token e se a porta está livre.',
          },
        };
  });
  ipcMain.handle(CONSUMER_PARCEIRO_SERVICO_PARAR, () => executar(() => servico.parar()));
}
