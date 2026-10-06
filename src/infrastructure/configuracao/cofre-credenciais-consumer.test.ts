import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CofreCredenciaisConsumer } from './cofre-credenciais-consumer';

let diretorio = '';
let caminho = '';

const protecao = {
  decryptString: vi.fn((valor: Buffer) => valor.toString('utf8').replace('cifrado:', '')),
  encryptString: vi.fn((valor: string) => Buffer.from(`cifrado:${valor}`, 'utf8')),
  isEncryptionAvailable: vi.fn(() => true),
};

beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-cofre-consumer-'));
  caminho = join(diretorio, 'segredos', 'credenciais-consumer.v1.json');
  vi.clearAllMocks();
  protecao.isEncryptionAvailable.mockReturnValue(true);
});

afterEach(async () => {
  await rm(diretorio, { force: true, recursive: true });
});

describe('CofreCredenciaisConsumer', () => {
  it('protege principal e fallback por loja sem salvar senha em claro', async () => {
    const cofre = new CofreCredenciaisConsumer(caminho, protecao);

    await cofre.salvar('loja-a', {
      principal: { senha: 'senha-principal', usuario: 'SYSDBA' },
      fallback: { senha: 'senha-fallback', usuario: 'SYSDBA' },
    });

    await expect(cofre.obter('loja-a')).resolves.toEqual([
      { senha: 'senha-principal', usuario: 'SYSDBA' },
      { senha: 'senha-fallback', usuario: 'SYSDBA' },
    ]);
    await expect(cofre.consultarEstado('loja-a')).resolves.toMatchObject({
      fallbackConfigurado: true,
      principalConfigurada: true,
      protecaoDisponivel: true,
    });
    const arquivo = await readFile(caminho, 'utf8');
    expect(arquivo).not.toContain('senha-principal');
    expect(arquivo).not.toContain('senha-fallback');
  });

  it('mantém credenciais de lojas separadas', async () => {
    const cofre = new CofreCredenciaisConsumer(caminho, protecao);
    await cofre.salvar('loja-a', { fallback: null, principal: { senha: 'a', usuario: 'SYSDBA' } });
    await cofre.salvar('loja-b', { fallback: null, principal: { senha: 'b', usuario: 'OUTRO' } });

    await expect(cofre.obter('loja-a')).resolves.toEqual([{ senha: 'a', usuario: 'SYSDBA' }]);
    await expect(cofre.obter('loja-b')).resolves.toEqual([{ senha: 'b', usuario: 'OUTRO' }]);
  });

  it('recusa salvar segredo quando a proteção do Windows não está disponível', async () => {
    protecao.isEncryptionAvailable.mockReturnValue(false);
    const cofre = new CofreCredenciaisConsumer(caminho, protecao);

    await expect(
      cofre.salvar('loja-a', { fallback: null, principal: { senha: 'senha', usuario: 'SYSDBA' } }),
    ).rejects.toMatchObject({ codigo: 'PROTECAO_INDISPONIVEL' });
  });
});
