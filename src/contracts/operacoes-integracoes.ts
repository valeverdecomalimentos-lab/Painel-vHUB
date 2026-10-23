import type { PerfilComportamentalCliente } from '../domains/retencao/perfil-comportamental-cliente';
export type { PerfilComportamentalCliente } from '../domains/retencao/perfil-comportamental-cliente';

export const WHATSAPP_STATUS_CHANNEL = 'integracoes:whatsapp:status';
export const WHATSAPP_INICIAR_CHANNEL = 'integracoes:whatsapp:iniciar';
export const WHATSAPP_DESCONECTAR_CHANNEL = 'integracoes:whatsapp:desconectar';
export const WHATSAPP_ENVIAR_TESTE_CHANNEL = 'integracoes:whatsapp:enviar-teste';
export const CONSUMER_DIAGNOSTICAR_CHANNEL = 'integracoes:consumer:diagnosticar';
export const CONSUMER_CONSULTAR_DRIVE_CHANNEL = 'integracoes:consumer:consultar-drive';
export const CONSUMER_VALIDAR_DOWNLOAD_CHANNEL = 'integracoes:consumer:validar-download';
export const CONSUMER_SINCRONIZAR_DRIVE_CHANNEL = 'integracoes:consumer:sincronizar-drive';
export const CONSUMER_VALIDAR_RESTAURACAO_CHANNEL = 'integracoes:consumer:validar-restauracao';
export const CONSUMER_IMPORTAR_SNAPSHOT_CHANNEL = 'integracoes:consumer:importar-snapshot';
export const CONSUMER_LISTAR_CLIENTES_CHANNEL = 'integracoes:consumer:listar-clientes';
export const CONSUMER_LISTAR_PRODUTOS_CHANNEL = 'integracoes:consumer:listar-produtos';
export const CONSUMER_OBTER_PERFIL_CLIENTE_CHANNEL = 'integracoes:consumer:obter-perfil-cliente';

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
  backupEm?: string | null;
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

export type SnapshotConsumerImportado = Readonly<{
  contatosComplementados?: number;
  checksum: string;
  idempotente: boolean;
  importadoEm: string;
  snapshotId: number;
}>;

export type ReferenciaSnapshotConsumer = Readonly<{
  backupEm?: string | null;
  checksumAbreviado: string;
  extraidoEm: string;
  id: number;
  importadoEm: string;
}>;

export type ClienteConsumer = Readonly<{
  endereco?: string | null;
  criadoEm?: string | null;
  telefonePrincipal?: string | null;
  telefoneRecados?: string | null;
  ativo: boolean;
  celular: string | null;
  id: number;
  nome: string;
  saldoAtualContaCorrente: number | null;
  whatsappId: string | null;
}>;

export type ProdutoConsumer = Readonly<{
  ativo: boolean;
  categoria: string | null;
  categoriaId: number | null;
  estoqueAtual: number | null;
  id: number;
  nome: string;
  precoVenda: number | null;
}>;

export type ItemCompraClienteConsumer = Readonly<{
  valorUnitario?: number | null;
  valorTotal?: number | null;
  nomeProduto: string | null;
  produtoId: number | null;
  quantidade: number | null;
}>;

export type CompraClienteConsumer = Readonly<{
  fechadoEm: string | null;
  id: number;
  itens: readonly ItemCompraClienteConsumer[];
  valorTotal: number | null;
}>;

export type MovimentacaoContaClienteConsumer = Readonly<{
  credito: number | null;
  debito: number | null;
  ocorridoEm: string | null;
  pedidoId: number | null;
  saldoFinal: number | null;
}>;

export type ListaProjetadaConsumer<T> = Readonly<{
  registros: readonly T[];
  snapshot: ReferenciaSnapshotConsumer | null;
}>;

export type PerfilClienteConsumer = Readonly<{
  comportamento?: PerfilComportamentalCliente;
  cliente: ClienteConsumer;
  compras: readonly CompraClienteConsumer[];
  movimentacoesConta: readonly MovimentacaoContaClienteConsumer[];
  snapshot: ReferenciaSnapshotConsumer;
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

export function validarIdRegistroConsumer(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0)
    throw new Error('Identificador de registro Consumer inv\u00e1lido.');
  return valor;
}

function textoLimitado(valor: unknown, limite: number): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto.length > 0 && texto.length <= limite ? texto : null;
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
