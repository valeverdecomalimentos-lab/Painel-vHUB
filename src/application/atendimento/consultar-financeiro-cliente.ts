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
  if (!perfil)
    return {
      texto:
        'Não consegui identificar uma única conta vinculada a este WhatsApp. Nossa equipe precisa conferir o cadastro antes de mostrar saldo ou compras.',
      exigeHumano: true,
    };
  const backupEm = perfil.snapshot.backupEm;
  const backupEmMs = backupEm ? Date.parse(backupEm) : null;
  if (avaliarValidadeBackupConsumer(backupEmMs, agoraEmMs) !== 'vigente')
    return {
      texto:
        'Preciso conferir as informações mais recentes antes de te passar os valores. Nossa equipe vai ajudar com a consulta por aqui.',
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
    texto: `${resposta.texto}\n\nInformações atualizadas até ${data}.`,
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
          texto: `${saldo > 0 ? 'Saldo em aberto registrado' : 'Saldo registrado'} na sua conta da loja: *${moeda(saldo)}*. Compras ou pagamentos mais recentes podem ainda não aparecer.`,
          exigeHumano: false,
        };
  }
  const compras = perfil.compras.slice(0, 10);
  const listaCompras = {
    compraIds: compras.map((compra) => compra.id),
    clienteId: perfil.cliente.id,
    snapshotId: perfil.snapshot.id,
    validaAteEmMs: Date.parse(perfil.snapshot.backupEm ?? '') + VALIDADE_BACKUP_CONSUMER_MS,
  };
  if (solicitacao.tipo === 'compras') {
    if (!compras.length)
      return { texto: 'Não encontrei compras no seu histórico disponível.', exigeHumano: false };
    return {
      texto: [
        'Suas últimas compras:',
        ...compras.map(
          (c, indice) =>
            `*${String(indice + 1)}* — Ticket nº ${String(c.id)} — ${dataCompra(c.fechadoEm)}`,
        ),
        `\nPara abrir uma compra, envie o número da lista: *1 a ${String(compras.length)}*.\n*MENU* volta ao início.`,
      ].join('\n'),
      exigeHumano: false,
      listaCompras,
    };
  }
  if (solicitacao.posicaoCompra !== undefined)
    return detalharPosicao(solicitacao, perfil, listaCompras);
  return detalharCompra(compras.find((c) => c.id === solicitacao.compraId));
}

function detalharPosicao(
  solicitacao: SolicitacaoFinanceiraAtendimento,
  perfil: PerfilClienteConsumer,
  listaAtual: NonNullable<RespostaFinanceiraAtendimento['listaCompras']>,
): RespostaFinanceiraAtendimento {
  const lista = solicitacao.listaCompras;
  if (
    lista?.clienteId !== perfil.cliente.id ||
    lista.snapshotId !== perfil.snapshot.id ||
    lista.validaAteEmMs !== listaAtual.validaAteEmMs ||
    lista.compraIds.join(',') !== listaAtual.compraIds.join(',')
  )
    return {
      texto:
        'Esta lista precisa ser atualizada. Envie *ÚLTIMAS 10 COMPRAS* para escolher novamente.',
      exigeHumano: false,
    };
  const posicao = solicitacao.posicaoCompra ?? 0;
  const compraId = Number.isSafeInteger(posicao) ? lista.compraIds[posicao - 1] : undefined;
  if (compraId === undefined)
    return {
      texto: `Escolha uma compra de *1 a ${String(lista.compraIds.length)}*. *MENU* volta ao início.`,
      exigeHumano: false,
      listaCompras: lista,
    };
  const resposta = detalharCompra(
    perfil.compras.slice(0, 10).find((compra) => compra.id === compraId),
  );
  return resposta.exigeHumano ? resposta : { ...resposta, listaCompras: lista };
}

function dataCompra(valor: string | null): string {
  if (!valor) return 'data não informada';
  const data = valor.slice(0, 10);
  const calendario = Date.parse(`${data}T12:00:00Z`);
  if (!Number.isFinite(calendario) || new Date(calendario).toISOString().slice(0, 10) !== data)
    return 'data não informada';
  const semFuso = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?)?$/.test(valor);
  const origem = semFuso ? `${valor.length === 10 ? `${valor}T12:00:00` : valor}-03:00` : valor;
  const instante = Date.parse(origem);
  return Number.isFinite(instante)
    ? new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }).format(instante)
    : 'data não informada';
}

function detalharCompra(compra: CompraClienteConsumer | undefined): RespostaFinanceiraAtendimento {
  if (!compra)
    return {
      texto:
        'Não encontrei essa compra entre as suas últimas 10. Nossa equipe vai conferir com você.',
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
    `Data: ${dataCompra(compra.fechadoEm)}`,
    ...linhas,
    `Total da compra: ${moeda(compra.valorTotal)}`,
  ].join('\n');
  if (texto.length > 3_700)
    return {
      texto:
        'Essa compra tem uma lista grande de itens. Nossa equipe vai ajudar a te passar o detalhamento completo.',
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
      'Faltam alguns detalhes para te passar os valores corretamente. Nossa equipe vai conferir sua consulta.',
    exigeHumano: true,
  };
}
