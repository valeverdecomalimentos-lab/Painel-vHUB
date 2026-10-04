import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ContextoOperacionalLocal } from './contexto-operacional-local';

let diretorio = '';

afterEach(async () => {
  if (diretorio !== '') await rm(diretorio, { recursive: true, force: true });
  diretorio = '';
});

describe('ContextoOperacionalLocal', () => {
  it('cria uma loja ativa estável por perfil local', async () => {
    diretorio = await mkdtemp(join(tmpdir(), 'vhub-contexto-'));
    const caminho = join(diretorio, 'configuracao', 'contexto-operacional.v1.json');

    const primeiro = new ContextoOperacionalLocal(caminho);
    const lojaAtiva = await primeiro.obterIdLojaAtiva();
    const reiniciado = new ContextoOperacionalLocal(caminho);

    expect(await reiniciado.obterIdLojaAtiva()).toBe(lojaAtiva);
    expect(lojaAtiva).toMatch(/^[a-f0-9-]{36}$/i);
  });
});
