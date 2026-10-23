import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { RepositorioCampanhasSqlite } from './repositorio-campanhas-sqlite';
import { prepararCampanha } from '@application/campanhas/preparar-campanha';
import { cenarioCampanhas, entradaCampanhaTeste } from '../../../tests/fakes/campanhas-em-memoria';
const diretorios: string[] = [];
afterEach(async () => {
  await Promise.all(diretorios.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});
async function cenario() {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-campanhas-'));
  diretorios.push(diretorio);
  const caminho = join(diretorio, 'campanhas.sqlite');
  const c = cenarioCampanhas();
  const campanha = prepararCampanha(c.d, await c.d.fonte('loja-a'), 'loja-a', entradaCampanhaTeste);
  return { caminho, campanha, repositorio: new RepositorioCampanhasSqlite(caminho) };
}
describe('Outbox de campanhas SQLite', () => {
  it('consulta operacional encontra campanha ativa antiga além do limite visual', async () => {
    const { campanha: c, repositorio: r } = await cenario();
    try {
      r.inserir({ ...c, operacao: { ...c.operacao, estado: 'em_execucao' } });
      for (let i = 0; i < 35; i += 1)
        r.inserir({
          ...c,
          operacao: { ...c.operacao, id: randomUUID() },
          atualizadaEmMs: c.atualizadaEmMs + i + 1,
        });
      expect(r.emExecucao('loja-a')?.operacao.id).toBe(c.operacao.id);
      expect(r.listar('loja-a')[0]?.operacao.id).toBe(c.operacao.id);
      expect(r.emExecucao('loja-a', c.atualizadaEmMs)).toBeUndefined();
    } finally {
      r.fechar();
    }
  });
  it('aplica 180 dias ao conteúdo e 365 dias à auditoria sem contatos ou texto', async () => {
    const { campanha: c, repositorio: r, caminho } = await cenario();
    const antiga = Date.now() - 181 * 86400_000;
    r.inserir({ ...c, criadaEmMs: antiga, atualizadaEmMs: antiga });
    r.fechar();
    const reaberta = new RepositorioCampanhasSqlite(caminho);
    try {
      expect(reaberta.listar('loja-a')).toEqual([]);
    } finally {
      reaberta.fechar();
    }
    const leitura = new DatabaseSync(caminho);
    try {
      const auditoria = leitura.prepare('SELECT * FROM auditoria_campanhas').all();
      expect(auditoria).toHaveLength(1);
      expect(JSON.stringify(auditoria)).not.toContain('Cliente Sintético');
      expect(JSON.stringify(auditoria)).not.toContain('5511999999901');
    } finally {
      leitura.close();
    }
  });
  it('persiste a seleção e rejeita revisão concorrente e outra loja', async () => {
    const { campanha: c, repositorio: r } = await cenario();
    try {
      r.inserir(c);
      expect(r.obter('loja-a', c.operacao.id).itens).toHaveLength(2);
      expect(() => r.obter('loja-b', c.operacao.id)).toThrow();
      expect(r.listar('loja-b')).toEqual([]);
      const alterada = {
        ...c,
        operacao: { ...c.operacao, versao: c.operacao.versao + 1, estado: 'cancelada' as const },
      };
      r.salvar(alterada, c.operacao);
      expect(() => {
        r.salvar(alterada, c.operacao);
      }).toThrow('mudou');
      expect(r.obter('loja-a', c.operacao.id).operacao.estado).toBe('cancelada');
    } finally {
      r.fechar();
    }
  });
  it('reinício pausa execução e isola o envio interrompido sem retentar', async () => {
    const { campanha: c, repositorio: r, caminho } = await cenario();
    r.inserir(c);
    r.salvar(
      {
        ...c,
        operacao: { ...c.operacao, estado: 'em_execucao', versao: c.operacao.versao + 1 },
        itens: c.itens.map((i, n) => (n === 0 ? { ...i, estado: 'enviando' } : i)),
        sessaoId: 'antiga',
      },
      c.operacao,
    );
    r.fechar();
    const reaberta = new RepositorioCampanhasSqlite(caminho);
    try {
      const atual = reaberta.obter('loja-a', c.operacao.id);
      expect(atual.operacao.estado).toBe('pausada');
      expect(atual.sessaoId).toBeNull();
      expect(atual.itens.map((i) => i.estado)).toEqual(['indeterminado', 'pendente']);
    } finally {
      reaberta.fechar();
    }
  });
  it('reinício não transforma um teste interrompido em autorização', async () => {
    const { campanha: c, repositorio: r, caminho } = await cenario();
    r.inserir({ ...c, testeEstado: 'enviando' });
    r.fechar();
    const reaberta = new RepositorioCampanhasSqlite(caminho);
    try {
      const atual = reaberta.obter('loja-a', c.operacao.id);
      expect(atual.testeEstado).toBe('indeterminado');
      expect(atual.operacao.autorizacaoTeste).toBeUndefined();
    } finally {
      reaberta.fechar();
    }
  });
});
