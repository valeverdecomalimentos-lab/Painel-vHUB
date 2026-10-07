import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import type { ImagemCardapioImportada } from '@contracts/configuracao-atendimento';

const LIMITE_IMAGEM_BYTES = 16 * 1024 * 1024;
const MIME_POR_EXTENSAO = new Map([
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

export class FalhaMidiaCardapio extends Error {
  readonly codigo = 'MIDIA_CARDAPIO_INVALIDA';

  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'FalhaMidiaCardapio';
  }
}

export class RepositorioMidiaCardapio {
  private readonly diretorio: string;

  constructor(diretorio: string) {
    this.diretorio = resolve(diretorio);
  }

  async importar(caminhoOrigem: string): Promise<ImagemCardapioImportada> {
    const nomeArquivo = basename(caminhoOrigem);
    const extensao = extname(nomeArquivo).toLowerCase();
    const mime = MIME_POR_EXTENSAO.get(extensao);
    if (mime === undefined) throw new FalhaMidiaCardapio('Use uma imagem PNG, JPG ou WEBP.');

    const informacoes = await stat(caminhoOrigem).catch(() => null);
    if (
      !informacoes?.isFile() ||
      informacoes.size === 0 ||
      informacoes.size > LIMITE_IMAGEM_BYTES
    ) {
      throw new FalhaMidiaCardapio('A imagem deve ter no mÃ¡ximo 16 MB.');
    }
    const dados = await readFile(caminhoOrigem);
    if (!assinaturaCompativel(dados, mime)) {
      throw new FalhaMidiaCardapio('O conteÃºdo do arquivo nÃ£o corresponde ao formato da imagem.');
    }

    await mkdir(this.diretorio, { recursive: true });
    const arquivoId = `${randomUUID()}${extensao}`;
    await copyFile(caminhoOrigem, join(this.diretorio, arquivoId));
    return {
      arquivoId,
      nomeArquivo,
      previewDataUrl: `data:${mime};base64,${dados.toString('base64')}`,
    };
  }
}

function assinaturaCompativel(dados: Buffer, mime: string): boolean {
  if (mime === 'image/png')
    return dados.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  if (mime === 'image/jpeg')
    return dados[0] === 0xff && dados[1] === 0xd8 && dados.at(-2) === 0xff && dados.at(-1) === 0xd9;
  return (
    dados.subarray(0, 4).toString('ascii') === 'RIFF' &&
    dados.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}
