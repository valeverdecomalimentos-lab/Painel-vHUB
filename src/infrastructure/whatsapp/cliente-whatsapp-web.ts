import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as puppeteer from 'puppeteer';
import QRCode from 'qrcode';
import whatsappWeb from 'whatsapp-web.js';
import type { ClienteWhatsappWeb } from './cliente-whatsapp-controlado';
import { OrigemSaidasWhatsapp } from './origem-saidas-whatsapp';
import { criarObservacaoHumana } from './mensagens-humanas-whatsapp';

const { Client, LocalAuth, MessageMedia } = whatsappWeb;
const LIMITE_ENCERRAMENTO_MS = 10_000;

function candidatosNavegador(): readonly (string | undefined)[] {
  if (process.platform !== 'win32') return [];
  const programFiles = process.env['PROGRAMFILES'];
  const programFilesX86 = process.env['PROGRAMFILES(X86)'];
  const localAppData = process.env['LOCALAPPDATA'];
  return [
    process.env['WHATSAPP_CHROME_PATH'],
    process.env['PUPPETEER_EXECUTABLE_PATH'],
    programFiles && resolve(programFiles, 'Google/Chrome/Application/chrome.exe'),
    programFilesX86 && resolve(programFilesX86, 'Google/Chrome/Application/chrome.exe'),
    localAppData && resolve(localAppData, 'Google/Chrome/Application/chrome.exe'),
    programFiles && resolve(programFiles, 'Microsoft/Edge/Application/msedge.exe'),
    programFilesX86 && resolve(programFilesX86, 'Microsoft/Edge/Application/msedge.exe'),
    localAppData && resolve(localAppData, 'Microsoft/Edge/Application/msedge.exe'),
  ];
}

export async function resolverExecutavelNavegadorReal(): Promise<string> {
  for (const candidato of candidatosNavegador()) {
    if (candidato && existsSync(candidato)) return resolve(candidato);
  }
  const empacotado = await puppeteer.executablePath();
  if (empacotado && existsSync(empacotado)) return resolve(empacotado);
  throw new Error('Chrome ou Edge não foi encontrado para iniciar o WhatsApp.');
}

export function criarClienteReal(entrada: {
  clientId: string;
  diretorioSessoes: string;
  executavelNavegador: string;
}): ClienteWhatsappWeb {
  const encerramento = new AbortController();
  const cliente = new Client({
    authStrategy: new LocalAuth({
      clientId: entrada.clientId,
      dataPath: entrada.diretorioSessoes,
    }),
    puppeteer: { executablePath: entrada.executavelNavegador, signal: encerramento.signal },
  });
  return criarClienteControlado(cliente, encerramento);
}

type ClienteNativoWhatsapp = Readonly<{
  getContactLidAndPhone?(
    identificadores: string[],
  ): Promise<readonly Readonly<{ lid?: string; pn?: string }>[]>;
  destroy(): Promise<void>;
  pupPage?: Readonly<{ evaluate(tarefa: () => void): Promise<void> }> | null;
  getNumberId(identificador: string): Promise<Readonly<{ _serialized: string }> | null>;
  info: Readonly<{ wid: Readonly<{ user: string }> }>;
  initialize(): Promise<void>;
  on(evento: string, observador: (...argumentos: never[]) => void): void;
  removeAllListeners(): void;
  sendMessage(
    identificador: string,
    mensagem: string | InstanceType<typeof MessageMedia>,
    opcoes: Readonly<Record<string, unknown>>,
  ): Promise<Readonly<{ id: Readonly<{ id: string }> }>>;
}>;

