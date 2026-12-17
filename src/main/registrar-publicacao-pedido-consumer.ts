import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ipcMain } from 'electron';
import pino from 'pino';
import {
  CONSUMER_PEDIDO_PREPARAR,
  CONSUMER_PEDIDO_PUBLICAR,
  CONSUMER_PEDIDO_ESTADO,
  referenciaPublicacaoAtendimentoConsumerSchema,
  entradaPublicacaoAtendimentoConsumerSchema,
  type EntradaPublicacaoAtendimentoConsumer,
} from '@contracts/publicacao-atendimento-consumer';
import type { ConfiguracaoPerfilLoja } from '@contracts/perfil-loja';
import type {
  ControlePedidosAtendimento,
  PedidoAtendimentoOperacional,
} from '@contracts/pedidos-atendimento';
import type { ConsultaIdentidadeContatos } from '@contracts/identidade-contato-atendimento';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import type { LiberacaoPedidoConsumer } from '@contracts/publicacao-pedido-consumer';
import { criarPublicadorPedidoConsumer } from '@application/consumer/publicar-pedido-consumer';
import {
  FalhaPreparacaoPublicacaoConsumer,
  prepararPublicacaoAtendimentoConsumer,
} from '@application/consumer/preparar-publicacao-atendimento-consumer';
import { CatalogoExportadoConsumerLocal } from '@infrastructure/consumer/catalogo-exportado-consumer-local';
import { PublicacaoPedidoConsumerSqlite } from '@infrastructure/consumer/publicacao-pedido-consumer-sqlite';

const log = pino({ name: 'publicacao-atendimento-consumer' });

type Contexto = Readonly<{
  diretorioUsuario: string;
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  identificarContatos?: ConsultaIdentidadeContatos;
}>;

type Persistencia = ControlePedidosAtendimento & ConfiguracaoPerfilLoja;

export function registrarPublicacaoPedidoConsumer(
  persistencia: Persistencia,
  contexto: Contexto,
): void {
  ipcMain.handle(CONSUMER_PEDIDO_ESTADO, (_evento, valor: unknown) =>
    executar(contexto, async (lojaId) => {
      const { id } = referenciaPublicacaoAtendimentoConsumerSchema.parse(valor);
      return consultarEstado(contexto.diretorioUsuario, lojaId, id);
    }),
  );
  ipcMain.handle(CONSUMER_PEDIDO_PREPARAR, (_evento, valor: unknown) =>
    executar(contexto, async (lojaId) => {
      const entrada = entradaPublicacaoAtendimentoConsumerSchema.parse(valor);
      const preparado = await preparar(persistencia, contexto, lojaId, entrada);
      return preparado.resumo;
    }),
  );
  ipcMain.handle(CONSUMER_PEDIDO_PUBLICAR, (_evento, valor: unknown) =>
    executar(contexto, async (lojaId) => {
      const entrada = entradaPublicacaoAtendimentoConsumerSchema.parse(valor);
      const preparado = await preparar(persistencia, contexto, lojaId, entrada);
      const atual = await persistencia.obterPedido(lojaId, entrada.id);
      if (atual?.pedido.revisao !== entrada.revisao)
        throw new FalhaPreparacaoPublicacaoConsumer('O pedido mudou. Atualize antes de publicar.');
      contexto.validarAtivo();
      if (lojaId !== (await contexto.lojaAtiva()))
        throw new FalhaPreparacaoPublicacaoConsumer('A loja ativa mudou.');
      return publicar(contexto.diretorioUsuario, preparado.liberacao);
    }),
  );
}

async function preparar(
  persistencia: Persistencia,
  contexto: Contexto,
  lojaId: string,
  entrada: EntradaPublicacaoAtendimentoConsumer,
) {
  const catalogo = await new CatalogoExportadoConsumerLocal(
    join(contexto.diretorioUsuario, 'catalogos-consumer'),
  ).obter(lojaId);
  if (!catalogo)
    throw new FalhaPreparacaoPublicacaoConsumer('Importe o cardápio exportado do Consumer.');
  const pedido = await persistencia.obterPedido(lojaId, entrada.id);
  if (!pedido) throw new FalhaPreparacaoPublicacaoConsumer('Pedido não encontrado nesta loja.');
  const identificado = await identificarPedido(pedido, lojaId, contexto.identificarContatos);
  const perfil = await persistencia.obterPerfilLoja(lojaId);
  return prepararPublicacaoAtendimentoConsumer({
    lojaId,
    pedido: identificado,
    perfil,
    catalogo,
    entrada,
    agoraMs: Date.now(),
    gerarId: identificadorEstavel,
  });
}

async function identificarPedido(
  pedido: PedidoAtendimentoOperacional,
  lojaId: string,
  consultar: ConsultaIdentidadeContatos | undefined,
): Promise<PedidoAtendimentoOperacional> {
  const identidade = (await consultar?.(lojaId, [pedido.contatoId]))?.[0];
  return identidade ? { ...pedido, identidade } : pedido;
}

async function publicar(diretorioUsuario: string, liberacao: LiberacaoPedidoConsumer) {
  const repositorio = new PublicacaoPedidoConsumerSqlite(
    join(diretorioUsuario, 'parceiro-consumer.sqlite'),
  );
  try {
    const resultado = await criarPublicadorPedidoConsumer(repositorio)(liberacao);
    if (!resultado.ok) throw new FalhaPreparacaoPublicacaoConsumer(resultado.error.mensagem);
    return {
      pedidoExternoId: resultado.value.pedidoExternoId,
      eventoId: resultado.value.eventoId,
      oferecidoEmMs: resultado.value.oferecidoEmMs,
    };
  } finally {
    await repositorio.encerrar();
  }
}

async function consultarEstado(diretorioUsuario: string, lojaId: string, pedidoLocalId: string) {
  const repositorio = new PublicacaoPedidoConsumerSqlite(
    join(diretorioUsuario, 'parceiro-consumer.sqlite'),
  );
  try {
    const publicacao = await repositorio.consultarLocal(lojaId, pedidoLocalId);
    return publicacao
      ? {
          pedidoExternoId: publicacao.pedidoExternoId,
          oferecidoEmMs: publicacao.oferecidoEmMs,
          consultadoEmMs: publicacao.consultadoEmMs,
        }
      : null;
  } finally {
    await repositorio.encerrar();
  }
}

function identificadorEstavel(chave: string): string {
  const hash = createHash('sha256').update(chave).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function executar<T>(
  contexto: Contexto,
  operacao: (lojaId: string) => Promise<T>,
): Promise<ResultadoOperacao<T>> {
  try {
    contexto.validarAtivo();
    const lojaId = await contexto.lojaAtiva();
    contexto.validarAtivo();
    return { ok: true, valor: await operacao(lojaId) };
  } catch (erro) {
    log.warn({ codigo: 'PUBLICACAO_CONSUMER_INDISPONIVEL' }, 'Publicação não confirmada.');
    return {
      ok: false,
      erro: {
        codigo: 'PUBLICACAO_CONSUMER_INDISPONIVEL',
        mensagem:
          erro instanceof FalhaPreparacaoPublicacaoConsumer
            ? erro.message
            : 'Publicação não confirmada. Confira o pedido e o Consumer antes de repetir.',
      },
    };
  }
}
