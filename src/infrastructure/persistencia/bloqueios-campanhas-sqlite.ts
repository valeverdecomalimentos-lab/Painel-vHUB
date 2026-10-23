import type { DatabaseSync } from 'node:sqlite';
export function obterBloqueiosCampanhas(
  banco: DatabaseSync,
  loja: string,
): ReadonlyMap<string, string> {
  const linhas = banco
    .prepare(
      `SELECT CASE WHEN t.telefone IS NULL AND b.contato_id LIKE '%@lid' THEN '*' ELSE COALESCE(t.telefone,b.contato_id) END AS telefone,b.motivo FROM (
    SELECT contato_id,'Preferência: não receber divulgações' AS motivo FROM preferencias_atendimento
    WHERE loja_id=? AND escopo IN ('divulgacao_promocional','promocoes_automaticas','todas_proativas')
    UNION ALL SELECT contato_id,'Em atendimento humano' AS motivo FROM conversas_atendimento
    WHERE loja_id=? AND estado IN ('aguardando_humano','humana','suprimida')
    UNION ALL SELECT contato_id,'Em atendimento humano' AS motivo FROM pausas_humanas_atendimento
    WHERE loja_id=? AND ate_em_ms>?
    UNION ALL SELECT c.contato_id,'Mensagem do cliente aguardando processamento' AS motivo
    FROM chegadas_atendimento c LEFT JOIN marcos_entradas_processadas m
    ON m.loja_id=c.loja_id AND m.contato_id=c.contato_id
    WHERE c.loja_id=? AND c.sequencia>COALESCE(m.sequencia,0)
  ) b LEFT JOIN telefones_contatos_atendimento t ON t.loja_id=? AND t.contato_id=b.contato_id`,
    )
    .all(loja, loja, loja, Date.now(), loja, loja) as { telefone: string; motivo: string }[];
  return new Map(
    linhas.map((l) => [
      l.telefone,
      l.telefone === '*'
        ? 'Há contato com preferência ou mensagem aguardando identificação do telefone. Confira o atendimento.'
        : l.motivo,
    ]),
  );
}
