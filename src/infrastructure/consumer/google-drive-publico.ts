/* eslint-disable max-lines -- Parser e download compartilham a validação estrita da origem. */
import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename as fsRename, rm } from 'node:fs/promises';
import { dirname, join, win32 } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { BackupDrive, ValidacaoDownloadDrive } from '@contracts/operacoes-integracoes';

const LIMITE_HTML = 8 * 1024 * 1024;
const LIMITE_DOWNLOAD = 2 * 1024 * 1024 * 1024;
const TIPO_PASTA = 'application/vnd.google-apps.folder';

export class FalhaDrivePublico extends Error {
  constructor(
    readonly codigo: string,
    message: string,
  ) {
    super(message);
    this.name = 'FalhaDrivePublico';
  }
}

export async function consultarBackupDrivePublico(
  link: string,
  opcoes: Readonly<{ fetch?: typeof fetch; sinal?: AbortSignal; timeoutMs?: number }> = {},
): Promise<BackupDrive> {
  const origem = analisarLinkDrive(link);
  if (origem.tipo === 'arquivo') {
    return {
      origem: 'arquivo',
      nomeArquivo: null,
      alteradoEm: null,
      tamanhoBytes: null,
      horarioBackup: null,
      urlArquivo: criarUrlArquivo(origem.id),
    };
  }

  const arquivos = await listarPastaPublica(origem.id, opcoes);
  const recente = selecionarBackupRecente(arquivos);
  return {
    origem: 'pasta',
    nomeArquivo: recente.nomeArquivo,
    alteradoEm: recente.alteradoEm,
    tamanhoBytes: recente.tamanhoBytes,
    horarioBackup: recente.horarioBackup,
    urlArquivo: criarUrlArquivo(recente.id),
  };
}

export async function validarDownloadBackupDrivePublico(
  link: string,
  diretorioTemporario: string,
  opcoes: Readonly<{
    fetch?: typeof fetch;
    limiteBytes?: number;
    sinal?: AbortSignal;
    timeoutMs?: number;
  }> = {},
): Promise<ValidacaoDownloadDrive> {
  const origem = analisarLinkDrive(link);
  const arquivoId =
    origem.tipo === 'arquivo'
      ? origem.id
      : analisarLinkDrive((await consultarBackupDrivePublico(link, opcoes)).urlArquivo).id;
  const arquivoTemporario = join(diretorioTemporario, `${randomUUID()}.backup`);
  try {
    const { sha256, tamanhoBytes } = await baixarArquivoDrive(arquivoId, arquivoTemporario, opcoes);
    return { sha256, tamanhoBytes };
  } finally {
    await rm(arquivoTemporario, { force: true });
  }
}

export type BackupDriveBaixado = Readonly<{
  backupEm?: string | null;
  caminhoArquivo: string;
  nomeArquivo: string;
  sha256: string;
  tamanhoBytes: number;
}>;

export async function baixarBackupDrivePublico(
  link: string,
  diretorioDestino: string,
  opcoes: Readonly<{
    fetch?: typeof fetch;
    limiteBytes?: number;
    sinal?: AbortSignal;
    timeoutMs?: number;
  }> = {},
): Promise<BackupDriveBaixado> {
  const backup = await consultarBackupDrivePublico(link, opcoes);
  const arquivoId = analisarLinkDrive(backup.urlArquivo).id;
  const temporario = join(diretorioDestino, `${randomUUID()}.part`);
  try {
    const validacao = await baixarArquivoDrive(arquivoId, temporario, opcoes);
    const nomeArquivo = nomeSeguro(backup.nomeArquivo) ?? validacao.nomeArquivo ?? 'backup.backup';
    const caminhoArquivo = join(diretorioDestino, `${validacao.sha256}.backup`);
    await mkdir(diretorioDestino, { recursive: true });
    try {
      await fsRename(temporario, caminhoArquivo);
    } catch (erro) {
      if (codigoErro(erro) !== 'EEXIST') throw erro;
      await rm(temporario, { force: true });
    }
    return {
      caminhoArquivo,
      backupEm: backup.horarioBackup ?? horarioDoNome(nomeArquivo)?.iso ?? null,
      nomeArquivo,
      sha256: validacao.sha256,
      tamanhoBytes: validacao.tamanhoBytes,
    };
  } catch (erro) {
    await rm(temporario, { force: true });
    if (erro instanceof FalhaDrivePublico) throw erro;
    throw new FalhaDrivePublico('DRIVE_DOWNLOAD_FALHOU', 'Não foi possível baixar o backup.');
  }
}

