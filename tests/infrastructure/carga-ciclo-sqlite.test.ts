import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { CicloConexaoSqlite } from '@infrastructure/persistencia/ciclo-conexao-sqlite';

function percentil(amostras: number[], proporcao: number): number {
  const ordenadas = [...amostras].sort((a, b) => a - b);
  return ordenadas[Math.ceil(ordenadas.length * proporcao) - 1] ?? 0;
}

function registrarRelatorio(dados: Record<string, unknown>): void {
  if (process.env['VHUB_RELATORIO_CARGA'] !== '1') return;
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/carga-sqlite.json', JSON.stringify(dados, null, 2) + '\n');
}

describe('carga sintética do gravador SQLite', () => {
  it('drena lotes limitados sem concorrência, perda ou repetição após reabrir', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'vhub-carga-'));
    const caminho = join(pasta, 'carga.sqlite');
    const banco = new DatabaseSync(caminho);
    banco.exec('PRAGMA journal_mode = WAL');
    banco.exec('CREATE TABLE amostras (id INTEGER PRIMARY KEY, revisao INTEGER NOT NULL)');
    const inserir = banco.prepare('INSERT INTO amostras (id, revisao) VALUES (?, 1)');
    const ciclo = new CicloConexaoSqlite(banco, () => performance.now(), 64);
    const medidas = { espera: [] as number[], execucao: [] as number[] };
    const inicio = performance.now();
    const memoriaInicial = process.memoryUsage().heapUsed;
    const concorrencia = { atual: 0, maxima: 0, maiorFila: 0 };
    try {
      for (let lote = 0; lote < 24; lote += 1) {
        const operacoes = Array.from({ length: 64 }, (_, indice) => {
          const chegada = performance.now();
          return ciclo.executar(async () => {
            const comeco = performance.now();
            medidas.espera.push(comeco - chegada);
            concorrencia.atual += 1;
            concorrencia.maxima = Math.max(concorrencia.maxima, concorrencia.atual);
            banco.exec('BEGIN IMMEDIATE');
            inserir.run(lote * 64 + indice);
            banco.exec('COMMIT');
            await Promise.resolve();
            concorrencia.atual -= 1;
            medidas.execucao.push(performance.now() - comeco);
          });
        });
        concorrencia.maiorFila = Math.max(
          concorrencia.maiorFila,
          ciclo.estadoOperacoes().pendentes,
        );
        await Promise.all(operacoes);
      }
      await ciclo.encerrar();
      conferirCarga(caminho, ciclo);
      expect(concorrencia).toEqual({ atual: 0, maxima: 1, maiorFila: 64 });
      registrarRelatorio({
        instanteUtc: new Date().toISOString(),
        ambiente: { node: process.version, plataforma: process.platform, cpu: cpus()[0]?.model },
        carga: {
          lotes: 24,
          operacoesPorLote: 64,
          total: 1536,
          armazenamento: 'arquivo WAL temporário',
        },
        duracaoMs: performance.now() - inicio,
        variacaoHeapBytes: process.memoryUsage().heapUsed - memoriaInicial,
        esperaMs: { p50: percentil(medidas.espera, 0.5), p95: percentil(medidas.espera, 0.95) },
        execucaoMs: {
          p50: percentil(medidas.execucao, 0.5),
          p95: percentil(medidas.execucao, 0.95),
        },
        concorrencia,
        operacoes: ciclo.estadoOperacoes(),
      });
    } finally {
      await ciclo.encerrar();
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

function conferirCarga(caminho: string, ciclo: CicloConexaoSqlite): void {
  const reaberto = new DatabaseSync(caminho, { readOnly: true });
  try {
    expect(reaberto.prepare('SELECT COUNT(*) AS quantidade FROM amostras').get()).toEqual({
      quantidade: 1536,
    });
    expect(reaberto.prepare('SELECT SUM(revisao) AS revisoes FROM amostras').get()).toEqual({
      revisoes: 1536,
    });
    expect(ciclo.estadoOperacoes()).toMatchObject({
      aceitas: 1536,
      concluidas: 1536,
      falhas: 0,
      recusadas: 0,
      pendentes: 0,
      ativa: false,
      encerrada: true,
      comprometida: false,
    });
  } finally {
    reaberto.close();
  }
}
