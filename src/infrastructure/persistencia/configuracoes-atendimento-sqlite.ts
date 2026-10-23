import type { DatabaseSync } from 'node:sqlite';
import type { ConfiguracaoAtendimentoLoja } from '@contracts/index';
import { validarConfiguracaoAtendimento } from './transacao-atendimento-sqlite';
export function gravarConfiguracaoAtendimento(
  banco: DatabaseSync,
  lojaId: string,
  configuracao: ConfiguracaoAtendimentoLoja,
): void {
  const linhaAtual = banco
    .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id = ?')
    .get(lojaId) as { configuracao_json: string } | undefined;
  const configuracaoAtual =
    linhaAtual === undefined
      ? undefined
      : validarConfiguracaoAtendimento(JSON.parse(linhaAtual.configuracao_json));
  const configuracaoCompleta = validarConfiguracaoAtendimento({
    ...configuracaoAtual,
    ...configuracao,
    menu: { ...configuracaoAtual?.menu, ...configuracao.menu },
  });
  banco
    .prepare(
      `INSERT INTO configuracoes_atendimento (loja_id, configuracao_json)
         VALUES (?, ?)
         ON CONFLICT(loja_id) DO UPDATE SET configuracao_json = excluded.configuracao_json`,
    )
    .run(lojaId, JSON.stringify(configuracaoCompleta));
}