type OrigemDrive = Readonly<{ tipo: 'arquivo' | 'pasta'; id: string }>;

type ArquivoDrive = Readonly<{
  id: string;
  nomeArquivo: string;
  alteradoEm: string | null;
  tamanhoBytes: number | null;
  horarioBackup: string | null;
  instanteSelecao: number | null;
}>;

export function analisarLinkDrive(link: string): OrigemDrive {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    throw new FalhaDrivePublico('DRIVE_URL_INVALIDA', 'Informe um link válido do Google Drive.');
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (url.protocol !== 'https:' || host !== 'drive.google.com' || link.length > 2_048) {
    throw new FalhaDrivePublico(
      'DRIVE_URL_INVALIDA',
      'Use um link HTTPS compartilhado pelo Google Drive.',
    );
  }

  const pasta = /\/(?:drive(?:\/u\/\d+)?\/)?folders\/([^/]+)/i.exec(url.pathname)?.[1];
  if (pasta !== undefined) return { tipo: 'pasta', id: validarId(pasta) };

  const arquivo = /\/file\/d\/([^/]+)/i.exec(url.pathname)?.[1] ?? url.searchParams.get('id');
  if (arquivo !== null) {
    return { tipo: 'arquivo', id: validarId(arquivo) };
  }
  throw new FalhaDrivePublico('DRIVE_URL_INVALIDA', 'O link não identifica uma pasta ou arquivo.');
}

export function analisarHtmlPastaPublica(html: string): ArquivoDrive[] {
  const payload = lerPayload(extrairPayloadCodificado(html));
  const continuacoes = Array.isArray(payload[4]) ? payload[4] : [];
  if (continuacoes.some(temContinuacao)) {
    throw new FalhaDrivePublico(
      'DRIVE_LISTA_INCOMPLETA',
      'A pasta excede a listagem pública. Mantenha até 50 itens ou informe o arquivo mais recente.',
    );
  }
  return payload[0]
    .map(converterItem)
    .filter((arquivo): arquivo is ArquivoDrive => arquivo !== null);
}

function extrairPayloadCodificado(html: string): string {
  const marcador = "window['_DRIVE_ivd']";
  const inicio = html.indexOf(marcador);
  if (inicio < 0) {
    throw new FalhaDrivePublico(
      'DRIVE_PASTA_NAO_PUBLICA',
      'Não foi possível listar a pasta. Libere o acesso para quem possui o link.',
    );
  }
  const atribuicao = html.indexOf('=', inicio + marcador.length);
  let aspas = atribuicao + 1;
  while (/\s/.test(html[aspas] ?? '')) aspas += 1;
  const delimitador = html[aspas];
  if (atribuicao < 0 || (delimitador !== "'" && delimitador !== '"')) {
    throw formatoAlterado();
  }

  let escapado = false;
  let fim = -1;
  for (let indice = aspas + 1; indice < html.length; indice += 1) {
    const caractere = html[indice];
    if (escapado) {
      escapado = false;
    } else if (caractere === '\\') {
      escapado = true;
    } else if (caractere === delimitador) {
      fim = indice;
      break;
    }
  }
  if (fim < 0) throw formatoAlterado();

  return html.slice(aspas + 1, fim);
}

function lerPayload(valor: string): [unknown[], ...unknown[]] {
  let payload: unknown;
  try {
    payload = JSON.parse(decodificarStringJavascript(valor));
  } catch (erro) {
    if (erro instanceof FalhaDrivePublico) throw erro;
    throw formatoAlterado();
  }
  if (!Array.isArray(payload) || (payload[0] !== null && !Array.isArray(payload[0]))) {
    throw formatoAlterado();
  }

  return payload as [unknown[], ...unknown[]];
}

export function selecionarBackupRecente(arquivos: ArquivoDrive[]): ArquivoDrive {
  if (arquivos.length === 0) {
    throw new FalhaDrivePublico(
      'DRIVE_SEM_BACKUP',
      'A pasta não contém backups FB, FBCONSUMER, FBK, GBK, BAK ou BACKUP.',
    );
  }
  const [primeiro] = [...arquivos].sort((a, b) => {
    const porBackup = (b.instanteSelecao ?? -Infinity) - (a.instanteSelecao ?? -Infinity);
    if (porBackup !== 0) return porBackup;
    return b.nomeArquivo.localeCompare(a.nomeArquivo, 'pt-BR');
  });
  if (primeiro === undefined) throw formatoAlterado();
  return primeiro;
}

