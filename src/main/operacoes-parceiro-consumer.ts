import { criarReconciliadorPedidoConsumer } from '@application/consumer/reconciliar-pedido-consumer';
import {
  FalhaReconciliacaoConsumer,
  type RepositorioReconciliacaoConsumer,
} from '@contracts/reconciliacao-pedido-consumer';
import type { RepositorioPublicacaoConsumer } from '@contracts/publicacao-pedido-consumer';
import type { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import type { OperacoesHttpParceiroConsumer } from '@infrastructure/consumer/http-parceiro-consumer';

export function criarOperacoesParceiroConsumer(
  credenciais: Pick<CredencialParceiroConsumerSqlite, 'resolver'>,
  publicacoes: RepositorioPublicacaoConsumer,
  reconciliacao: RepositorioReconciliacaoConsumer,
  agora: () => number = Date.now,
): OperacoesHttpParceiroConsumer {
  const reconciliar = criarReconciliadorPedidoConsumer(reconciliacao, agora);
  return {
    autenticar: (chave) => credenciais.resolver(chave),
    consultarEventos: async (lojaId) => {
      const [publicados, solicitacoes] = await Promise.all([
        publicacoes.listarEventos(lojaId, 50),
        reconciliacao.listarSolicitacoes(lojaId, 50),
      ]);
      return {
        items: [
          ...publicados.map(({ sequencia: _sequencia, ...evento }) => evento),
          ...solicitacoes,
        ],
        statusCode: 0,
      };
    },
    obterPedido: (lojaId, pedidoId) => publicacoes.obterDetalhe(lojaId, pedidoId, agora()),
    alterarStatus: (lojaId, status) => traduzirFalha(() => reconciliar.status(lojaId, status)),
    receberDetalhe: (lojaId, detalhe) => traduzirFalha(() => reconciliar.detalhe(lojaId, detalhe)),
  };
}

async function traduzirFalha(operacao: () => Promise<unknown>) {
  try {
    await operacao();
    return 'aceito' as const;
  } catch (erro) {
    if (erro instanceof FalhaReconciliacaoConsumer) return erro.codigo;
    throw erro;
  }
}
