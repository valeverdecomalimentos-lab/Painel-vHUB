import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CofreCredenciaisIa } from './cofre-credenciais-ia';

let diretorio = '';
let caminho = '';

const protecao = {
  isEncryptionAvailable: vi.fn(() => true),
  encryptString: vi.fn((valor: string) => Buffer.from(`protegido:${valor}`, 'utf8')),
  decryptString: vi.fn((valor: Buffer) => valor.toString('utf8').replace('protegido:', '')),
};

beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-cofre-'));
  caminho = join(diretorio, 'segredos', 'credenciais-ia.v1.json');
  vi.clearAllMocks();
  protecao.isEncryptionAvailable.mockReturnValue(true);
});

afterEach(async () => {
  await rm(diretorio, { recursive: true, force: true });
});

describe('CofreCredenciaisIa', () => {
  it('salva provedores concorrentes sem perder atualização nem gravar texto claro', async () => {
    const cofre = new CofreCredenciaisIa(caminho, protecao);

    await Promise.all([
      cofre.salvar('gemini', 'segredo-gemini'),
      cofre.salvar('openai', 'segredo-openai'),
    ]);

    expect(await cofre.consultarEstado()).toMatchObject({
      protecaoDisponivel: true,
      gemini: { configurada: true },
      openai: { configurada: true },
    });
    expect(await cofre.obter('gemini')).toBe('segredo-gemini');
    expect(await cofre.obter('openai')).toBe('segredo-openai');
    const arquivo = await readFile(caminho, 'utf8');
    expect(arquivo).not.toContain('segredo-gemini');
    expect(arquivo).not.toContain('segredo-openai');
  });

  it('remove apenas a credencial escolhida', async () => {
    const cofre = new CofreCredenciaisIa(caminho, protecao);
    await cofre.salvar('gemini', 'segredo-gemini');
    await cofre.salvar('openai', 'segredo-openai');

    const estado = await cofre.remover('gemini');

    expect(estado.gemini.configurada).toBe(false);
    expect(estado.openai.configurada).toBe(true);
    expect(await cofre.obter('gemini')).toBeNull();
  });

  it('recusa persistência em claro quando a proteção não está disponível', async () => {
    protecao.isEncryptionAvailable.mockReturnValue(false);
    const cofre = new CofreCredenciaisIa(caminho, protecao);

    await expect(cofre.salvar('gemini', 'segredo-gemini')).rejects.toMatchObject({
      codigo: 'PROTECAO_INDISPONIVEL',
    });
    expect((await cofre.consultarEstado()).protecaoDisponivel).toBe(false);
  });

  it('sanitiza falha nativa da proteção sem expor seu conteúdo', async () => {
    protecao.encryptString.mockImplementationOnce(() => {
      throw new Error('sentinela privada do sistema operacional');
    });
    const cofre = new CofreCredenciaisIa(caminho, protecao);

    const operacao = cofre.salvar('gemini', 'segredo-gemini');

    await expect(operacao).rejects.toMatchObject({ codigo: 'FALHA_PERSISTENCIA' });
    await expect(operacao).rejects.not.toThrow('sentinela privada');
  });

  it('recupera a fila depois de uma falha de persistência', async () => {
    const bloqueio = join(diretorio, 'segredos');
    await writeFile(bloqueio, 'impede a criação do diretório', 'utf8');
    const cofre = new CofreCredenciaisIa(caminho, protecao);

    await expect(cofre.salvar('gemini', 'segredo-gemini')).rejects.toMatchObject({
      codigo: 'FALHA_PERSISTENCIA',
    });

    await rm(bloqueio);
    await cofre.salvar('openai', 'segredo-openai');

    expect(await cofre.obter('openai')).toBe('segredo-openai');
  });

  it('não sobrescreve silenciosamente um cofre corrompido', async () => {
    await mkdir(join(diretorio, 'segredos'));
    await writeFile(caminho, '{invalido', 'utf8');
    const cofre = new CofreCredenciaisIa(caminho, protecao);

    await expect(cofre.salvar('openai', 'segredo-openai')).rejects.toMatchObject({
      codigo: 'COFRE_CORROMPIDO',
    });
    expect(await readFile(caminho, 'utf8')).toBe('{invalido');
  });
});
