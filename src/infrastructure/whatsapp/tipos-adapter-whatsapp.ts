import type { ClienteWhatsappWeb } from './cliente-whatsapp-controlado';

export type EstadoWhatsappWeb =
  'desconectado' | 'iniciando' | 'aguardando_qr' | 'pronto' | 'falhou';

export type StatusWhatsappWeb = Readonly<{
  estado: EstadoWhatsappWeb;
  mensagensRecebidas: number;
  atualizadoEmMs: number;
  qrDataUrl?: string;
  numeroConectado?: string;
  ultimaMensagemRecebidaEmMs?: number;
  erro?: string;
}>;

export type EntradaEnvioManualWhatsapp = Readonly<{
  telefone: string;
  mensagem: string;
}>;

export type ComprovanteEnvioManualWhatsapp = Readonly<{
  resultado: 'aceito_pelo_adapter';
  aceitoEmMs: number;
  identificadorExterno?: string;
}>;

export type CodigoFalhaWhatsappWeb =
  | 'CANAL_INDISPONIVEL'
  | 'ENVIO_EM_ANDAMENTO'
  | 'FALHA_ENCERRAMENTO'
  | 'FALHA_INICIALIZACAO'
  | 'FALHA_VALIDACAO_DESTINATARIO'
  | 'MENSAGEM_INVALIDA'
  | 'MIDIA_INVALIDA'
  | 'NUMERO_SEM_WHATSAPP'
  | 'RESULTADO_INDETERMINADO'
  | 'TELEFONE_INVALIDO';

export type ConfiguracaoAdapterWhatsappWeb = Readonly<{
  diretorioMidias?: string;
  identificadorSessao: string;
  diretorioSessoes: string;
  tempoLimiteInicializacaoMs?: number;
  tempoLimiteEnvioMs?: number;
}>;

export type DependenciasAdapterWhatsappWeb = Readonly<{
  agora: () => number;
  criarCliente: (entrada: {
    clientId: string;
    diretorioSessoes: string;
    executavelNavegador: string;
  }) => ClienteWhatsappWeb;
  gerarQrDataUrl: (qr: string) => Promise<string>;
  prepararDiretorio: (diretorio: string) => Promise<void>;
  resolverExecutavelNavegador: () => Promise<string>;
}>;
