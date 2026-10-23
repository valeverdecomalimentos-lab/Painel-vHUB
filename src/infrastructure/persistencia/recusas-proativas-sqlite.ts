import type { DatabaseSync } from 'node:sqlite';
import type { RecusaProativaRecebida } from '@contracts/recusa-proativa';
export function registrarRecusaProativa(
  banco: DatabaseSync,
  entrada: RecusaProativaRecebida,
): void {
  banco
    .prepare(
      `INSERT INTO preferencias_atendimento (loja_id,contato_id,escopo,registrada_em_ms)
    VALUES (?,?,?,?) ON CONFLICT(loja_id,contato_id,escopo)
    DO UPDATE SET registrada_em_ms=MAX(registrada_em_ms,excluded.registrada_em_ms)`,
    )
    .run(entrada.lojaId, entrada.contatoId, entrada.escopo, entrada.emMs);
}
