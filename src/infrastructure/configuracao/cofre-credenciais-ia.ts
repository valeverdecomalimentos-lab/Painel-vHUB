import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { safeStorage } from 'electron';
import type { EstadoConfiguracaoIa, ProvedorIa } from '@contracts/configuracao-ia';

type ProtecaoLocal = Pick<
  typeof safeStorage,
  'decryptString' | 'encryptString' | 'isEncryptionAvailable'
>;

type CredencialCifrada = Readonly<{
  atualizadaEm: string;
  valor: string;
}>;

type DocumentoCofre = Readonly<{
  credenciais: Partial<Record<ProvedorIa, CredencialCifrada>>;
  versao: 1;
}>;

export class FalhaCofreCredenciaisIa extends Error {
  constructor(
    readonly codigo: 'COFRE_CORROMPIDO' | 'PROTECAO_INDISPONIVEL' | 'FALHA_PERSISTENCIA',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'FalhaCofreCredenciaisIa';
  }
}

export class CofreCredenciaisIa {
  private operacao: Promise<void> = Promise.resolve();

  constructor(
    private readonly caminhoArquivo: string,
    private readonly protecao: ProtecaoLocal = safeStorage,
  ) {}

  async consultarEstado(): Promise<EstadoConfiguracaoIa> {
    await this.operacao;
    const documento = await this.lerDocumento();
    return this.criarEstado(documento);
  }

  salvar(provedor: ProvedorIa, chave: string): Promise<EstadoConfiguracaoIa> {
    return this.serializar(async () => {
      this.exigirProtecao();
      const documento = await this.lerDocumento();
      const credencial = this.cifrar(chave);
      const atualizado: DocumentoCofre = {
        versao: 1,
        credenciais: { ...documento.credenciais, [provedor]: credencial },
      };
      await this.gravarDocumento(atualizado);
      return this.criarEstado(atualizado);
    });
  }

  remover(provedor: ProvedorIa): Promise<EstadoConfiguracaoIa> {
    return this.serializar(async () => {
      const documento = await this.lerDocumento();
      const { [provedor]: _removida, ...credenciais } = documento.credenciais;
      const atualizado: DocumentoCofre = { versao: 1, credenciais };
      await this.gravarDocumento(atualizado);
      return this.criarEstado(atualizado);
    });
  }

  async obter(provedor: ProvedorIa): Promise<string | null> {
    await this.operacao;
    this.exigirProtecao();
    const credencial = (await this.lerDocumento()).credenciais[provedor];
    if (credencial === undefined) return null;
    try {
      return this.protecao.decryptString(Buffer.from(credencial.valor, 'base64'));
    } catch {
      throw new FalhaCofreCredenciaisIa(
        'COFRE_CORROMPIDO',
        'A credencial salva não pôde ser aberta neste perfil do Windows.',
      );
    }
  }

  private exigirProtecao(): void {
    if (!this.protecao.isEncryptionAvailable()) {
      throw new FalhaCofreCredenciaisIa(
        'PROTECAO_INDISPONIVEL',
        'A proteção de credenciais do Windows não está disponível.',
      );
    }
  }

  private cifrar(chave: string): CredencialCifrada {
    try {
      return {
        atualizadaEm: new Date().toISOString(),
        valor: this.protecao.encryptString(chave).toString('base64'),
      };
    } catch {
      throw falhaPersistencia();
    }
  }

  private async lerDocumento(): Promise<DocumentoCofre> {
    let conteudo: string;
    try {
      conteudo = await readFile(this.caminhoArquivo, 'utf8');
    } catch (erro) {
      if (codigoErro(erro) === 'ENOENT') return { versao: 1, credenciais: {} };
      throw falhaPersistencia();
    }
    try {
      return validarDocumento(JSON.parse(conteudo) as unknown);
    } catch (erro) {
      if (erro instanceof FalhaCofreCredenciaisIa) throw erro;
      throw new FalhaCofreCredenciaisIa(
        'COFRE_CORROMPIDO',
        'O cofre local de credenciais está inválido.',
      );
    }
  }

  private async gravarDocumento(documento: DocumentoCofre): Promise<void> {
    const temporario = `${this.caminhoArquivo}.${String(process.pid)}.${String(Date.now())}.tmp`;
    try {
      await mkdir(dirname(this.caminhoArquivo), { recursive: true });
      await writeFile(temporario, JSON.stringify(documento), { encoding: 'utf8', mode: 0o600 });
      await rename(temporario, this.caminhoArquivo);
    } catch {
      throw falhaPersistencia();
    } finally {
      await rm(temporario, { force: true }).catch(() => undefined);
    }
  }

  private criarEstado(documento: DocumentoCofre): EstadoConfiguracaoIa {
    return {
      protecaoDisponivel: this.protecao.isEncryptionAvailable(),
      gemini: estadoCredencial(documento.credenciais.gemini),
      openai: estadoCredencial(documento.credenciais.openai),
    };
  }

  private serializar<T>(operacao: () => Promise<T>): Promise<T> {
    const resultado = this.operacao.then(operacao, operacao);
    this.operacao = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }
}

function validarDocumento(valor: unknown): DocumentoCofre {
  if (!ehRegistro(valor) || valor['versao'] !== 1 || !ehRegistro(valor['credenciais'])) {
    throw new FalhaCofreCredenciaisIa('COFRE_CORROMPIDO', 'O cofre local está inválido.');
  }
  const credenciais: Partial<Record<ProvedorIa, CredencialCifrada>> = {};
  for (const provedor of ['gemini', 'openai'] as const) {
    const credencial = valor['credenciais'][provedor];
    if (credencial !== undefined) credenciais[provedor] = validarCredencial(credencial);
  }
  return { versao: 1, credenciais };
}

function validarCredencial(valor: unknown): CredencialCifrada {
  if (
    !ehRegistro(valor) ||
    typeof valor['atualizadaEm'] !== 'string' ||
    typeof valor['valor'] !== 'string' ||
    valor['valor'].length === 0
  ) {
    throw new FalhaCofreCredenciaisIa('COFRE_CORROMPIDO', 'Uma credencial local está inválida.');
  }
  return { atualizadaEm: valor['atualizadaEm'], valor: valor['valor'] };
}

function estadoCredencial(valor: CredencialCifrada | undefined) {
  return { configurada: valor !== undefined, atualizadaEm: valor?.atualizadaEm ?? null };
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function codigoErro(erro: unknown): string | undefined {
  return ehRegistro(erro) && typeof erro['code'] === 'string' ? erro['code'] : undefined;
}

function falhaPersistencia(): FalhaCofreCredenciaisIa {
  return new FalhaCofreCredenciaisIa(
    'FALHA_PERSISTENCIA',
    'Não foi possível atualizar o cofre local de credenciais.',
  );
}
