import { closeSync, fsyncSync, lstatSync, openSync, writeFileSync } from 'node:fs';
import pino from 'pino';

const log = pino({ name: 'protecao-proatividade' });
const MOTIVO = 'Há uma recusa ou intervenção sem persistência confirmada. Confira o atendimento.';

export type EstadoProtecaoProatividade = Readonly<{ bloqueada: boolean; persistida: boolean }>;

export class BarreiraProatividadeSqlite {
  private bloqueada = false;
  private persistida = false;
  private readonly arquivo: string | undefined;

  constructor(caminhoBanco: string) {
    this.arquivo =
      caminhoBanco === ':memory:' ? undefined : `${caminhoBanco}.protecao-proatividade`;
    if (!this.arquivo) return;
    try {
      lstatSync(this.arquivo);
      this.bloqueada = true;
      this.persistida = true;
    } catch (erro) {
      if (codigoErro(erro) === 'ENOENT') return;
      this.bloqueada = true;
      registrarFalhaProtecao();
    }
  }

  estado(): EstadoProtecaoProatividade {
    return { bloqueada: this.bloqueada, persistida: this.persistida };
  }

  bloquear(): void {
    if (this.bloqueada) return;
    this.bloqueada = true;
    if (!this.arquivo) return;
    let descritor: number | undefined;
    try {
      descritor = openSync(this.arquivo, 'wx', 0o600);
      writeFileSync(descritor, 'proatividade-bloqueada-v1\n', 'utf8');
      fsyncSync(descritor);
      this.persistida = true;
    } catch (erro) {
      this.persistida = codigoErro(erro) === 'EEXIST';
      if (!this.persistida) registrarFalhaProtecao();
    } finally {
      if (descritor !== undefined) this.fecharMarcador(descritor);
    }
  }

  bloquearConsulta(consulta: () => ReadonlyMap<string, string>): ReadonlyMap<string, string> {
    return this.bloqueada ? new Map([['*', MOTIVO]]) : consulta();
  }

  private fecharMarcador(descritor: number): void {
    try {
      closeSync(descritor);
    } catch {
      this.persistida = false;
      registrarFalhaProtecao();
    }
  }
}

function codigoErro(erro: unknown): string | undefined {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string')
    return erro.code;
  return undefined;
}

function registrarFalhaProtecao(): void {
  log.error(
    { codigo: 'PROTECAO_PROATIVIDADE_SEM_DURABILIDADE' },
    'Proatividade bloqueada nesta execução. A proteção em disco não foi confirmada.',
  );
}
