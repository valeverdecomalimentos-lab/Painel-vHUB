import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CicloConexaoSqlite, reverterTransacaoSqlite } from '../persistencia/ciclo-conexao-sqlite';

interface LinhaCredencial {
  loja_id: string;
  sal_hex: string;
  hash_hex: string;
  revogada: number;
}

export class CredencialParceiroConsumerSqlite {
  private readonly banco: DatabaseSync;
  private readonly ciclo: CicloConexaoSqlite;

  constructor(caminhoBanco: string) {
    this.banco = new DatabaseSync(caminhoBanco);
    this.ciclo = new CicloConexaoSqlite(this.banco);
    try {
      this.banco.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000');
      this.banco.exec(`CREATE TABLE IF NOT EXISTS credenciais_parceiro_consumer (
        loja_id TEXT PRIMARY KEY, identificador TEXT NOT NULL UNIQUE,
        sal_hex TEXT NOT NULL, hash_hex TEXT NOT NULL,
        revogada INTEGER NOT NULL DEFAULT 0, emitida_em_ms INTEGER NOT NULL
      )`);
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  emitir(lojaId: string): Promise<{ token: string }> {
    return this.emitirInterno(lojaId, false);
  }

  emitirSeAusente(lojaId: string): Promise<{ token: string }> {
    return this.emitirInterno(lojaId, true);
  }

  private emitirInterno(lojaId: string, somenteSeAusente: boolean): Promise<{ token: string }> {
    return this.ciclo.executar(() => {
      validarLoja(lojaId);
      const identificador = randomBytes(16).toString('hex');
      const segredo = randomBytes(32).toString('hex');
      const sal = randomBytes(32).toString('hex');
      const token = `${identificador}.${segredo}`;
      const hash = calcularHash(sal, token);
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        if (somenteSeAusente) {
          const existente = this.banco
            .prepare('SELECT revogada FROM credenciais_parceiro_consumer WHERE loja_id=?')
            .get(lojaId) as { revogada: number } | undefined;
          if (existente?.revogada === 0)
            throw new Error('Já existe um token ativo para esta loja.');
        }
        this.banco
          .prepare(
            `INSERT INTO credenciais_parceiro_consumer
          (loja_id,identificador,sal_hex,hash_hex,revogada,emitida_em_ms)
          VALUES (?,?,?,?,0,?) ON CONFLICT(loja_id) DO UPDATE SET
          identificador=excluded.identificador,sal_hex=excluded.sal_hex,
          hash_hex=excluded.hash_hex,revogada=0,emitida_em_ms=excluded.emitida_em_ms`,
          )
          .run(lojaId, identificador, sal, hash, Date.now());
        this.banco.exec('COMMIT');
        return Promise.resolve({ token });
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }

  resolver(token: string): Promise<string | null> {
    return this.ciclo.executar(() => {
      if (typeof token !== 'string' || !/^[0-9a-f]{32}\.[0-9a-f]{64}$/u.test(token))
        return Promise.resolve(null);
      const identificador = token.slice(0, 32);
      const linha = this.banco
        .prepare(
          `SELECT loja_id,sal_hex,hash_hex,revogada
        FROM credenciais_parceiro_consumer WHERE identificador=?`,
        )
        .get(identificador) as LinhaCredencial | undefined;
      if (linha?.revogada !== 0) return Promise.resolve(null);
      const recebido = Buffer.from(calcularHash(linha.sal_hex, token), 'hex');
      const esperado = Buffer.from(linha.hash_hex, 'hex');
      if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado))
        return Promise.resolve(null);
      return Promise.resolve(linha.loja_id);
    });
  }

  revogar(lojaId: string): Promise<void> {
    return this.ciclo.executar(() => {
      validarLoja(lojaId);
      this.banco
        .prepare('UPDATE credenciais_parceiro_consumer SET revogada=1 WHERE loja_id=?')
        .run(lojaId);
      return Promise.resolve();
    });
  }

  estado(lojaId: string): Promise<{ configurada: boolean; revogada: boolean }> {
    return this.ciclo.executar(() => {
      validarLoja(lojaId);
      const linha = this.banco
        .prepare('SELECT revogada FROM credenciais_parceiro_consumer WHERE loja_id=?')
        .get(lojaId) as { revogada: number } | undefined;
      return Promise.resolve({ configurada: linha !== undefined, revogada: linha?.revogada === 1 });
    });
  }

  encerrar(): Promise<void> {
    return this.ciclo.encerrar();
  }
}

function validarLoja(lojaId: string): void {
  if (typeof lojaId !== 'string' || lojaId.length < 1 || lojaId.length > 128)
    throw new Error('Identificador da loja inválido.');
}

function calcularHash(sal: string, token: string): string {
  return createHash('sha256').update(sal, 'utf8').update(token, 'utf8').digest('hex');
}
