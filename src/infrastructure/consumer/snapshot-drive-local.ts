import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { SnapshotConsumerDrive } from '@contracts/operacoes-integracoes';
import { baixarBackupDrivePublico, type BackupDriveBaixado } from './google-drive-publico';
import { lerDataOrigemBackupFirebird } from './origem-backup-firebird';

const DURACAO_RETENCAO_MS = 7 * 24 * 60 * 60 * 1_000;
const LIMITE_SNAPSHOTS = 2;

type RegistroSnapshot = Omit<SnapshotConsumerDrive, 'situacao'>;
type ManifestoSnapshots = Readonly<{
  pendentesExclusao: readonly string[];
  snapshots: readonly RegistroSnapshot[];
  versao: 1;
}>;

export type BaixadorBackupDrive = (
  link: string,
  diretorioDestino: string,
  sinal: AbortSignal,
) => Promise<BackupDriveBaixado>;

export type BackupConsumerLocal = Readonly<{
  backupEm?: string | null;
  caminhoArquivo: string;
  nomeArquivo: string;
  sha256: string;
  tamanhoBytes: number;
}>;

export class SnapshotDriveLocal {
  private operacao: Promise<void> = Promise.resolve();
  private readonly cancelamento = new AbortController();

  constructor(
    private readonly diretorioRaiz: string,
    private readonly baixar: BaixadorBackupDrive = (link, diretorio, sinal) =>
      baixarBackupDrivePublico(link, diretorio, { sinal }),
    private readonly agora: () => number = Date.now,
    private readonly removerArquivo: (caminho: string) => Promise<void> = (caminho) =>
      rm(caminho, { force: true }),
  ) {}

  sincronizar(lojaId: string, link: string): Promise<SnapshotConsumerDrive> {
    return this.serializar(async () => {
      this.validarAberto();
      return this.armazenar(lojaId, link);
    });
  }

  recuperar(): Promise<void> {
    return this.serializar(() => this.recuperarDiretorios());
  }

  obterMaisRecente(lojaId: string): Promise<BackupConsumerLocal> {
    return this.serializar(async () => {
      this.validarAberto();
      const diretorio = join(this.diretorioRaiz, identificadorDiretorio(lojaId));
      await this.recuperarDiretorio(diretorio);
      const [snapshot] = (await lerManifesto(caminhoManifesto(diretorio))).snapshots;
      if (snapshot === undefined)
        throw new Error('Não há snapshot Consumer preparado para a loja ativa.');
      const caminhoArquivo = join(diretorio, `${snapshot.sha256}.backup`);
      await validarArquivoArmazenado(caminhoArquivo, snapshot);
      const backupEm =
        (await lerDataOrigemBackupFirebird(caminhoArquivo)) ?? snapshot.backupEm ?? null;
      return { ...snapshot, backupEm, caminhoArquivo };
    });
  }

  async encerrar(): Promise<void> {
    this.cancelamento.abort();
    await this.operacao;
  }

  private async armazenar(lojaId: string, link: string): Promise<SnapshotConsumerDrive> {
    const diretorio = join(this.diretorioRaiz, identificadorDiretorio(lojaId));
    await mkdir(diretorio, { recursive: true });
    await this.recuperarDiretorio(diretorio);
    const baixado = await this.baixar(link, diretorio, this.cancelamento.signal);
    await validarArquivoBaixado(baixado, diretorio);
    const manifesto = await lerManifesto(caminhoManifesto(diretorio));
    const existente = manifesto.snapshots.find((snapshot) => snapshot.sha256 === baixado.sha256);
    const armazenadoEm = existente?.armazenadoEm ?? new Date(this.agora()).toISOString();
    const snapshot: RegistroSnapshot = existente ?? {
      backupEm:
        (await lerDataOrigemBackupFirebird(baixado.caminhoArquivo)) ?? baixado.backupEm ?? null,
      armazenadoEm,
      nomeArquivo: baixado.nomeArquivo,
      sha256: baixado.sha256,
      tamanhoBytes: baixado.tamanhoBytes,
    };
    const atualizados = existente
      ? manifesto.snapshots
      : [snapshot, ...manifesto.snapshots].sort((a, b) =>
          b.armazenadoEm.localeCompare(a.armazenadoEm),
        );
    const mantidos = selecionarMantidos(atualizados, this.agora());
    const hashesMantidos = new Set(mantidos.map((item) => item.sha256));
    const pendentesExclusao = atualizados
      .filter((item) => !hashesMantidos.has(item.sha256))
      .map((item) => item.sha256);
    const caminho = caminhoManifesto(diretorio);
    await gravarManifesto(caminho, { versao: 1, snapshots: mantidos, pendentesExclusao });
    await this.limparPendentes(diretorio, pendentesExclusao);
    await gravarManifesto(caminho, { versao: 1, snapshots: mantidos, pendentesExclusao: [] });
    return { ...snapshot, situacao: existente ? 'duplicado' : 'novo' };
  }

