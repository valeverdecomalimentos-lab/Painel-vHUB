import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CredencialParceiroConsumerSqlite } from './credencial-parceiro-consumer-sqlite';

describe('credencial do parceiro Consumer por loja', () => {
  it('emite uma única credencial ativa sob chamadas simultâneas', async () => {
    const credenciais = new CredencialParceiroConsumerSqlite(':memory:');
    try {
      const resultados = await Promise.allSettled([
        credenciais.emitirSeAusente('loja-1'),
        credenciais.emitirSeAusente('loja-1'),
      ]);
      const emitidos = resultados.filter((resultado) => resultado.status === 'fulfilled');
      expect(emitidos).toHaveLength(1);
      expect(resultados.filter((resultado) => resultado.status === 'rejected')).toHaveLength(1);
      const token = emitidos[0]?.status === 'fulfilled' ? emitidos[0].value.token : '';
      expect(await credenciais.resolver(token)).toBe('loja-1');
    } finally {
      await credenciais.encerrar();
    }
  });
  it('isola lojas, troca o token e recusa segredo alterado', async () => {
    const credenciais = new CredencialParceiroConsumerSqlite(':memory:');
    try {
      const primeiro = (await credenciais.emitir('loja-1')).token;
      const outraLoja = (await credenciais.emitir('loja-2')).token;
      expect(await credenciais.resolver(primeiro)).toBe('loja-1');
      expect(await credenciais.resolver(outraLoja)).toBe('loja-2');

      const segredoAlterado = `${primeiro.slice(0, 33)}${primeiro[33] === '0' ? '1' : '0'}${primeiro.slice(34)}`;
      expect(await credenciais.resolver(segredoAlterado)).toBeNull();
      expect(await credenciais.resolver('token-invalido')).toBeNull();

      const novo = (await credenciais.emitir('loja-1')).token;
      expect(novo).not.toBe(primeiro);
      expect(await credenciais.resolver(primeiro)).toBeNull();
      expect(await credenciais.resolver(novo)).toBe('loja-1');
      expect(await credenciais.resolver(outraLoja)).toBe('loja-2');
    } finally {
      await credenciais.encerrar();
    }
  });

  it('mantém revogação depois de reabrir sem afetar outra loja', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'vhub-credencial-parceiro-'));
    const caminho = join(pasta, 'credenciais.sqlite');
    try {
      const inicial = new CredencialParceiroConsumerSqlite(caminho);
      const revogado = (await inicial.emitir('loja-1')).token;
      const valido = (await inicial.emitir('loja-2')).token;
      await inicial.revogar('loja-1');
      expect(await inicial.estado('loja-1')).toEqual({ configurada: true, revogada: true });
      await inicial.encerrar();

      const reaberto = new CredencialParceiroConsumerSqlite(caminho);
      try {
        expect(await reaberto.resolver(revogado)).toBeNull();
        expect(await reaberto.resolver(valido)).toBe('loja-2');
        expect(await reaberto.estado('loja-1')).toEqual({ configurada: true, revogada: true });
        expect(await reaberto.estado('loja-2')).toEqual({ configurada: true, revogada: false });
      } finally {
        await reaberto.encerrar();
      }
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
