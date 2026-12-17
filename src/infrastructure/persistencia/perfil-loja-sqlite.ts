import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { criarPerfilLoja, validarPerfilLoja, type PerfilLoja } from '@contracts/perfil-loja';
import { validarConfiguracaoAtendimento } from './transacao-atendimento-sqlite';

export class PerfilLojaSqlite {
  constructor(private readonly banco: DatabaseSync) {
    banco.exec(`CREATE TABLE IF NOT EXISTS perfis_loja (loja_id TEXT PRIMARY KEY, perfil_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS auditoria_perfis_loja (id TEXT PRIMARY KEY, loja_id TEXT NOT NULL,
      alterada_em_ms INTEGER NOT NULL, campos_json TEXT NOT NULL)`);
  }
  obter(lojaId: string): PerfilLoja {
    validarLoja(lojaId);
    const linha = this.banco
      .prepare('SELECT perfil_json FROM perfis_loja WHERE loja_id = ?')
      .get(lojaId) as { perfil_json: string } | undefined;
    if (linha) return validarPerfilLoja(JSON.parse(linha.perfil_json));
    const configuracao = this.lerAtendimento(lojaId);
    const nome = configuracao?.menu.nomeLoja ?? 'vHUB';
    const nomeExibido = Array.from(nome, (c) => (c.charCodeAt(0) < 32 ? ' ' : c))
      .join('')
      .trim();
    return criarPerfilLoja(nomeExibido || 'vHUB');
  }
  salvar(lojaId: string, entrada: PerfilLoja): void {
    validarLoja(lojaId);
    const perfil = validarPerfilLoja(entrada);
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      const anterior = this.obter(lojaId);
      const atendimento = this.lerAtendimento(lojaId);
      this.gravar(lojaId, perfil);
      this.auditar(lojaId, anterior, perfil);
      if (atendimento)
        this.banco
          .prepare('UPDATE configuracoes_atendimento SET configuracao_json = ? WHERE loja_id = ?')
          .run(
            JSON.stringify({
              ...atendimento,
              menu: { ...atendimento.menu, nomeLoja: perfil.nomeLoja },
            }),
            lojaId,
          );
      this.banco.exec('COMMIT');
    } catch (erro) {
      reverterTransacaoSqlite(this.banco);
      throw erro;
    }
  }
  atualizarNomeExistente(lojaId: string, nomeLoja: string): void {
    if (!this.banco.prepare('SELECT 1 FROM perfis_loja WHERE loja_id = ?').get(lojaId)) return;
    const anterior = this.obter(lojaId);
    const perfil = validarPerfilLoja({ ...anterior, nomeLoja });
    this.gravar(lojaId, perfil);
    this.auditar(lojaId, anterior, perfil);
  }
  aplicarRetencao(limiteEmMs: number): void {
    this.banco
      .prepare('DELETE FROM auditoria_perfis_loja WHERE alterada_em_ms < ?')
      .run(limiteEmMs);
  }
  private lerAtendimento(lojaId: string) {
    const linha = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id = ?')
      .get(lojaId) as { configuracao_json: string } | undefined;
    return linha ? validarConfiguracaoAtendimento(JSON.parse(linha.configuracao_json)) : undefined;
  }
  private gravar(lojaId: string, perfil: PerfilLoja): void {
    this.banco
      .prepare(
        `INSERT INTO perfis_loja (loja_id, perfil_json) VALUES (?, ?)
      ON CONFLICT(loja_id) DO UPDATE SET perfil_json = excluded.perfil_json`,
      )
      .run(lojaId, JSON.stringify(perfil));
  }
  private auditar(lojaId: string, anterior: PerfilLoja, novo: PerfilLoja): void {
    const campos = (Object.keys(novo) as (keyof PerfilLoja)[]).filter(
      (c) => JSON.stringify(anterior[c]) !== JSON.stringify(novo[c]),
    );
    if (campos.length)
      this.banco
        .prepare('INSERT INTO auditoria_perfis_loja VALUES (?, ?, ?, ?)')
        .run(randomUUID(), lojaId, Date.now(), JSON.stringify(campos));
  }
}
function validarLoja(lojaId: string): void {
  if (!lojaId.trim() || lojaId.length > 160) throw new Error('Loja inválida.');
}
