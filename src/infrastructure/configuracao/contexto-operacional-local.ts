import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';

export interface FonteContextoOperacional {
  obterIdLojaAtiva(): Promise<string>;
}

type DocumentoContexto = Readonly<{ lojaAtivaId: string; versao: 1 }>;

export class ContextoOperacionalLocal implements FonteContextoOperacional {
  private operacao: Promise<void> = Promise.resolve();

  constructor(private readonly caminhoArquivo: string) {}

  obterIdLojaAtiva(): Promise<string> {
    const resultado = this.operacao.then(
      () => this.lerOuCriar(),
      () => this.lerOuCriar(),
    );
    this.operacao = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }

  private async lerOuCriar(): Promise<string> {
    try {
      const documento = validarDocumento(JSON.parse(await readFile(this.caminhoArquivo, 'utf8')));
      return documento.lojaAtivaId;
    } catch (erro) {
      if (codigoErro(erro) !== 'ENOENT') throw erro;
      const documento: DocumentoContexto = { versao: 1, lojaAtivaId: randomUUID() };
      await this.gravar(documento);
      return documento.lojaAtivaId;
    }
  }

  private async gravar(documento: DocumentoContexto): Promise<void> {
    const temporario = `${this.caminhoArquivo}.${String(process.pid)}.tmp`;
    await mkdir(dirname(this.caminhoArquivo), { recursive: true });
    try {
      await writeFile(temporario, JSON.stringify(documento), { encoding: 'utf8', mode: 0o600 });
      await rename(temporario, this.caminhoArquivo);
    } finally {
      await rm(temporario, { force: true });
    }
  }
}

function validarDocumento(valor: unknown): DocumentoContexto {
  if (!ehRegistro(valor) || valor['versao'] !== 1 || typeof valor['lojaAtivaId'] !== 'string') {
    throw new Error('Contexto operacional local inválido.');
  }
  const lojaAtivaId = valor['lojaAtivaId'];
  if (!/^[a-f0-9-]{36}$/i.test(lojaAtivaId))
    throw new Error('Contexto operacional local inválido.');
  return { versao: 1, lojaAtivaId };
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function codigoErro(erro: unknown): string | undefined {
  return typeof erro === 'object' &&
    erro !== null &&
    'code' in erro &&
    typeof erro.code === 'string'
    ? erro.code
    : undefined;
}