function criarClienteControlado(
  cliente: ClienteNativoWhatsapp,
  encerramento: AbortController,
): ClienteWhatsappWeb {
  let removerMonitorRejeicao: (() => void) | null = null;
  let observadorFalhaInterna: (() => void) | null = null;
  const origem = new OrigemSaidasWhatsapp();
  return {
    ...criarObservacaoHumana(cliente, origem, () => observadorFalhaInterna?.()),
    aoQr: (observador) => {
      cliente.on('qr', observador);
    },
    aoPronto: (observador) => {
      cliente.on('ready', observador);
    },
    aoFalharAutenticacao: (observador) => {
      cliente.on('auth_failure', observador);
    },
    aoDesconectar: (observador) => {
      cliente.on('disconnected', observador);
    },
    aoFalhaInterna: (observador) => {
      observadorFalhaInterna = observador;
    },
    aoReceberMensagem: (observador) => {
      observarMensagensRecebidas(cliente, observador);
    },
    inicializar: () => {
      removerMonitorRejeicao ??= monitorarRejeicaoInternaWhatsapp(() => {
        observadorFalhaInterna?.();
      });
      return cliente.initialize();
    },
    obterNumeroConectado: () => {
      const numero = cliente.info.wid.user;
      return numero ? `+${numero}` : null;
    },
    resolverNumeroRegistrado: async (identificador) => {
      const numero = await cliente.getNumberId(identificador);
      return numero?._serialized ?? null;
    },
    resolverTelefoneContato: (identificador) =>
      resolverTelefoneContatoNativo(cliente, identificador),
    ...criarEnviosProgramaticos(cliente, origem),
    removerOuvintes: () => {
      origem.encerrar();
      cliente.removeAllListeners();
    },
    encerrar: async () => {
      try {
        await encerrarClienteReal(cliente, encerramento);
      } finally {
        removerMonitorRejeicao?.();
        removerMonitorRejeicao = null;
      }
    },
  };
}

function criarEnviosProgramaticos(
  cliente: ClienteNativoWhatsapp,
  origem: OrigemSaidasWhatsapp,
): Pick<ClienteWhatsappWeb, 'enviarTexto' | 'enviarMidia'> {
  return {
    enviarTexto: (identificador, mensagem, opcoes) =>
      origem.enviar(async () => {
        const enviada = await cliente.sendMessage(identificador, mensagem, {
          linkPreview: opcoes.linkPreview,
          sendSeen: opcoes.sendSeen,
        });
        return enviada.id.id || undefined;
      }, opcoes.verificarVigencia),
    enviarMidia: (identificador, midia, legenda, opcoes) =>
      enviarMidiaCliente({
        cliente,
        origem,
        identificador,
        legenda,
        midia,
        opcoes,
      }),
  };
}

async function resolverTelefoneContatoNativo(
  cliente: ClienteNativoWhatsapp,
  identificador: string,
): Promise<string | null> {
  const pares = await cliente.getContactLidAndPhone?.([identificador]);
  const par = pares?.length === 1 ? pares[0] : undefined;
  return par?.lid === identificador && typeof par.pn === 'string' && /^\d{8,15}@c\.us$/.test(par.pn)
    ? par.pn.slice(0, -5)
    : null;
}

async function enviarMidiaCliente(entrada: {
  cliente: ClienteNativoWhatsapp;
  origem: OrigemSaidasWhatsapp;
  identificador: string;
  legenda: string;
  midia: Parameters<ClienteWhatsappWeb['enviarMidia']>[1];
  opcoes: Parameters<ClienteWhatsappWeb['enviarMidia']>[3];
}): Promise<string | undefined> {
  const { cliente, origem, identificador, legenda, midia, opcoes } = entrada;
  const conteudo = new MessageMedia(midia.mime, midia.dadosBase64, midia.nomeArquivo);
  if (!cliente.pupPage) throw new Error('O navegador do WhatsApp está indisponível.');
  await cliente.pupPage.evaluate(aplicarCompatibilidadeMidia);
  const enviar = (documento = false) =>
    origem.enviar(async () => {
      const enviada = await cliente.sendMessage(identificador, conteudo, {
        linkPreview: opcoes.linkPreview,
        sendSeen: opcoes.sendSeen,
        caption: legenda,
        ...(documento ? { sendMediaAsDocument: true } : {}),
      });
      return enviada.id.id || undefined;
    }, opcoes.verificarVigencia);
  try {
    return await enviar();
  } catch (erro) {
    if (!/Data passed to getter must include an id property/i.test(String(erro))) throw erro;
    return enviar(true);
  }
}