  private async recuperarDiretorios(): Promise<void> {
    this.validarAberto();
    await mkdir(this.diretorioRaiz, { recursive: true });
    const entradas = await readdir(this.diretorioRaiz, { withFileTypes: true });
    for (const entrada of entradas) {
      if (entrada.isDirectory() && /^[a-f0-9]{64}$/.test(entrada.name)) {
        await this.recuperarDiretorio(join(this.diretorioRaiz, entrada.name));
      }
    }
  }

  private async recuperarDiretorio(diretorio: string): Promise<void> {
    const caminho = caminhoManifesto(diretorio);
    const manifesto = await lerManifesto(caminho);
    const conhecidos = new Set([
      ...manifesto.snapshots.map((item) => item.sha256),
      ...manifesto.pendentesExclusao,
    ]);
    for (const entrada of await readdir(diretorio, { withFileTypes: true })) {
      if (!entrada.isFile()) continue;
      const parcial = /^[a-f0-9-]{36}\.part$/i.test(entrada.name);
      const temporario = /^manifesto\.v1\.json\.\d+\.tmp$/.test(entrada.name);
      const hash = /^([a-f0-9]{64})\.backup$/.exec(entrada.name)?.[1];
      if (parcial || temporario || (hash !== undefined && !conhecidos.has(hash))) {
        await this.removerArquivo(join(diretorio, entrada.name));
      }
    }
    await this.limparPendentes(diretorio, manifesto.pendentesExclusao);
    if (manifesto.pendentesExclusao.length > 0) {
      await gravarManifesto(caminho, { ...manifesto, pendentesExclusao: [] });
    }
  }

  private async limparPendentes(diretorio: string, hashes: readonly string[]): Promise<void> {
    for (const hash of hashes) {
      await this.removerArquivo(join(diretorio, `${hash}.backup`));
    }
  }

