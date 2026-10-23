import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { CampanhaPersistida, RepositorioCampanhas } from '@contracts/fila-campanhas';
import type { ReferenciaCampanha } from '@contracts/campanhas';

const instante = z.number().int().nonnegative();
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const schema = z
  .object({
    operacao: z
      .object({
        id: z.uuid(),
        intervaloMs: z.number().int().min(100).max(120_000),
        versao: z.number().int().positive(),
        estado: z.enum(['rascunho', 'pronta', 'em_execucao', 'pausada', 'cancelada', 'concluida']),
        destinatarios: z.array(z.object({ contatoId: z.string(), incluido: z.boolean() }).strict()),
        autorizacaoTeste: z
          .object({
            id: z.string(),
            telefone: z.string(),
            hashConteudo: hash,
            hashSelecao: hash,
            expiraEmMs: instante,
          })
          .strict()
          .optional(),
      })
      .strict(),
    lojaId: z.string().min(1),
    nomeLoja: z.string(),
    titulo: z.string(),
    mensagem: z.string(),
    arquivoId: z.string().optional(),
    telefoneTeste: z.string(),
    snapshotId: z.number().int().positive(),
    snapshotChecksum: hash,
    hashConteudo: hash,
    hashSelecao: hash,
    criadaEmMs: instante,
    atualizadaEmMs: instante,
    expiraEmMs: instante.nullable(),
    testeEstado: z.enum(['pendente', 'enviando', 'aceito', 'falha', 'indeterminado']),
    sessaoId: z.string().nullable(),
    aprovacao: z.object({ operador: z.string(), emMs: instante }).strict().optional(),
    aviso: z.string().nullable(),
    itens: z.array(
      z
        .object({
          clienteId: z.number().int().positive(),
          nome: z.string(),
          telefone: z.string().regex(/^55\d{11}$/u),
          estado: z.enum([
            'pendente',
            'enviando',
            'aceito',
            'falha',
            'indeterminado',
            'bloqueado',
            'cancelado',
          ]),
          motivo: z.string().optional(),
          identificadorExterno: z.string().optional(),
        })
        .strict(),
    ),
  })
  .strict();

