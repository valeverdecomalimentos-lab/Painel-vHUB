import type { DatabaseSync } from 'node:sqlite';
import type { MensagemSaidaAtendimento } from '@contracts/index';
import { validarMensagemSaida } from './transacao-atendimento-sqlite';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';

type LinhaSaida = Readonly<{
  contato_id: string;
  correlacao_origem: string;
  criada_em_ms: number;
  finalidade: string;
  idempotencia: string;
  loja_id: string;
  mensagem_json: string;
}>;
export function recuperarSaidasInterrompidas(banco: DatabaseSync): void {
  banco
    .prepare(
      "UPDATE outbox_atendimento SET estado = 'indeterminada', atualizada_em_ms = ? WHERE estado IN ('pendente', 'enviando')",
    )
    .run(Date.now());
}
export function reservarSaidaAtendimento(
  banco: DatabaseSync,
  lojaId: string,
  correlacao: string,
): MensagemSaidaAtendimento | undefined {
  const linha = banco
    .prepare(
      `SELECT idempotencia,loja_id,contato_id,correlacao_origem,finalidade,criada_em_ms,mensagem_json
    FROM outbox_atendimento WHERE loja_id=? AND correlacao_origem=? AND estado='pendente'
    ORDER BY criada_em_ms,idempotencia LIMIT 1`,
    )
    .get(lojaId, correlacao) as LinhaSaida | undefined;
  if (!linha) return undefined;
  const mensagem = validarMensagemSaida(linha.mensagem_json);
  validarConsistencia(linha, mensagem);
  if (!new CiclosAtendimentoSqlite(banco).saidaVigente(mensagem)) {
    banco
      .prepare(
        "UPDATE outbox_atendimento SET estado='substituida_humano',atualizada_em_ms=? WHERE idempotencia=? AND estado='pendente'",
      )
      .run(Date.now(), mensagem.idempotencia);
    return undefined;
  }
  const reserva = banco
    .prepare(
      `UPDATE outbox_atendimento SET estado='enviando',atualizada_em_ms=?
    WHERE idempotencia=? AND estado='pendente'`,
    )
    .run(Date.now(), mensagem.idempotencia);
  if (reserva.changes !== 1) throw new Error('A mensagem de saída não pôde ser reservada.');
  return mensagem;
}
function validarConsistencia(linha: LinhaSaida, mensagem: MensagemSaidaAtendimento): void {
  const consistente =
    linha.loja_id === mensagem.lojaId &&
    linha.correlacao_origem === mensagem.correlacaoOrigem &&
    linha.contato_id === mensagem.contatoId &&
    linha.idempotencia === mensagem.idempotencia &&
    linha.finalidade === mensagem.finalidade &&
    linha.criada_em_ms === mensagem.criadaEmMs;
  if (!consistente) throw new Error('Mensagem de saída local inconsistente.');
}
