import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { EntradaImpressaoPedido } from '@contracts/pedidos-atendimento';
import type { RegistroImpressaoPedido, ControleProducaoPedido } from '@contracts/producao-pedido';
import { validarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { PedidosAtendimentoSqlite } from './pedidos-atendimento-sqlite';
import { TransacaoAtendimentoSqlite } from './transacao-atendimento-sqlite';

import { pedidoPermiteImpressaoAutomatica } from '@domains/atendimento/impressao-automatica-pedido';
import { PerfilLojaSqlite } from './perfil-loja-sqlite';

class ProducaoPedidosSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS impressoes_pedidos (
      token TEXT PRIMARY KEY, loja_id TEXT NOT NULL, pedido_id TEXT NOT NULL,
      revisao INTEGER NOT NULL, estado TEXT NOT NULL, registrada_em_ms INTEGER NOT NULL,
      pedido_json TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS impressoes_pedidos_por_pedido ON impressoes_pedidos(loja_id,pedido_id,estado);
      UPDATE impressoes_pedidos SET estado='indeterminada' WHERE estado='reservada';`);
  }
  reservar(
    lojaId: string,
    entrada: EntradaImpressaoPedido,
    automatica?: Readonly<{ impressoraNome: string }>,
  ): RegistroImpressaoPedido {
    const atual = new PedidosAtendimentoSqlite(this.banco).obter(lojaId, entrada.id);
    if (atual?.pedido.revisao !== entrada.revisao || atual.concluidoEmMs !== undefined)
      throw new Error('Pedido alterado antes da impressão.');
    if (atual.pedido.requerAtendente)
      throw new Error('Confira a solicitação do cliente antes de imprimir.');
    if (automatica) this.conferirAutomatica(lojaId, atual.pedido, automatica.impressoraNome);
    this.conferirEntradas(lojaId, atual.contatoId);
    if (this.emAndamento(lojaId, entrada.id)) throw new Error('Impressão já iniciada.');
    if (
      automatica &&
      this.banco
        .prepare('SELECT 1 FROM impressoes_pedidos WHERE loja_id=? AND pedido_id=? LIMIT 1')
        .get(lojaId, entrada.id)
    )
      throw new Error('O pedido já possui uma tentativa de impressão; confira manualmente.');
    const token = randomUUID();
    this.banco
      .prepare('INSERT INTO impressoes_pedidos VALUES (?,?,?,?,?,?,?)')
      .run(
        token,
        lojaId,
        entrada.id,
        entrada.revisao,
        'reservada',
        Date.now(),
        JSON.stringify(atual.pedido),
      );
    return { token, lojaId, pedidoId: entrada.id, ...(automatica ? { automatica: true } : {}) };
  }
  emAndamento(loja: string, pedido: string): boolean {
    return !!this.banco
      .prepare(
        "SELECT 1 FROM impressoes_pedidos WHERE loja_id=? AND pedido_id=? AND estado='reservada' LIMIT 1",
      )
      .get(loja, pedido);
  }

  private conferirAutomatica(
    loja: string,
    pedido: Parameters<typeof pedidoPermiteImpressaoAutomatica>[0],
    impressora: string,
  ): void {
    const perfil = new PerfilLojaSqlite(this.banco).obter(loja);
    if (
      !pedidoPermiteImpressaoAutomatica(pedido) ||
      !perfil.impressaoAutomaticaPedidos ||
      perfil.impressoraNome !== impressora
    )
      throw new Error('O pedido ou a política de impressão automática mudou.');
  }
  private conferirEntradas(loja: string, contato: string): void {
    const pendente = this.banco
      .prepare(
        `SELECT 1 FROM chegadas_atendimento c LEFT JOIN marcos_entradas_processadas m ON m.loja_id=c.loja_id AND m.contato_id=c.contato_id WHERE c.loja_id=? AND c.contato_id=? AND c.sequencia>COALESCE(m.sequencia,0)`,
      )
      .get(loja, contato);
    if (pendente)
      throw new Error(
        'Há mensagem do cliente aguardando processamento. Aguarde e atualize o pedido antes de imprimir.',
      );
  }
  async concluir(
    registro: RegistroImpressaoPedido,
    resultado: 'enviada_impressora' | 'cancelada' | 'indeterminada',
    sessaoCanalId?: string,
  ): Promise<string | undefined> {
    const { token, lojaId, pedidoId } = registro;
    const alterada = this.banco
      .prepare(
        "UPDATE impressoes_pedidos SET estado=? WHERE token=? AND loja_id=? AND pedido_id=? AND estado='reservada' RETURNING pedido_json",
      )
      .get(resultado, token, lojaId, pedidoId) as { pedido_json: string } | undefined;
    if (!alterada) throw new Error('Registro de impressão indisponível.');
    const impresso = validarPedidoAssistido(JSON.parse(alterada.pedido_json));
    const pedidos = new PedidosAtendimentoSqlite(this.banco);
    const atual = pedidos.obter(lojaId, pedidoId);
    if (
      resultado !== 'enviada_impressora' ||
      impresso.estado === 'rascunho' ||
      !impresso.recebidoNaPrevia ||
      !atual?.pedido.recebidoNaPrevia ||
      atual.pedido.producaoEmMs !== undefined
    )
      return undefined;
    const agora = Date.now();
    pedidos.salvar(
      lojaId,
      atual.contatoId,
      {
        ...atual.pedido,
        revisao: atual.pedido.revisao + 1,
        atualizadoEmMs: agora,
        estado: 'aprovado',
        producaoEmMs: agora,
      },
      {
        ...movimentoImpressao(registro),
      },
    );
    if (!sessaoCanalId) return undefined;
    const correlacao = `producao:${token}`;
    await new TransacaoAtendimentoSqlite(this.banco).enfileirarMensagem({
      versao: 1,
      lojaId,
      contatoId: atual.contatoId,
      correlacaoOrigem: correlacao,
      idempotencia: `${lojaId}:${pedidoId}:aviso-producao`,
      finalidade: 'atendimento_solicitado',
      criadaEmMs: agora,
      validaAteEmMs: agora + 300000,
      sessaoCanalId,
      conteudo: {
        tipo: 'texto',
        texto:
          '*Seu pedido foi finalizado e encaminhado para produção!* A comanda já foi enviada à cozinha.\n\nQuer mais alguma coisa? Pode continuar por aqui. Acréscimos e correções serão conferidos pela equipe separadamente.',
      },
    });
    return correlacao;
  }
}
export function criarControleProducaoPedidos(
  banco: DatabaseSync,
  serializar: <T>(operacao: () => Promise<T>) => Promise<T>,
): ControleProducaoPedido {
  const producao = new ProducaoPedidosSqlite(banco);
  producao.preparar();
  return {
    reservarImpressaoPedido: (...entrada) =>
      serializar(() => Promise.resolve(producao.reservar(...entrada))),
    concluirImpressaoPedido: (...entrada) =>
      serializar(async () => {
        banco.exec('BEGIN IMMEDIATE');
        try {
          const correlacao = await producao.concluir(...entrada);
          banco.exec('COMMIT');
          return correlacao;
        } catch (erro) {
          reverterTransacaoSqlite(banco);
          throw erro;
        }
      }),
  };
}

function movimentoImpressao(registro: RegistroImpressaoPedido) {
  return {
    acao: 'imprimir' as const,
    origem: registro.automatica ? ('automacao_local' as const) : ('operador_local' as const),
    motivo: registro.automatica
      ? 'Impressão automática autorizada pela loja e aceita pelo Windows.'
      : 'Impressão aceita pelo Windows; enviado para produção.',
  };
}