export class RepositorioCampanhasSqlite implements RepositorioCampanhas {
  private readonly banco: DatabaseSync;
  constructor(caminho: string) {
    this.banco = new DatabaseSync(caminho);
    try {
      this.preparar();
      this.recuperarInterrompidas();
      this.aplicarRetencao();
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }
  listar(lojaId: string): readonly CampanhaPersistida[] {
    const linhas = this.banco
      .prepare(
        `SELECT dados_json FROM campanhas WHERE loja_id=? ORDER BY
        CASE json_extract(dados_json,'$.operacao.estado') WHEN 'em_execucao' THEN 0 WHEN 'pausada' THEN 1 WHEN 'pronta' THEN 2 ELSE 3 END,
        atualizada_em_ms DESC LIMIT 30`,
      )
      .all(lojaId) as { dados_json: string }[];
    return linhas.map((l) => lerCampanha(l.dados_json));
  }
  obter(lojaId: string, id: string): CampanhaPersistida {
    const linha = this.banco
      .prepare('SELECT dados_json FROM campanhas WHERE loja_id=? AND id=?')
      .get(lojaId, id) as { dados_json: string } | undefined;
    if (!linha) throw new Error('Campanha não encontrada nesta loja.');
    return lerCampanha(linha.dados_json);
  }
  emExecucao(lojaId: string, agoraMs?: number): CampanhaPersistida | undefined {
    const linha = this.banco
      .prepare(
        `SELECT dados_json FROM campanhas WHERE loja_id=?
      AND json_extract(dados_json,'$.operacao.estado')='em_execucao'
      AND (? IS NULL OR atualizada_em_ms+json_extract(dados_json,'$.operacao.intervaloMs')<=?) LIMIT 1`,
      )
      .get(lojaId, agoraMs ?? null, agoraMs ?? null) as { dados_json: string } | undefined;
    return linha ? lerCampanha(linha.dados_json) : undefined;
  }
  inserir(campanha: CampanhaPersistida): void {
    schema.parse(campanha);
    this.transacao(() => {
      this.banco
        .prepare(
          'INSERT INTO campanhas (id,loja_id,versao,atualizada_em_ms,dados_json) VALUES (?,?,?,?,?)',
        )
        .run(
          campanha.operacao.id,
          campanha.lojaId,
          campanha.operacao.versao,
          campanha.atualizadaEmMs,
          JSON.stringify(campanha),
        );
      this.auditar(campanha);
    });
  }
  salvar(campanha: CampanhaPersistida, anterior: ReferenciaCampanha): void {
    schema.parse(campanha);
    if (campanha.operacao.id !== anterior.id || campanha.operacao.versao !== anterior.versao + 1)
      throw new Error('Revisão de campanha inválida.');
    this.transacao(() => {
      const alteracao = this.banco
        .prepare(
          'UPDATE campanhas SET versao=?,atualizada_em_ms=?,dados_json=? WHERE id=? AND loja_id=? AND versao=?',
        )
        .run(
          campanha.operacao.versao,
          campanha.atualizadaEmMs,
          JSON.stringify(campanha),
          anterior.id,
          campanha.lojaId,
          anterior.versao,
        );
      if (alteracao.changes !== 1)
        throw new Error('A campanha mudou. Atualize antes de continuar.');
      this.auditar(campanha);
    });
  }
  fechar(): void {
    this.banco.close();
  }
  private preparar(): void {
    this.banco.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON');
    this.banco.exec('CREATE TABLE IF NOT EXISTS migrations_campanhas (versao INTEGER PRIMARY KEY)');
    const versao = this.banco
      .prepare('SELECT MAX(versao) AS versao FROM migrations_campanhas')
      .get() as { versao: number | null };
    if (versao.versao !== null && versao.versao !== 1)
      throw new Error('Schema de campanhas incompatível.');
    this.banco
      .exec(`CREATE TABLE IF NOT EXISTS campanhas (id TEXT PRIMARY KEY,loja_id TEXT NOT NULL,versao INTEGER NOT NULL,atualizada_em_ms INTEGER NOT NULL,dados_json TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS campanhas_loja_idx ON campanhas(loja_id,atualizada_em_ms);
      CREATE TABLE IF NOT EXISTS auditoria_campanhas (id INTEGER PRIMARY KEY,campanha_id TEXT NOT NULL,loja_id TEXT NOT NULL,versao INTEGER NOT NULL,em_ms INTEGER NOT NULL,estado TEXT NOT NULL,operador TEXT,contagens_json TEXT NOT NULL);`);
    this.banco.prepare('INSERT OR IGNORE INTO migrations_campanhas VALUES(1)').run();
  }
  private recuperarInterrompidas(): void {
    const linhas = this.banco.prepare('SELECT dados_json FROM campanhas').all() as {
      dados_json: string;
    }[];
    for (const linha of linhas) {
      const c = lerCampanha(linha.dados_json);
      if (
        c.operacao.estado !== 'em_execucao' &&
        c.testeEstado !== 'enviando' &&
        !c.itens.some((i) => i.estado === 'enviando')
      )
        continue;
      this.salvar(
        {
          ...c,
          operacao: {
            ...c.operacao,
            versao: c.operacao.versao + 1,
            estado: c.operacao.estado === 'em_execucao' ? 'pausada' : c.operacao.estado,
          },
          testeEstado: c.testeEstado === 'enviando' ? 'indeterminado' : c.testeEstado,
          itens: c.itens.map((i) =>
            i.estado === 'enviando'
              ? {
                  ...i,
                  estado: 'indeterminado',
                  motivo: 'Aplicativo interrompido durante o envio.',
                }
              : i,
          ),
          sessaoId: null,
          atualizadaEmMs: Date.now(),
          aviso:
            'Operação interrompida. Confira os resultados antes de retomar; indeterminados não serão reenviados.',
        },
        c.operacao,
      );
    }
  }
  private auditar(c: CampanhaPersistida): void {
    const contagens: Record<string, number> = {};
    for (const i of c.itens) contagens[i.estado] = (contagens[i.estado] ?? 0) + 1;
    this.banco
      .prepare(
        'INSERT INTO auditoria_campanhas (campanha_id,loja_id,versao,em_ms,estado,operador,contagens_json) VALUES(?,?,?,?,?,?,?)',
      )
      .run(
        c.operacao.id,
        c.lojaId,
        c.operacao.versao,
        c.atualizadaEmMs,
        c.operacao.estado,
        c.aprovacao?.operador ?? null,
        JSON.stringify(contagens),
      );
  }
  private transacao(acao: () => void): void {
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      acao();
      this.banco.exec('COMMIT');
    } catch (erro) {
      this.banco.exec('ROLLBACK');
      throw erro;
    }
  }
  private aplicarRetencao(): void {
    const dia = 86_400_000;
    this.transacao(() => {
      this.banco
        .prepare("DELETE FROM campanhas WHERE json_extract(dados_json,'$.criadaEmMs')<?")
        .run(Date.now() - 180 * dia);
      this.banco
        .prepare('DELETE FROM auditoria_campanhas WHERE em_ms<?')
        .run(Date.now() - 365 * dia);
    });
  }
}
function lerCampanha(json: string): CampanhaPersistida {
  // JSON omite propriedades undefined; o schema confere todos os campos persistidos.
  return schema.parse(JSON.parse(json)) as CampanhaPersistida;
}
