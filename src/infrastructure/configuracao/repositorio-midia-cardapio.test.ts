import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RepositorioMidiaCardapio } from './repositorio-midia-cardapio';

const temporarios: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporarios.splice(0).map((diretorio) => rm(diretorio, { recursive: true, force: true })),
  );
});

describe('RepositorioMidiaCardapio', () => {
  it('importa PNG válido para nome opaco e devolve prévia', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-midia-'));
    temporarios.push(diretorio);
    const origem = join(diretorio, 'cardapio.png');
    await writeFile(origem, Buffer.from('89504e470d0a1a0a00000000', 'hex'));
    const repositorio = new RepositorioMidiaCardapio(join(diretorio, 'destino'));

    const resultado = await repositorio.importar(origem);

    expect(resultado).toMatchObject({ nomeArquivo: 'cardapio.png' });
    expect(resultado.arquivoId).toMatch(/^[a-f\d-]{36}\.png$/);
    expect(resultado.previewDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('recusa extensão permitida cujo conteúdo não é imagem', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-midia-'));
    temporarios.push(diretorio);
    const origem = join(diretorio, 'falso.png');
    await writeFile(origem, 'não é imagem');

    await expect(new RepositorioMidiaCardapio(diretorio).importar(origem)).rejects.toMatchObject({
      codigo: 'MIDIA_CARDAPIO_INVALIDA',
    });
  });
});