async function listarPastaPublica(
  id: string,
  opcoes: Readonly<{ fetch?: typeof fetch; sinal?: AbortSignal; timeoutMs?: number }>,
): Promise<ArquivoDrive[]> {
  const buscar = opcoes.fetch ?? globalThis.fetch;
  const controle = new AbortController();
  const temporizador = setTimeout(() => {
    controle.abort();
  }, opcoes.timeoutMs ?? 30_000);
  try {
    const resposta = await buscar(`https://drive.google.com/drive/folders/${validarId(id)}`, {
      cache: 'no-store',
      redirect: 'follow',
      signal: sinalComTimeout(controle.signal, opcoes.sinal),
      headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': 'Painel-vHUB/0.1' },
    });
    if (!resposta.ok) {
      throw new FalhaDrivePublico(
        'DRIVE_HTTP',
        `O Google Drive recusou a listagem (HTTP ${String(resposta.status)}).`,
      );
    }
    validarRespostaDrive(resposta);
    const tamanho = Number(resposta.headers.get('content-length') ?? 0);
    if (tamanho > LIMITE_HTML) throw pastaMuitoGrande();
    const html = await resposta.text();
    if (Buffer.byteLength(html) > LIMITE_HTML) throw pastaMuitoGrande();
    return analisarHtmlPastaPublica(html);
  } catch (erro) {
    throw classificarFalhaConsulta(erro, opcoes.sinal);
  } finally {
    clearTimeout(temporizador);
  }
}

function classificarFalhaConsulta(
  erro: unknown,
  sinal: AbortSignal | undefined,
): FalhaDrivePublico {
  if (erro instanceof FalhaDrivePublico) return erro;
  if (sinal?.aborted) {
    return new FalhaDrivePublico('DRIVE_CANCELADO', 'Consulta do Google Drive cancelada.');
  }
  if (erro instanceof Error && erro.name === 'AbortError') {
    return new FalhaDrivePublico('DRIVE_TIMEOUT', 'A consulta da pasta excedeu o tempo limite.');
  }
  return new FalhaDrivePublico(
    'DRIVE_FALHOU',
    'Não foi possível consultar a pasta do Google Drive.',
  );
}

function validarRespostaDrive(resposta: Response): void {
  const host = new URL(resposta.url).hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'drive.google.com') {
    throw new FalhaDrivePublico(
      'DRIVE_PASTA_NAO_PUBLICA',
      'A pasta redirecionou para uma página de acesso.',
    );
  }
  const tipo = resposta.headers.get('content-type')?.toLowerCase() ?? '';
  if (tipo !== '' && !tipo.includes('text/html') && !tipo.includes('application/xhtml+xml')) {
    throw formatoAlterado();
  }
}

function converterItem(item: unknown): ArquivoDrive | null {
  if (!Array.isArray(item)) return null;
  if (item[3] === TIPO_PASTA) return null;
  const nome = nomeSeguro(item[2]);
  if (nome === null) return null;
  if (/\.(?:fbconsumer|fb|fbk|gbk|bak|backup)$/i.exec(nome) === null) return null;
  const id = tentarValidarId(item[0]);
  if (id === null) return null;
  const alteradoEm = epochParaIso(item[10]);
  const horarioNome = horarioDoNome(nome);
  const tamanho = Number(item[13]);
  return {
    id,
    nomeArquivo: nome,
    alteradoEm,
    tamanhoBytes: tamanhoSeguro(tamanho),
    horarioBackup: horarioNome?.iso ?? null,
    instanteSelecao: instanteDoBackup(horarioNome, alteradoEm),
  };
}

function decodificarStringJavascript(valor: string): string {
  let saida = '';
  for (let indice = 0; indice < valor.length; indice += 1) {
    const caractere = valor[indice];
    if (caractere === undefined) break;
    if (caractere !== '\\') {
      saida += caractere;
      continue;
    }
    const escape = valor[++indice];
    if (escape === undefined) throw formatoAlterado();
    if (escape === 'x' || escape === 'u') {
      const tamanho = escape === 'x' ? 2 : 4;
      const hex = valor.slice(indice + 1, indice + 1 + tamanho);
      if (!new RegExp(`^[0-9a-f]{${String(tamanho)}}$`, 'i').test(hex)) throw formatoAlterado();
      saida += String.fromCharCode(Number.parseInt(hex, 16));
      indice += tamanho;
      continue;
    }
    const simples: Readonly<Record<string, string>> = {
      b: '\b',
      f: '\f',
      n: '\n',
      r: '\r',
      t: '\t',
      v: '\v',
      0: '\0',
    };
    saida += simples[escape] ?? escape;
  }
  return saida;
}

