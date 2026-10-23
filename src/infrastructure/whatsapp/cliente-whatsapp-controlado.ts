export type OpcoesEnvioSeguro = Readonly<{
  linkPreview: false;
  sendSeen: false;
  verificarVigencia?: () => Promise<void>;
}>;
export type MidiaWhatsapp = Readonly<{ dadosBase64: string; mime: string; nomeArquivo: string }>;

export type MensagemRecebidaClienteWhatsapp = Readonly<{
  corpo: string;
  correlacao: string;
  possuiMidia: boolean;
  recebidaEmSegundos: number;
  remetente: string;
  tipo: string;
}>;

export interface ClienteWhatsappWeb {
  aoEnviarMensagemHumana?(
    observador: (mensagem: MensagemHumanaClienteWhatsapp) => Promise<void>,
  ): void;
  aguardarIntervencoesHumanas?(): Promise<void>;
  notificarEnvioManual?(destinatario: string, correlacao: string): Promise<void>;
  aoQr(observador: (qr: string) => void): void;
  aoPronto(observador: () => void): void;
  aoFalharAutenticacao(observador: () => void): void;
  aoDesconectar(observador: () => void): void;
  aoFalhaInterna(observador: () => void): void;
  aoReceberMensagem(observador: (mensagem: MensagemRecebidaClienteWhatsapp) => void): void;
  inicializar(): Promise<void>;
  obterNumeroConectado(): string | null;
  resolverNumeroRegistrado(identificador: string): Promise<string | null>;
  resolverTelefoneContato?(identificador: string): Promise<string | null>;
  enviarTexto(
    identificador: string,
    mensagem: string,
    opcoes: OpcoesEnvioSeguro,
  ): Promise<string | undefined>;
  enviarMidia(
    identificador: string,
    midia: MidiaWhatsapp,
    legenda: string,
    opcoes: OpcoesEnvioSeguro,
  ): Promise<string | undefined>;
  removerOuvintes(): void;
  encerrar(): Promise<void>;
}
export type MensagemHumanaClienteWhatsapp = Readonly<{
  destinatario: string;
  correlacao: string;
  emitidaEmSegundos: number;
}>;
