import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  catalogoExportadoConsumerSchema,
  type CatalogoExportadoConsumer,
  type EstadoCatalogoConsumer,
} from '@contracts/catalogo-exportado-consumer';
import { lerCatalogoExportadoConsumer } from './catalogo-exportado-consumer';

export class CatalogoExportadoConsumerLocal {
  constructor(private readonly diretorio: string) {}

  async estado(lojaId: string): Promise<EstadoCatalogoConsumer | null> {
    const catalogo = await this.obter(lojaId);
    return catalogo ? resumir(catalogo) : null;
  }

  async obter(lojaId: string): Promise<CatalogoExportadoConsumer | null> {
    const caminho = this.caminho(lojaId);
    let conteudo: string;
    try {
      conteudo = await readFile(caminho, 'utf8');
    } catch (erro) {
      if (erro instanceof Error && 'code' in erro && erro.code === 'ENOENT') return null;
      throw erro;
    }
    return catalogoExportadoConsumerSchema.parse(JSON.parse(conteudo) as unknown);
  }

  async importar(lojaId: string, arquivo: string): Promise<EstadoCatalogoConsumer> {
    const extraido = await lerCatalogoExportadoConsumer(arquivo);
    const catalogo = catalogoExportadoConsumerSchema.parse({
      ...extraido,
      importadoEm: new Date().toISOString(),
    });
    const destino = this.caminho(lojaId);
    await mkdir(this.diretorio, { recursive: true });
    const temporario = `${destino}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporario, JSON.stringify(catalogo), { encoding: 'utf8', flag: 'wx' });
      await rename(temporario, destino);
    } catch (erro) {
      await rm(temporario, { force: true });
      throw erro;
    }
    return resumir(catalogo);
  }

  private caminho(lojaId: string): string {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(lojaId))
      throw new Error('Loja inválida para o cardápio Consumer.');
    return join(this.diretorio, `${lojaId}.json`);
  }
}

function resumir(catalogo: CatalogoExportadoConsumer): EstadoCatalogoConsumer {
  return {
    importadoEm: catalogo.importadoEm,
    sha256: catalogo.sha256,
    quantidadeProdutos: catalogo.produtos.length,
  };
}