export function horarioDoNome(nome: string): Readonly<{ iso: string; instante: number }> | null {
  const partes = /^bkp[^/\\]*?(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/i.exec(nome);
  if (partes === null) return null;
  const ano = partes[1];
  const mes = partes[2];
  const dia = partes[3];
  const hora = partes[4];
  const minuto = partes[5];
  const segundo = partes[6];
  if (
    ano === undefined ||
    mes === undefined ||
    dia === undefined ||
    hora === undefined ||
    minuto === undefined ||
    segundo === undefined
  ) {
    return null;
  }
  const iso = `${ano}-${mes}-${dia}T${hora}:${minuto}:${segundo}-03:00`;
  const instante = Date.parse(iso);
  if (!Number.isFinite(instante)) return null;
  const dataLocal = new Date(instante - 3 * 60 * 60 * 1000).toISOString().slice(0, 19);
  return dataLocal === iso.slice(0, 19) ? { iso, instante } : null;
}

function epochParaIso(valor: unknown): string | null {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0) return null;
  const data = new Date(numero);
  return Number.isFinite(data.getTime()) ? data.toISOString() : null;
}

function nomeSeguro(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  let semControles = '';
  for (const caractere of valor.normalize('NFC')) {
    const codigo = caractere.charCodeAt(0);
    if (codigo > 31 && codigo !== 127) semControles += caractere;
  }
  const nome = win32.basename(semControles.trim());
  return nome === '' || nome === '.' || nome === '..' ? null : nome.slice(0, 240);
}

function nomeDoCabecalho(cabecalho: string | null): string | null {
  if (!cabecalho || cabecalho.length > 4096) return null;
  const codificado = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(cabecalho)?.[1];
  if (codificado !== undefined) {
    try {
      return nomeSeguro(decodeURIComponent(codificado.trim()));
    } catch {
      return null;
    }
  }
  const nome = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(cabecalho);
  return nomeSeguro(nome?.[1] ?? nome?.[2]);
}

function temContinuacao(valor: unknown): boolean {
  return (
    Array.isArray(valor) && Number(valor[1]) > 0 && typeof valor[3] === 'string' && valor[3] !== ''
  );
}

function validarId(valor: unknown): string {
  if (typeof valor !== 'string' || !/^[A-Za-z0-9_-]{10,200}$/.test(valor)) {
    throw new FalhaDrivePublico('DRIVE_ID_INVALIDO', 'O identificador do Google Drive é inválido.');
  }
  return valor;
}

function tentarValidarId(valor: unknown): string | null {
  try {
    return validarId(valor);
  } catch {
    return null;
  }
}

function tamanhoSeguro(tamanho: number): number | null {
  return Number.isSafeInteger(tamanho) && tamanho >= 0 ? tamanho : null;
}

function instanteDoBackup(
  horario: Readonly<{ instante: number }> | null,
  alteradoEm: string | null,
): number | null {
  if (horario !== null) return horario.instante;
  return alteradoEm === null ? null : Date.parse(alteradoEm);
}

function criarUrlArquivo(id: string): string {
  return `https://drive.google.com/file/d/${validarId(id)}/view`;
}

function criarUrlDownload(id: string): string {
  return `https://drive.usercontent.google.com/download?id=${validarId(id)}&export=download&confirm=t`;
}

function validarRespostaDownload(resposta: Response, limiteBytes: number): void {
  if (!resposta.ok) {
    throw new FalhaDrivePublico(
      'DRIVE_DOWNLOAD_HTTP',
      `O Google Drive recusou o download (HTTP ${String(resposta.status)}).`,
    );
  }
  const host = new URL(resposta.url).hostname.toLowerCase();
  if (host !== 'drive.usercontent.google.com' && host !== 'drive.google.com') {
    throw new FalhaDrivePublico(
      'DRIVE_DOWNLOAD_REDIRECT',
      'O download redirecionou para host não autorizado.',
    );
  }
  const tipo = resposta.headers.get('content-type')?.toLowerCase() ?? '';
  if (tipo.includes('text/html')) {
    throw new FalhaDrivePublico(
      'DRIVE_DOWNLOAD_HTML',
      'O Google Drive retornou uma página em vez do backup.',
    );
  }
  const tamanho = Number(resposta.headers.get('content-length') ?? 0);
  if (tamanho > limiteBytes) {
    throw new FalhaDrivePublico('DRIVE_DOWNLOAD_GRANDE', 'O backup excede o limite permitido.');
  }
}

