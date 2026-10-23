import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RepositorioImagensLocais as RepositorioMidiaCardapio } from './repositorio-imagens-locais';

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
    expect(await repositorio.obter(resultado.arquivoId)).toBe(resultado.previewDataUrl);
    await expect(repositorio.obter('../cardapio.png')).rejects.toThrow();
    await expect(
      new RepositorioMidiaCardapio(join(diretorio, 'outra-loja')).obter(resultado.arquivoId),
    ).rejects.toThrow();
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
  it('aplica limite de tamanho específico para logos na importação e leitura', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-midia-'));
    temporarios.push(diretorio);
    const origem = join(diretorio, 'grande.png');
    const bytes = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(100)]);
    await writeFile(origem, bytes);
    await expect(
      new RepositorioMidiaCardapio(join(diretorio, 'destino'), 16).importar(origem),
    ).rejects.toThrow();
    const imagem = await new RepositorioMidiaCardapio(join(diretorio, 'destino'), 200).importar(
      origem,
    );
    await expect(
      new RepositorioMidiaCardapio(join(diretorio, 'destino'), 16).obter(imagem.arquivoId),
    ).rejects.toThrow();
  });
});
