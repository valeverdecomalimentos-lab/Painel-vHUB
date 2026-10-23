import type { DatabaseSync } from 'node:sqlite';
export class IdentidadesContatosSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS telefones_contatos_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, telefone TEXT NOT NULL,
      observado_em_ms INTEGER NOT NULL, PRIMARY KEY(loja_id,contato_id))`);
  }
  salvar(loja: string, contato: string, telefone: string, agora: number): void {
    if (
      !loja.trim() ||
      loja.length > 160 ||
      !/^(?:\d{8,15}|\d{1,20}@lid)$/.test(contato) ||
      !/^\d{8,15}$/.test(telefone) ||
      !Number.isSafeInteger(agora) ||
      agora < 0
    )
      throw new Error('Associação de telefone inválida.');
    if (/^\d{8,15}$/.test(contato) && contato !== telefone) throw new Error('Telefone divergente.');
    this.banco
      .prepare(
        `INSERT INTO telefones_contatos_atendimento VALUES (?,?,?,?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET telefone=excluded.telefone,observado_em_ms=excluded.observado_em_ms
      WHERE observado_em_ms <= excluded.observado_em_ms`,
      )
      .run(loja, contato, telefone, agora);
  }
  obter(loja: string, contato: string): string | null {
    const linha = this.banco
      .prepare(
        'SELECT telefone FROM telefones_contatos_atendimento WHERE loja_id=? AND contato_id=?',
      )
      .get(loja, contato) as { telefone: string } | undefined;
    const telefone = linha?.telefone ?? (/^\d{8,15}$/.test(contato) ? contato : null);
    if (telefone !== null && !/^\d{8,15}$/.test(telefone))
      throw new Error('Telefone persistido inválido.');
    return telefone;
  }
  aplicarRetencao(limite: number): void {
    this.banco
      .prepare(
        `DELETE FROM telefones_contatos_atendimento WHERE observado_em_ms < ?
        AND NOT EXISTS (SELECT 1 FROM preferencias_atendimento p WHERE
        p.loja_id=telefones_contatos_atendimento.loja_id AND p.contato_id=telefones_contatos_atendimento.contato_id)`,
      )
      .run(limite);
  }
}