async function gravarEValidarDownload(
  corpo: ReadableStream<Uint8Array>,
  arquivoTemporario: string,
  limiteBytes: number,
): Promise<ValidacaoDownloadDrive> {
  let tamanhoBytes = 0;
  const hash = createHash('sha256');
  const medir = new Transform({
    transform(chunk: Buffer, _codificacao, proximo) {
      tamanhoBytes += chunk.length;
      if (tamanhoBytes > limiteBytes) {
        proximo(
          new FalhaDrivePublico('DRIVE_DOWNLOAD_GRANDE', 'O backup excede o limite permitido.'),
        );
        return;
      }
      hash.update(chunk);
      proximo(null, chunk);
    },
  });
  await pipeline(
    Readable.fromWeb(corpo),
    medir,
    createWriteStream(arquivoTemporario, { flags: 'wx', mode: 0o600 }),
  );
  if (tamanhoBytes === 0) {
    throw new FalhaDrivePublico('DRIVE_DOWNLOAD_VAZIO', 'O backup não possui conteúdo.');
  }
  return { tamanhoBytes, sha256: hash.digest('hex') };
}

async function baixarArquivoDrive(
  arquivoId: string,
  arquivoTemporario: string,
  opcoes: Readonly<{
    fetch?: typeof fetch;
    limiteBytes?: number;
    sinal?: AbortSignal;
    timeoutMs?: number;
  }>,
): Promise<ValidacaoDownloadDrive & Readonly<{ nomeArquivo?: string }>> {
  const buscar = opcoes.fetch ?? globalThis.fetch;
  const controle = new AbortController();
  const temporizador = setTimeout(() => {
    controle.abort();
  }, opcoes.timeoutMs ?? 300_000);
  const limiteBytes = opcoes.limiteBytes ?? LIMITE_DOWNLOAD;
  try {
    await mkdir(dirname(arquivoTemporario), { recursive: true });
    const resposta = await buscar(criarUrlDownload(arquivoId), {
      cache: 'no-store',
      redirect: 'follow',
      signal: sinalComTimeout(controle.signal, opcoes.sinal),
    });
    validarRespostaDownload(resposta, limiteBytes);
    if (resposta.body === null) {
      throw new FalhaDrivePublico('DRIVE_DOWNLOAD_VAZIO', 'O backup não possui conteúdo.');
    }
    const validacao = await gravarEValidarDownload(resposta.body, arquivoTemporario, limiteBytes);
    const nomeArquivo = nomeDoCabecalho(resposta.headers.get('content-disposition'));
    return { ...validacao, ...(nomeArquivo === null ? {} : { nomeArquivo }) };
  } catch (erro) {
    if (erro instanceof FalhaDrivePublico) throw erro;
    if (opcoes.sinal?.aborted) {
      throw new FalhaDrivePublico('DRIVE_CANCELADO', 'Download do backup cancelado.');
    }
    if (erro instanceof Error && erro.name === 'AbortError') {
      throw new FalhaDrivePublico(
        'DRIVE_DOWNLOAD_TIMEOUT',
        'O download do backup excedeu o tempo limite.',
      );
    }
    throw new FalhaDrivePublico(
      'DRIVE_DOWNLOAD_FALHOU',
      'Não foi possível validar o download do backup.',
    );
  } finally {
    clearTimeout(temporizador);
  }
}

function sinalComTimeout(timeout: AbortSignal, externo: AbortSignal | undefined): AbortSignal {
  return externo === undefined ? timeout : AbortSignal.any([timeout, externo]);
}

function codigoErro(erro: unknown): string | undefined {
  return typeof erro === 'object' &&
    erro !== null &&
    'code' in erro &&
    typeof erro.code === 'string'
    ? erro.code
    : undefined;
}

function formatoAlterado(): FalhaDrivePublico {
  return new FalhaDrivePublico(
    'DRIVE_FORMATO_ALTERADO',
    'O Google Drive alterou a listagem pública.',
  );
}

function pastaMuitoGrande(): FalhaDrivePublico {
  return new FalhaDrivePublico('DRIVE_PASTA_GRANDE', 'A listagem da pasta excede o limite seguro.');
}
