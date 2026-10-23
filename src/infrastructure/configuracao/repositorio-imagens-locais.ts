import { randomUUID } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import type { ImagemCardapioImportada } from '@contracts/configuracao-atendimento';

const LIMITE_IMAGEM_BYTES = 16 * 1024 * 1024;
const MIME_POR_EXTENSAO = new Map([
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

export class FalhaImagemLocal extends Error {
  readonly codigo = 'MIDIA_CARDAPIO_INVALIDA';

  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'FalhaImagemLocal';
  }
}

export class RepositorioImagensLocais {
  private readonly diretorio: string;

  constructor(
    diretorio: string,
    private readonly limiteBytes = LIMITE_IMAGEM_BYTES,
  ) {
    this.diretorio = resolve(diretorio);
  }

  async importar(caminhoOrigem: string): Promise<ImagemCardapioImportada> {
    const nomeArquivo = basename(caminhoOrigem);
    const extensao = extname(nomeArquivo).toLowerCase();
    const mime = MIME_POR_EXTENSAO.get(extensao);
    if (mime === undefined) throw new FalhaImagemLocal('Use uma imagem PNG, JPG ou WEBP.');
    if (nomeArquivo.length > 180 || /[\r\n]/.test(nomeArquivo))
      throw new FalhaImagemLocal('Nome da imagem inválido.');

    const informacoes = await stat(caminhoOrigem).catch(() => null);
    if (!informacoes?.isFile() || informacoes.size === 0 || informacoes.size > this.limiteBytes) {
      throw new FalhaImagemLocal(
        `A imagem deve ter no máximo ${String(this.limiteBytes / 1024 / 1024)} MB.`,
      );
    }
    const dados = await readFile(caminhoOrigem);
    if (dados.length > this.limiteBytes || !assinaturaCompativel(dados, mime)) {
      throw new FalhaImagemLocal(
        'O conteúdo do arquivo não corresponde ao formato ou limite da imagem.',
      );
    }

    await mkdir(this.diretorio, { recursive: true });
    const arquivoId = `${randomUUID()}${extensao}`;
    await writeFile(join(this.diretorio, arquivoId), dados, { flag: 'wx', mode: 0o600 });
    return {
      arquivoId,
      nomeArquivo,
      previewDataUrl: `data:${mime};base64,${dados.toString('base64')}`,
    };
  }

  async obter(arquivoId: string): Promise<string> {
    if (!/^[a-f\d-]{36}\.(?:jpe?g|png|webp)$/.test(arquivoId))
      throw new FalhaImagemLocal('Identificador de imagem inválido.');
    const caminho = join(this.diretorio, arquivoId);
    const tamanho = await stat(caminho);
    if (!tamanho.isFile() || tamanho.size === 0 || tamanho.size > this.limiteBytes)
      throw new FalhaImagemLocal('Imagem inválida ou acima do limite.');
    const dados = await readFile(caminho);
    const mime = MIME_POR_EXTENSAO.get(extname(arquivoId));
    if (!mime || dados.length > this.limiteBytes || !assinaturaCompativel(dados, mime))
      throw new FalhaImagemLocal('Conteúdo da imagem inválido.');
    return `data:${mime};base64,${dados.toString('base64')}`;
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