function aplicarCompatibilidadeMidia(): void {
  const contexto = globalThis as unknown as {
    WWebJS?: {
      processMediaData?: (...argumentos: unknown[]) => Promise<object>;
      compatibilidadeMidiaVhub?: boolean;
    };
  };
  const processador = contexto.WWebJS;
  if (!processador?.processMediaData) throw new Error('Processador de mídia indisponível.');
  if (processador.compatibilidadeMidiaVhub) return;
  const processarOriginal = processador.processMediaData;
  processador.processMediaData = async (...argumentos) => {
    const midia = await processarOriginal.apply(processador, argumentos);
    const identificador = Object.getOwnPropertyDescriptor(midia, '__x_id');
    if (identificador?.enumerable) {
      Object.defineProperty(midia, '__x_id', { ...identificador, enumerable: false });
    }
    return midia;
  };
  processador.compatibilidadeMidiaVhub = true;
}

function observarMensagensRecebidas(
  cliente: ClienteNativoWhatsapp,
  observador: (mensagem: {
    corpo: string;
    correlacao: string;
    possuiMidia: boolean;
    recebidaEmSegundos: number;
    remetente: string;
    tipo: string;
  }) => void,
): void {
  cliente.on('message', (mensagem) => {
    const recebida = mensagem as unknown as MensagemNativaRecebida & Readonly<{ fromMe: boolean }>;
    if (recebida.fromMe) return;
    publicarMensagemRecebida(recebida, recebida.from, observador);
  });
}

type MensagemNativaRecebida = Readonly<{
  body: string;
  from: string;
  hasMedia: boolean;
  id?: Readonly<{ _serialized?: unknown }>;
  timestamp: number;
  type: string;
}>;

function publicarMensagemRecebida(
  recebida: MensagemNativaRecebida,
  remetente: string,
  observador: Parameters<ClienteWhatsappWeb['aoReceberMensagem']>[0],
): void {
  const correlacao = recebida.id?._serialized;
  if (typeof correlacao !== 'string' || !correlacao.trim()) {
    process.emitWarning(
      'Mensagem recebida sem chave verificável; confira a compatibilidade do WhatsApp.',
      {
        code: 'CORRELACAO_WHATSAPP_INVALIDA',
      },
    );
    return;
  }
  observador({
    corpo: recebida.body,
    correlacao,
    possuiMidia: recebida.hasMedia,
    recebidaEmSegundos: recebida.timestamp,
    remetente,
    tipo: recebida.type,
  });
}

export function monitorarRejeicaoInternaWhatsapp(observador: () => void): () => void {
  const tratar = (motivo: unknown): void => {
    if (ehRejeicaoInternaWhatsapp(motivo)) {
      observador();
      return;
    }
    process.emitWarning('Rejeição não tratada fora do adapter do WhatsApp.', {
      code: 'REJEICAO_NAO_TRATADA',
    });
  };
  process.on('unhandledRejection', tratar);
  return () => process.off('unhandledRejection', tratar);
}

function ehRejeicaoInternaWhatsapp(motivo: unknown): boolean {
  return motivo instanceof Error && /(?:^|[\\/])whatsapp-web\.js[\\/]/.test(motivo.stack ?? '');
}

async function encerrarClienteReal(
  cliente: { destroy(): Promise<void> },
  encerramento: AbortController,
): Promise<void> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_resolve, reject) => {
    temporizador = setTimeout(() => {
      reject(new Error('O navegador do WhatsApp excedeu o tempo limite de encerramento.'));
    }, LIMITE_ENCERRAMENTO_MS);
    temporizador.unref();
  });
  try {
    await Promise.race([cliente.destroy(), limite]);
  } finally {
    clearTimeout(temporizador);
    encerramento.abort();
  }
}

export function gerarQrDataUrlReal(qr: string): Promise<string> {
  return QRCode.toDataURL(qr, { width: 280, margin: 1 });
}

export async function prepararDiretorioReal(diretorio: string): Promise<void> {
  await mkdir(diretorio, { recursive: true });
}
