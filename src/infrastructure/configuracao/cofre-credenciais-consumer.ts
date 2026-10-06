import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { safeStorage } from 'electron';
import type {
  CredencialFirebird,
  EntradaCredenciaisConsumer,
  EstadoConfiguracaoConsumer,
} from '@contracts/configuracao-consumer';

type ProtecaoLocal = Pick<
  typeof safeStorage,
  'decryptString' | 'encryptString' | 'isEncryptionAvailable'
>;
type CredencialCifrada = Readonly<{ senha: string; usuario: string }>;
type RegistroCifrado = Readonly<{
  atualizadaEm: string;
  fallback: CredencialCifrada | null;
  principal: CredencialCifrada;
}>;
type DocumentoCofre = Readonly<{
  credenciais: Readonly<Record<string, RegistroCifrado>>;
  versao: 1;
}>;

export class FalhaCofreCredenciaisConsumer extends Error {
  constructor(
    readonly codigo: 'COFRE_CORROMPIDO' | 'FALHA_PERSISTENCIA' | 'PROTECAO_INDISPONIVEL',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'FalhaCofreCredenciaisConsumer';
  }
}

export class CofreCredenciaisConsumer {
  private operacao: Promise<void> = Promise.resolve();

  constructor(
    private readonly caminhoArquivo: string,
    private readonly protecao: ProtecaoLocal = safeStorage,
  ) {}

  async consultarEstado(lojaId: string): Promise<EstadoConfiguracaoConsumer> {
    await this.operacao;
    const registro = (await this.lerDocumento()).credenciais[validarLoja(lojaId)];
    return {
      fallbackConfigurado: registro?.fallback !== null && registro?.fallback !== undefined,
      principalConfigurada: registro !== undefined,
      protecaoDisponivel: this.protecao.isEncryptionAvailable(),
    };
  }

  salvar(lojaId: string, entrada: EntradaCredenciaisConsumer): Promise<EstadoConfiguracaoConsumer> {
    return this.serializar(async () => {
      this.exigirProtecao();
      const loja = validarLoja(lojaId);
      const documento = await this.lerDocumento();
      const atualizado: DocumentoCofre = {
        versao: 1,
        credenciais: {
          ...documento.credenciais,
          [loja]: {
            atualizadaEm: new Date().toISOString(),
            fallback: entrada.fallback === null ? null : this.cifrar(entrada.fallback),
            principal: this.cifrar(entrada.principal),
          },
        },
      };
      await this.gravarDocumento(atualizado);
      return this.criarEstado(atualizado.credenciais[loja]);
    });
  }

  async obter(lojaId: string): Promise<readonly CredencialFirebird[]> {
    await this.operacao;
    this.exigirProtecao();
    const registro = (await this.lerDocumento()).credenciais[validarLoja(lojaId)];
    if (registro === undefined) return [];
    const principal = this.decifrar(registro.principal);
    const fallback = registro.fallback === null ? null : this.decifrar(registro.fallback);
    return fallback === null ? [principal] : [principal, fallback];
  }

  private exigirProtecao(): void {
    if (!this.protecao.isEncryptionAvailable()) {
      throw new FalhaCofreCredenciaisConsumer(
        'PROTECAO_INDISPONIVEL',
        'A proteção de credenciais do Windows não está disponível.',
      );
    }
  }

  private cifrar(credencial: CredencialFirebird): CredencialCifrada {
    try {
      return {
        senha: this.protecao.encryptString(credencial.senha).toString('base64'),
        usuario: this.protecao.encryptString(credencial.usuario).toString('base64'),
      };
    } catch {
      throw falhaPersistencia();
    }
  }

  private decifrar(credencial: CredencialCifrada): CredencialFirebird {
    try {
      return {
        senha: this.protecao.decryptString(Buffer.from(credencial.senha, 'base64')),
        usuario: this.protecao.decryptString(Buffer.from(credencial.usuario, 'base64')),
      };
    } catch {
      throw new FalhaCofreCredenciaisConsumer(
        'COFRE_CORROMPIDO',
        'A credencial Consumer salva não pode ser aberta neste perfil do Windows.',
      );
    }
  }

  private async lerDocumento(): Promise<DocumentoCofre> {
    try {
      return validarDocumento(JSON.parse(await readFile(this.caminhoArquivo, 'utf8')) as unknown);
    } catch (erro) {
      if (codigoErro(erro) === 'ENOENT') return { credenciais: {}, versao: 1 };
      if (erro instanceof FalhaCofreCredenciaisConsumer) throw erro;
      throw new FalhaCofreCredenciaisConsumer(
        'COFRE_CORROMPIDO',
        'O cofre Consumer está inválido.',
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

  private criarEstado(registro: RegistroCifrado | undefined): EstadoConfiguracaoConsumer {
    return {
      fallbackConfigurado: registro?.fallback !== null && registro?.fallback !== undefined,
      principalConfigurada: registro !== undefined,
      protecaoDisponivel: this.protecao.isEncryptionAvailable(),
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
    throw new FalhaCofreCredenciaisConsumer('COFRE_CORROMPIDO', 'O cofre Consumer está inválido.');
  }
  const credenciais: Record<string, RegistroCifrado> = {};
  for (const [loja, registro] of Object.entries(valor['credenciais'])) {
    validarLoja(loja);
    credenciais[loja] = validarRegistro(registro);
  }
  return { credenciais, versao: 1 };
}

function validarRegistro(valor: unknown): RegistroCifrado {
  if (!ehRegistro(valor) || typeof valor['atualizadaEm'] !== 'string') throw cofreCorrompido();
  return {
    atualizadaEm: valor['atualizadaEm'],
    fallback: valor['fallback'] === null ? null : validarCredencialCifrada(valor['fallback']),
    principal: validarCredencialCifrada(valor['principal']),
  };
}

function validarCredencialCifrada(valor: unknown): CredencialCifrada {
  if (
    !ehRegistro(valor) ||
    typeof valor['senha'] !== 'string' ||
    typeof valor['usuario'] !== 'string'
  )
    throw cofreCorrompido();
  return { senha: valor['senha'], usuario: valor['usuario'] };
}

function validarLoja(lojaId: string): string {
  if (!lojaId.trim() || lojaId.length > 160) throw new Error('Identificador da loja inválido.');
  return lojaId;
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function codigoErro(erro: unknown): string | undefined {
  return ehRegistro(erro) && typeof erro['code'] === 'string' ? erro['code'] : undefined;
}

function cofreCorrompido(): FalhaCofreCredenciaisConsumer {
  return new FalhaCofreCredenciaisConsumer('COFRE_CORROMPIDO', 'O cofre Consumer está inválido.');
}

function falhaPersistencia(): FalhaCofreCredenciaisConsumer {
  return new FalhaCofreCredenciaisConsumer(
    'FALHA_PERSISTENCIA',
    'Não foi possível atualizar o cofre Consumer.',
  );
}
