export const WHATSAPP_STATUS_CHANNEL = 'integracoes:whatsapp:status';
export const WHATSAPP_INICIAR_CHANNEL = 'integracoes:whatsapp:iniciar';
export const WHATSAPP_DESCONECTAR_CHANNEL = 'integracoes:whatsapp:desconectar';
export const WHATSAPP_ENVIAR_TESTE_CHANNEL = 'integracoes:whatsapp:enviar-teste';
export const CONSUMER_DIAGNOSTICAR_CHANNEL = 'integracoes:consumer:diagnosticar';
export const CONSUMER_CONSULTAR_DRIVE_CHANNEL = 'integracoes:consumer:consultar-drive';
export const CONSUMER_VALIDAR_DOWNLOAD_CHANNEL = 'integracoes:consumer:validar-download';
export const CONSUMER_SINCRONIZAR_DRIVE_CHANNEL = 'integracoes:consumer:sincronizar-drive';
export const CONSUMER_VALIDAR_RESTAURACAO_CHANNEL = 'integracoes:consumer:validar-restauracao';

export type EstadoWhatsapp = 'desconectado' | 'iniciando' | 'aguardando_qr' | 'pronto' | 'falhou';

export type StatusWhatsapp = Readonly<{
  estado: EstadoWhatsapp;
  qrDataUrl: string | null;
  numeroConectado: string | null;
  ultimoErro: string | null;
  mensagensRecebidas: number;
  ultimaMensagemRecebidaEm: string | null;
  atualizadoEm: string;
}>;

export type EnvioTesteWhatsapp = Readonly<{
  telefone: string;
  mensagem: string;
  confirmado: true;
}>;

export type ComprovanteEnvioTeste = Readonly<{
  mensagemId: string | null;
  telefoneMascarado: string;
  enviadoEm: string;
}>;

export type DiagnosticoFirebird = Readonly<{
  disponivel: boolean;
  versaoPrincipal: 4 | 5 | null;
  diretorioBinarios: string | null;
  detalhe: string;
}>;

export type BackupDrive = Readonly<{
  origem: 'arquivo' | 'pasta';
  nomeArquivo: string | null;
  alteradoEm: string | null;
  tamanhoBytes: number | null;
  horarioBackup: string | null;
  urlArquivo: string;
}>;

export type ValidacaoDownloadDrive = Readonly<{
  tamanhoBytes: number;
  sha256: string;
}>;

export type SnapshotConsumerDrive = Readonly<{
  armazenadoEm: string;
  nomeArquivo: string;
  sha256: string;
  situacao: 'novo' | 'duplicado';
  tamanhoBytes: number;
}>;

export type RestauracaoConsumer = Readonly<{
  formato: 'backup-firebird' | 'copia-banco-firebird';
  restauradoEm: string;
}>;

export type FalhaOperacao = Readonly<{
  codigo: string;
  mensagem: string;
}>;

export type ResultadoOperacao<T> =
  Readonly<{ ok: true; valor: T }> | Readonly<{ ok: false; erro: FalhaOperacao }>;

export function validarEnvioTesteWhatsapp(valor: unknown): EnvioTesteWhatsapp {
  if (!ehRegistro(valor)) throw new Error('Dados de envio inválidos.');

  const telefone = textoLimitado(valor['telefone'], 24);
  const mensagem = textoLimitado(valor['mensagem'], 2_000);
  if (telefone === null || mensagem === null || valor['confirmado'] !== true) {
    throw new Error('Confirme o telefone e a mensagem antes do envio.');
  }

  return { telefone, mensagem, confirmado: true };
}

export function validarLinkDrive(valor: unknown): string {
  const link = textoLimitado(valor, 2_048);
  if (link === null) throw new Error('Informe o link compartilhado do Google Drive.');
  return link;
}

function textoLimitado(valor: unknown, limite: number): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto.length > 0 && texto.length <= limite ? texto : null;
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