  private validarAberto(): void {
    if (this.cancelamento.signal.aborted) throw new Error('Staging Consumer em encerramento.');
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

function selecionarMantidos(
  snapshots: readonly RegistroSnapshot[],
  agora: number,
): readonly RegistroSnapshot[] {
  return snapshots.filter((snapshot, indice) => {
    if (indice === 0) return true;
    if (indice >= LIMITE_SNAPSHOTS) return false;
    return agora - Date.parse(snapshot.armazenadoEm) <= DURACAO_RETENCAO_MS;
  });
}

function caminhoManifesto(diretorio: string): string {
  return join(diretorio, 'manifesto.v1.json');
}

function identificadorDiretorio(lojaId: string): string {
  if (lojaId.trim().length === 0 || lojaId.length > 160) {
    throw new Error('Identificador da loja ativa inválido.');
  }
  return createHash('sha256').update(lojaId).digest('hex');
}

async function lerManifesto(caminho: string): Promise<ManifestoSnapshots> {
  try {
    return validarManifesto(JSON.parse(await readFile(caminho, 'utf8')));
  } catch (erro) {
    if (codigoErro(erro) === 'ENOENT') return { versao: 1, snapshots: [], pendentesExclusao: [] };
    throw new Error('O manifesto local de snapshots está inválido.');
  }
}

async function gravarManifesto(caminho: string, manifesto: ManifestoSnapshots): Promise<void> {
  const temporario = `${caminho}.${String(process.pid)}.tmp`;
  await mkdir(dirname(caminho), { recursive: true });
  try {
    await writeFile(temporario, JSON.stringify(manifesto), { encoding: 'utf8', mode: 0o600 });
    await rename(temporario, caminho);
  } finally {
    await rm(temporario, { force: true });
  }
}

async function validarArquivoBaixado(
  baixado: BackupDriveBaixado,
  diretorio: string,
): Promise<void> {
  const nomeEsperado = `${baixado.sha256}.backup`;
  if (
    !/^[a-f0-9]{64}$/.test(baixado.sha256) ||
    resolve(dirname(baixado.caminhoArquivo)) !== resolve(diretorio) ||
    basename(baixado.caminhoArquivo) !== nomeEsperado
  ) {
    throw new Error('O arquivo baixado não pertence ao staging autorizado.');
  }
  const informacoes = await stat(baixado.caminhoArquivo);
  if (!informacoes.isFile() || informacoes.size !== baixado.tamanhoBytes) {
    throw new Error('O arquivo baixado não pôde ser validado no staging.');
  }
  if ((await calcularSha256(baixado.caminhoArquivo)) !== baixado.sha256) {
    throw new Error('O SHA-256 do arquivo baixado não confere no staging.');
  }
}

async function validarArquivoArmazenado(
  caminhoArquivo: string,
  snapshot: RegistroSnapshot,
): Promise<void> {
  const informacoes = await stat(caminhoArquivo);
  if (!informacoes.isFile() || informacoes.size !== snapshot.tamanhoBytes) {
    throw new Error('O snapshot Consumer armazenado não pôde ser validado.');
  }
  if ((await calcularSha256(caminhoArquivo)) !== snapshot.sha256) {
    throw new Error('O SHA-256 do snapshot Consumer armazenado não confere.');
  }
}

async function calcularSha256(caminhoArquivo: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const bloco of createReadStream(caminhoArquivo)) {
    const bytes: Buffer = Buffer.isBuffer(bloco) ? bloco : blocoInvalido();
    hash.update(bytes);
  }
  return hash.digest('hex');
}

function blocoInvalido(): never {
  throw new Error('Não foi possível ler o snapshot em formato binário.');
}

function validarManifesto(valor: unknown): ManifestoSnapshots {
  if (!ehRegistro(valor) || valor['versao'] !== 1 || !Array.isArray(valor['snapshots'])) {
    throw new Error('Manifesto inválido.');
  }
  const snapshots = valor['snapshots'].map(validarRegistroSnapshot);
  const pendentesBrutos = valor['pendentesExclusao'] ?? [];
  if (!Array.isArray(pendentesBrutos)) throw new Error('Manifesto inválido.');
  const pendentesExclusao = (pendentesBrutos as unknown[]).map(validarHashPendente);
  if (pendentesExclusao.some((hash) => snapshots.some((item) => item.sha256 === hash))) {
    throw new Error('Manifesto inválido.');
  }
  return { versao: 1, snapshots, pendentesExclusao };
}

function validarHashPendente(valor: unknown): string {
  if (typeof valor !== 'string' || !/^[a-f0-9]{64}$/.test(valor)) {
    throw new Error('Manifesto inválido.');
  }
  return valor;
}

function validarRegistroSnapshot(valor: unknown): RegistroSnapshot {
  if (
    !ehRegistro(valor) ||
    typeof valor['armazenadoEm'] !== 'string' ||
    typeof valor['nomeArquivo'] !== 'string' ||
    !/^[a-f0-9]{64}$/.test(String(valor['sha256'])) ||
    !Number.isSafeInteger(valor['tamanhoBytes']) ||
    Number(valor['tamanhoBytes']) <= 0 ||
    !Number.isFinite(Date.parse(valor['armazenadoEm']))
  ) {
    throw new Error('Registro de snapshot inválido.');
  }
  const armazenadoEm = valor['armazenadoEm'];
  const nomeArquivo = valor['nomeArquivo'];
  const sha256 = valor['sha256'];
  const tamanhoBytes = valor['tamanhoBytes'];
  if (
    typeof armazenadoEm !== 'string' ||
    typeof nomeArquivo !== 'string' ||
    typeof sha256 !== 'string' ||
    typeof tamanhoBytes !== 'number'
  ) {
    throw new Error('Registro de snapshot inválido.');
  }
  return {
    backupEm: lerDataBackup(valor['backupEm']),
    armazenadoEm,
    nomeArquivo,
    sha256,
    tamanhoBytes,
  };
}

function lerDataBackup(valor: unknown): string | null {
  return typeof valor === 'string' && Number.isFinite(Date.parse(valor)) ? valor : null;
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function codigoErro(erro: unknown): string | undefined {
  return ehRegistro(erro) && typeof erro['code'] === 'string' ? erro['code'] : undefined;
}
