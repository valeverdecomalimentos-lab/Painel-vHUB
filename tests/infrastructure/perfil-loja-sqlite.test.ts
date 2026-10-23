import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';

async function comBanco(acao: (caminho: string) => Promise<void>): Promise<void> {
  const pasta = await mkdtemp(join(tmpdir(), 'vhub-perfil-'));
  try {
    await acao(join(pasta, 'atendimento.sqlite'));
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}
describe('perfil persistido por loja', () => {
  it('lê perfil anterior sem impressora como diálogo sem regravar JSON ou auditar leitura', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      const { impressoraNome: _nome, ...antigo } = criarPerfilLoja('Anterior');
      const bruto = JSON.stringify(antigo);
      const leitor = new DatabaseSync(caminho);
      try {
        leitor.prepare('INSERT INTO perfis_loja VALUES (?,?)').run('a', bruto);
        expect((await p.obterPerfilLoja('a')).impressoraNome).toBeNull();
        expect(
          leitor.prepare('SELECT perfil_json FROM perfis_loja WHERE loja_id=?').get('a'),
        ).toEqual({ perfil_json: bruto });
        expect(leitor.prepare('SELECT COUNT(*) AS n FROM auditoria_perfis_loja').get()).toEqual({
          n: 0,
        });
      } finally {
        leitor.close();
        p.fechar();
      }
    }));
  it('normaliza controles somente no nome derivado sem regravar menu antigo', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      try {
        await p.salvarConfiguracao('a', { menu: { nomeLoja: 'Loja\tAntiga' } });
        expect((await p.obterPerfilLoja('a')).nomeLoja).toBe('Loja Antiga');
        expect(await p.executar((t) => t.obterConfiguracao('a'))).toMatchObject({
          ok: true,
          value: { menu: { nomeLoja: 'Loja\tAntiga' } },
        });
      } finally {
        p.fechar();
      }
    }));
  it('recusa legenda incompatível com imagem mantida por gravação parcial', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      const imagem = {
        arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
        nomeArquivo: 'cardapio.png',
      };
      try {
        const configuracao = {
          menu: { nomeLoja: 'Loja' },
          cardapioImagem: imagem,
          cardapioTexto: 'Bom dia!',
        };
        await p.salvarConfiguracao('a', configuracao);
        await expect(
          p.salvarConfiguracao('a', {
            menu: { nomeLoja: 'Loja' },
            cardapioTexto: 'x'.repeat(1024),
            publicacaoCardapio: {
              data: '2026-10-11',
              opcoesPedidos: '',
              pratos: [
                {
                  id: 'prato',
                  nome: 'Prato',
                  publicado: true,
                  acompanhamentos: [],
                  incluiGuarnicao: false,
                  opcoesGuarnicao: [],
                  opcoesSalada: ['Verde'],
                },
              ],
            },
          }),
        ).rejects.toThrow();
        expect(await p.executar((t) => t.obterConfiguracao('a'))).toMatchObject({
          ok: true,
          value: configuracao,
        });
      } finally {
        p.fechar();
      }
    }));
  it('deriva nome antigo sem gravar perfil ou habilitar atendimento', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      try {
        await p.salvarConfiguracao('antiga', { menu: { nomeLoja: 'Nome anterior' } });
        expect((await p.obterPerfilLoja('antiga')).nomeLoja).toBe('Nome anterior');
        await p.salvarPerfilLoja('nova', criarPerfilLoja('Loja nova'));
        expect(await p.executar((t) => t.obterConfiguracao('nova'))).toMatchObject({
          ok: true,
          value: undefined,
        });
        const leitura = new DatabaseSync(caminho, { readOnly: true });
        try {
          expect(leitura.prepare('SELECT COUNT(*) AS n FROM perfis_loja').get()).toEqual({ n: 1 });
        } finally {
          leitura.close();
        }
      } finally {
        p.fechar();
      }
    }));
  it('reabre identidade, logo e aparência sem misturar lojas; espelha nome do menu nos dois sentidos', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      await p.salvarConfiguracao('a', {
        menu: { nomeLoja: 'Antes', saudacao: 'Oi!' },
        cardapioTexto: 'Texto preservado',
      });
      const perfil = {
        ...criarPerfilLoja('Minha loja'),
        telefone: '11999999999',
        endereco: 'Rua Teste',
        paleta: 'verde' as const,
        impressoraNome: 'FILA_SINTETICA',
        logo: { arquivoId: '123e4567-e89b-12d3-a456-426614174000.png', nomeArquivo: 'logo.png' },
      };
      await p.salvarPerfilLoja('a', perfil);
      expect(await p.executar((t) => t.obterConfiguracao('a'))).toMatchObject({
        ok: true,
        value: {
          menu: { nomeLoja: 'Minha loja', saudacao: 'Oi!' },
          cardapioTexto: 'Texto preservado',
        },
      });
      await p.salvarConfiguracao('a', { menu: { nomeLoja: 'Nome do menu' } });
      p.fechar();
      const reaberta = new PersistenciaAtendimentoSqlite(caminho);
      try {
        expect(await reaberta.obterPerfilLoja('a')).toEqual({
          ...perfil,
          nomeLoja: 'Nome do menu',
        });
        expect(await reaberta.obterPerfilLoja('b')).toEqual(criarPerfilLoja());
        const leitura = new DatabaseSync(caminho, { readOnly: true });
        try {
          const auditorias = leitura.prepare('SELECT campos_json FROM auditoria_perfis_loja').all();
          expect(JSON.stringify(auditorias)).toContain('telefone');
          expect(JSON.stringify(auditorias)).not.toContain('11999999999');
          expect(leitura.prepare('SELECT COUNT(*) AS n FROM outbox_atendimento').get()).toEqual({
            n: 0,
          });
        } finally {
          leitura.close();
        }
      } finally {
        reaberta.fechar();
      }
    }));
  it('falha de auditoria reverte perfil e nome do menu no mesmo commit', async () =>
    comBanco(async (caminho) => {
      const p = new PersistenciaAtendimentoSqlite(caminho);
      try {
        await p.salvarConfiguracao('a', { menu: { nomeLoja: 'Anterior' } });
        const operador = new DatabaseSync(caminho);
        operador.exec(
          "CREATE TRIGGER falha_perfil BEFORE INSERT ON auditoria_perfis_loja BEGIN SELECT RAISE(ABORT, 'falha teste'); END",
        );
        operador.close();
        await expect(p.salvarPerfilLoja('a', criarPerfilLoja('Não aplicado'))).rejects.toThrow();
        expect((await p.obterPerfilLoja('a')).nomeLoja).toBe('Anterior');
        expect(await p.executar((t) => t.obterConfiguracao('a'))).toMatchObject({
          ok: true,
          value: { menu: { nomeLoja: 'Anterior' } },
        });
      } finally {
        p.fechar();
      }
    }));
});
