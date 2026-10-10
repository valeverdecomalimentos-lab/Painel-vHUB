import type {
  CompraClienteConsumer,
  PerfilClienteConsumer,
} from '@contracts/operacoes-integracoes';
import type {
  RespostaFinanceiraAtendimento,
  SolicitacaoFinanceiraAtendimento,
} from '@contracts/consulta-financeira-atendimento';
import {
  avaliarValidadeBackupConsumer,
  VALIDADE_BACKUP_CONSUMER_MS,
} from '@domains/consumer/validade-backup-consumer';

export function responderConsultaFinanceiraCliente(
  solicitacao: SolicitacaoFinanceiraAtendimento,
  perfil: PerfilClienteConsumer | undefined,
  agoraEmMs: number,
): RespostaFinanceiraAtendimento {
  const backupEm = perfil?.snapshot.backupEm;
  const backupEmMs = backupEm ? Date.parse(backupEm) : null;
  if (!perfil || avaliarValidadeBackupConsumer(backupEmMs, agoraEmMs) !== 'vigente')
    return {
      texto:
        'Não há dados financeiros verificados e válidos para esta conversa. A loja precisa atualizar o backup Consumer (limite de 48 horas). Aguarde um atendente.',
      exigeHumano: true,
    };
  const data = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(backupEmMs ?? 0));
  const resposta = consultar(solicitacao, perfil);
  return {
    ...resposta,
    texto: `${resposta.texto}\nBackup Consumer: ${data}.`,
    validaAteEmMs: (backupEmMs ?? 0) + VALIDADE_BACKUP_CONSUMER_MS,
  };
}

function consultar(
  solicitacao: SolicitacaoFinanceiraAtendimento,
  perfil: PerfilClienteConsumer,
): RespostaFinanceiraAtendimento {
  if (solicitacao.tipo === 'saldo') {
    const saldo = perfil.cliente.saldoAtualContaCorrente;
    return saldo === null
      ? indisponivel()
      : {
          texto: `Saldo da conta-corrente informado pelo Consumer: ${moeda(saldo)}. Não inclui alterações posteriores ao backup.`,
          exigeHumano: false,
        };
  }
  const compras = perfil.compras.slice(0, 10);
  if (solicitacao.tipo === 'compras') {
    if (!compras.length)
      return { texto: 'Não há compras registradas para você neste backup.', exigeHumano: false };
    return {
      texto: [
        'Suas últimas compras:',
        ...compras.map(
          (c) =>
            `Compra nº ${String(c.id)} — ${c.valorTotal === null ? 'valor não informado' : moeda(c.valorTotal)}`,
        ),
        'Para ver os itens, envie DETALHES seguido do número da compra.',
      ].join('\n'),
      exigeHumano: false,
    };
  }
  return detalharCompra(compras.find((c) => c.id === solicitacao.compraId));
}

function detalharCompra(compra: CompraClienteConsumer | undefined): RespostaFinanceiraAtendimento {
  if (!compra)
    return {
      texto:
        'Essa compra não foi encontrada entre as suas últimas 10 compras. Aguarde um atendente.',
      exigeHumano: true,
    };
  if (
    !compra.itens.length ||
    compra.itens.some(
      (i) =>
        i.quantidade === null || i.valorUnitario == null || i.valorTotal == null || !i.nomeProduto,
    ) ||
    compra.valorTotal === null
  )
    return indisponivel();
  const linhas = compra.itens.map(
    (i) =>
      `${String(i.quantidade)} × ${i.nomeProduto ?? 'Item'} | unitário ${moeda(i.valorUnitario ?? 0)} | total ${moeda(i.valorTotal ?? 0)}`,
  );
  const texto = [
    `Compra nº ${String(compra.id)}`,
    ...linhas,
    `Total da compra: ${moeda(compra.valorTotal)}`,
  ].join('\n');
  if (texto.length > 3_700)
    return {
      texto:
        'Esta compra tem muitos itens para uma resposta. Um atendente pode fornecer o detalhamento completo.',
      exigeHumano: true,
    };
  return { texto, exigeHumano: false };
}

function moeda(valor: number): string {
  if (!Number.isFinite(valor)) throw new Error('Valor financeiro inválido.');
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);
}
function indisponivel(): RespostaFinanceiraAtendimento {
  return {
    texto:
      'O backup não possui todos os valores necessários para esta consulta. Não vou estimar valores. Aguarde um atendente.',
    exigeHumano: true,
  };
}
