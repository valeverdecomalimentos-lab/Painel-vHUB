/* eslint-disable max-lines -- sessão e eventos do mesmo adapter permanecem coesos */
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { MensagemSaidaAtendimento } from '@contracts/index';
import type { SaidaCampanha } from '@contracts/operacao-campanhas';
type SaidaWhatsapp = Pick<
  MensagemSaidaAtendimento,
  'contatoId' | 'conteudo' | 'sessaoCanalId' | 'validaAteEmMs'
>;
import {
  criarClienteReal,
  gerarQrDataUrlReal,
  prepararDiretorioReal,
  resolverExecutavelNavegadorReal,
} from './cliente-whatsapp-web';
import type {
  ClienteWhatsappWeb,
  MensagemRecebidaClienteWhatsapp,
  OpcoesEnvioSeguro,
} from './cliente-whatsapp-controlado';
import {
  normalizarMensagemRecebida,
  normalizarMensagemHumana,
  type MensagemWhatsappHumana,
  type MensagemWhatsappRecebida,
} from './mensagem-recebida-whatsapp';
import { limitarTempo } from './tempo-limite-whatsapp';
import { carregarMidiaCardapio, enviarMidiaWhatsapp } from './envio-midia-whatsapp';
import type {
  CodigoFalhaWhatsappWeb,
  ComprovanteEnvioManualWhatsapp,
  ConfiguracaoAdapterWhatsappWeb,
  DependenciasAdapterWhatsappWeb,
  EntradaEnvioManualWhatsapp,
  EstadoWhatsappWeb,
  StatusWhatsappWeb,
} from './tipos-adapter-whatsapp';

export type { ClienteWhatsappWeb } from './cliente-whatsapp-controlado';
export type { DependenciasAdapterWhatsappWeb, StatusWhatsappWeb } from './tipos-adapter-whatsapp';

export class FalhaWhatsappWeb extends Error {
  readonly codigo: CodigoFalhaWhatsappWeb;

  constructor(codigo: CodigoFalhaWhatsappWeb, mensagem: string) {
    super(mensagem);
    this.name = 'FalhaWhatsappWeb';
    this.codigo = codigo;
  }
}

const OPÇÕES_ENVIO_SEGURO: OpcoesEnvioSeguro = Object.freeze({
  linkPreview: false,
  sendSeen: false,
});
const LIMITE_INICIALIZACAO_MS = 60_000;
const LIMITE_ENVIO_MS = 30_000;
const LIMITE_MENSAGEM = 4_096;

const DEPENDENCIAS_PADRAO: DependenciasAdapterWhatsappWeb = {
  agora: Date.now,
  criarCliente: criarClienteReal,
  gerarQrDataUrl: gerarQrDataUrlReal,
  prepararDiretorio: prepararDiretorioReal,
  resolverExecutavelNavegador: resolverExecutavelNavegadorReal,
};

function validarIdentificadorSessao(identificadorSessao: string): string {
  const normalizado = identificadorSessao.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(normalizado)) {
    throw new FalhaWhatsappWeb('FALHA_INICIALIZACAO', 'Identificador da sessão inválido.');
  }
  return normalizado;
}

function normalizarTelefone(telefone: string): string | null {
  if (telefone.includes('@')) return null;
  let digitos = telefone.replace(/\D/g, '');
  if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
  return digitos.length >= 12 && digitos.length <= 13 ? `${digitos}@c.us` : null;
}

function diagnosticarFalhaInicializacao(erro: unknown): string {
  if (erro instanceof FalhaWhatsappWeb) return erro.message;
  const codigo =
    erro !== null && typeof erro === 'object' && 'code' in erro ? erro.code : undefined;
  const detalhe = erro instanceof Error ? erro.message : '';
  if (codigo === 'EACCES' || codigo === 'EPERM')
    return 'O WhatsApp não conseguiu acessar o navegador ou a sessão local. Confira as permissões do Windows.';
  if (
    codigo === 'EBUSY' ||
    /SingletonLock|profile.*in use|user data directory.*in use/iu.test(detalhe)
  )
    return 'A sessão local do WhatsApp está em uso por outro processo. Feche a outra janela antes de reconectar.';
  if (/Chrome ou Edge não foi encontrado|Failed to launch|Browser was not found/iu.test(detalhe))
    return 'O navegador não iniciou. Confira a instalação do Chrome ou Edge e tente novamente.';
  if (
    /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|Navigation timeout/iu.test(
      detalhe,
    )
  )
    return 'O WhatsApp Web não respondeu. Confira a conexão com a internet e tente novamente.';
  return 'A inicialização do WhatsApp falhou. Confira Chrome ou Edge, internet e outra sessão aberta antes de tentar novamente.';
}

export class AdapterWhatsappWeb {
  private readonly instanciaId = randomUUID();
  private readonly clientId: string;
  private readonly dependencias: DependenciasAdapterWhatsappWeb;
  private readonly diretorioSessoes: string;
  private readonly diretorioMidias: string | undefined;
  private readonly observadores = new Set<(status: StatusWhatsappWeb) => void>();
  private readonly observadoresMensagem = new Set<(mensagem: MensagemWhatsappRecebida) => void>();
  private readonly observadoresHumanos = new Set<
    (mensagem: MensagemWhatsappHumana) => Promise<void>
  >();
  private readonly contatosLidRecebidos = new Set<string>();
  private readonly tempoLimiteInicializacaoMs: number;
  private readonly tempoLimiteEnvioMs: number;
  private cliente: ClienteWhatsappWeb | null = null;
  private estado: EstadoWhatsappWeb = 'desconectado';
  private erro: string | undefined;
  private envioEmAndamento = false;
  private geracao = 0;
  private mensagensRecebidas = 0;
  private numeroConectado: string | undefined;
  private qrDataUrl: string | undefined;
  private versaoQr = 0;
  private promessaInicio: Promise<StatusWhatsappWeb> | null = null;
  private temporizadorInicializacao: ReturnType<typeof setTimeout> | undefined;
  private ultimaMensagemRecebidaEmMs: number | undefined;
  private atualizadoEmMs: number;

  constructor(
    configuracao: ConfiguracaoAdapterWhatsappWeb,
    dependencias: Partial<DependenciasAdapterWhatsappWeb> = {},
  ) {
    this.clientId = `vhub-${validarIdentificadorSessao(configuracao.identificadorSessao)}`;
    this.diretorioSessoes = resolve(configuracao.diretorioSessoes);
    this.diretorioMidias = configuracao.diretorioMidias
      ? resolve(configuracao.diretorioMidias)
      : undefined;
    this.tempoLimiteInicializacaoMs =
      configuracao.tempoLimiteInicializacaoMs ?? LIMITE_INICIALIZACAO_MS;
    this.tempoLimiteEnvioMs = configuracao.tempoLimiteEnvioMs ?? LIMITE_ENVIO_MS;
    this.dependencias = { ...DEPENDENCIAS_PADRAO, ...dependencias };
    this.atualizadoEmMs = this.dependencias.agora();
  }

  consultarStatus(): StatusWhatsappWeb {
    return {
      estado: this.estado,
      mensagensRecebidas: this.mensagensRecebidas,
      atualizadoEmMs: this.atualizadoEmMs,
      ...(this.qrDataUrl ? { qrDataUrl: this.qrDataUrl } : {}),
      ...(this.numeroConectado ? { numeroConectado: this.numeroConectado } : {}),
      ...(this.ultimaMensagemRecebidaEmMs === undefined
        ? {}
        : { ultimaMensagemRecebidaEmMs: this.ultimaMensagemRecebidaEmMs }),
      ...(this.erro ? { erro: this.erro } : {}),
    };
  }

  observarStatus(observador: (status: StatusWhatsappWeb) => void): () => void {
    this.observadores.add(observador);
    observador(this.consultarStatus());
    return () => this.observadores.delete(observador);
  }

  observarMensagens(observador: (mensagem: MensagemWhatsappRecebida) => void): () => void {
    this.observadoresMensagem.add(observador);
    return () => this.observadoresMensagem.delete(observador);
  }
  observarMensagensHumanas(
    observador: (mensagem: MensagemWhatsappHumana) => Promise<void>,
  ): () => void {
    this.observadoresHumanos.add(observador);
    return () => this.observadoresHumanos.delete(observador);
  }
  async aguardarIntervencoesHumanas(): Promise<void> {
    await this.cliente?.aguardarIntervencoesHumanas?.();
  }

  async obterTelefoneVerificado(contatoId: string): Promise<string | null> {
    if (this.estado !== 'pronto') return null;
    if (/^\d{8,15}$/.test(contatoId)) return contatoId;
    const cliente = this.cliente;
    const geracao = this.geracao;
    if (!cliente?.resolverTelefoneContato || !this.contatosLidRecebidos.has(contatoId)) return null;
    try {
      const telefone = await limitarTempo(
        cliente.resolverTelefoneContato(contatoId),
        this.tempoLimiteEnvioMs,
      );
      return this.sessaoAtual(cliente, geracao) &&
        typeof telefone === 'string' &&
        /^\d{8,15}$/.test(telefone)
        ? telefone
        : null;
    } catch {
      return null;
    }
  }

  obterIdentificadorSessao(): string {
    return `${this.instanciaId}:${String(this.geracao)}`;
  }

  iniciar(): Promise<StatusWhatsappWeb> {
    if (this.estado === 'pronto' || this.estado === 'aguardando_qr') {
      return Promise.resolve(this.consultarStatus());
    }
    if (this.promessaInicio) return this.promessaInicio;
    if (this.estado === 'iniciando') return Promise.resolve(this.consultarStatus());
    const operacao = this.iniciarInterno();
    this.promessaInicio = operacao;
    void operacao.then(
      () => {
        if (this.promessaInicio === operacao) this.promessaInicio = null;
      },
      () => {
        if (this.promessaInicio === operacao) this.promessaInicio = null;
      },
    );
    return operacao;
  }

  async enviarMensagemManual(
    entrada: EntradaEnvioManualWhatsapp,
  ): Promise<ComprovanteEnvioManualWhatsapp> {
    if (!this.cliente || this.estado !== 'pronto') {
      throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'O WhatsApp ainda não está pronto.');
    }
    if (this.envioEmAndamento) {
      throw new FalhaWhatsappWeb('ENVIO_EM_ANDAMENTO', 'Já existe um envio manual em andamento.');
    }
    const telefone = normalizarTelefone(entrada.telefone);
    if (!telefone) throw new FalhaWhatsappWeb('TELEFONE_INVALIDO', 'Telefone inválido.');
    const mensagem = entrada.mensagem.trim();
    if (!mensagem || mensagem.length > LIMITE_MENSAGEM) {
      throw new FalhaWhatsappWeb(
        'MENSAGEM_INVALIDA',
        'A mensagem deve ter entre 1 e 4096 caracteres.',
      );
    }
    this.envioEmAndamento = true;
    const cliente = this.cliente;
    const geracao = this.geracao;
    try {
      const registrado = await this.resolverDestinatario(cliente, telefone);
      if (!this.sessaoAtual(cliente, geracao) || this.consultarStatus().estado !== 'pronto') {
        throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'A sessão mudou antes do envio.');
      }
      const identificadorExterno = await this.enviarTexto(cliente, geracao, registrado, {
        texto: mensagem,
      });
      await cliente.notificarEnvioManual?.(
        registrado,
        `manual:${identificadorExterno ?? randomUUID()}`,
      );
      return {
        resultado: 'aceito_pelo_adapter',
        aceitoEmMs: this.dependencias.agora(),
        ...(identificadorExterno ? { identificadorExterno } : {}),
      };
    } finally {
      this.envioEmAndamento = false;
    }
  }

  async enviarMensagemAtendimento(
    mensagem: MensagemSaidaAtendimento,
    verificarVigencia?: () => Promise<boolean>,
  ): Promise<ComprovanteEnvioManualWhatsapp> {
    return this.enviarSaida(mensagem, verificarVigencia);
  }

  async enviarMensagemCampanha(entrada: SaidaCampanha, verificar: () => Promise<boolean>) {
    return this.enviarSaida(
      {
        contatoId: entrada.contatoId,
        sessaoCanalId: entrada.sessaoId,
        validaAteEmMs: entrada.validaAteEmMs,
        conteudo: entrada.arquivoId
          ? { tipo: 'imagem', arquivoId: entrada.arquivoId, legenda: entrada.texto }
          : { tipo: 'texto', texto: entrada.texto },
      },
      verificar,
    );
  }

  private async enviarSaida(
    mensagem: SaidaWhatsapp,
    verificarVigencia?: () => Promise<boolean>,
  ): Promise<ComprovanteEnvioManualWhatsapp> {
    if (!this.cliente || this.estado !== 'pronto') {
      throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'O WhatsApp ainda não está pronto.');
    }
    if (this.envioEmAndamento) {
      throw new FalhaWhatsappWeb('ENVIO_EM_ANDAMENTO', 'Já existe um envio em andamento.');
    }
    const telefone = this.contatosLidRecebidos.has(mensagem.contatoId)
      ? mensagem.contatoId
      : normalizarTelefone(mensagem.contatoId);
    if (!telefone) throw new FalhaWhatsappWeb('TELEFONE_INVALIDO', 'Telefone inválido.');
    this.envioEmAndamento = true;
    const cliente = this.cliente;
    const geracao = this.geracao;
    try {
      const destinatario = telefone.endsWith('@lid')
        ? telefone
        : await this.resolverDestinatario(cliente, telefone);
      this.validarPrazoMensagem(mensagem);
      const identificadorExterno = await this.enviarConteudoAtendimento(
        cliente,
        geracao,
        destinatario,
        { mensagem, verificarVigencia },
      );
      return {
        resultado: 'aceito_pelo_adapter',
        aceitoEmMs: this.dependencias.agora(),
        ...(identificadorExterno ? { identificadorExterno } : {}),
      };
    } finally {
      this.envioEmAndamento = false;
    }
  }

  private validarPrazoMensagem(mensagem: SaidaWhatsapp): void {
    if (
      mensagem.sessaoCanalId !== undefined &&
      mensagem.sessaoCanalId !== this.obterIdentificadorSessao()
    )
      throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'A sessão originária da consulta mudou.');
    if (mensagem.validaAteEmMs !== undefined && this.dependencias.agora() > mensagem.validaAteEmMs)
      throw new FalhaWhatsappWeb(
        'MENSAGEM_INVALIDA',
        'A validade da informação expirou antes do envio.',
      );
  }

  private async enviarConteudoAtendimento(
    cliente: ClienteWhatsappWeb,
    geracao: number,
    destinatario: string,
    entrada: Readonly<{
      mensagem: SaidaWhatsapp;
      verificarVigencia?: (() => Promise<boolean>) | undefined;
    }>,
  ): Promise<string | undefined> {
    const { mensagem, verificarVigencia } = entrada;
    const { conteudo } = mensagem;
    if (conteudo.tipo === 'texto') {
      const texto = conteudo.texto.trim();
      if (!texto || texto.length > LIMITE_MENSAGEM) {
        throw new FalhaWhatsappWeb(
          'MENSAGEM_INVALIDA',
          'A mensagem deve ter entre 1 e 4096 caracteres.',
        );
      }
      await this.validarVigencia(verificarVigencia);
      this.validarSessaoParaEnvio(cliente, geracao);
      this.validarPrazoMensagem(mensagem);
      return this.enviarTexto(cliente, geracao, destinatario, {
        texto,
        verificar: () => this.verificarEnvioAtual(cliente, geracao, entrada),
      });
    }
    const midia = await carregarMidiaCardapio(this.diretorioMidias, conteudo.arquivoId).catch(
      () => {
        throw new FalhaWhatsappWeb('MIDIA_INVALIDA', 'A imagem do cardápio não está disponível.');
      },
    );
    await this.validarVigencia(verificarVigencia);
    this.validarSessaoParaEnvio(cliente, geracao);
    this.validarPrazoMensagem(mensagem);
    return enviarMidiaWhatsapp({
      cliente,
      destinatario,
      legenda: conteudo.legenda ?? '',
      limiteMs: this.tempoLimiteEnvioMs,
      midia,
      verificarVigencia: () => this.verificarEnvioAtual(cliente, geracao, entrada),
    }).catch(() => {
      this.falharSessao(
        cliente,
        geracao,
        'O resultado do envio é indeterminado; reconecte antes de continuar.',
      );
      throw new FalhaWhatsappWeb(
        'RESULTADO_INDETERMINADO',
        'O resultado do envio é indeterminado; não tente novamente automaticamente.',
      );
    });
  }

  private validarSessaoParaEnvio(cliente: ClienteWhatsappWeb, geracao: number): void {
    if (!this.sessaoAtual(cliente, geracao) || this.consultarStatus().estado !== 'pronto') {
      throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'A sessão mudou antes do envio.');
    }
  }
  private async validarVigencia(verificar?: () => Promise<boolean>): Promise<void> {
    if (verificar && !(await verificar()))
      throw new FalhaWhatsappWeb('MENSAGEM_INVALIDA', 'O atendimento mudou antes do envio.');
  }

  async encerrar(): Promise<void> {
    this.geracao += 1;
    this.contatosLidRecebidos.clear();
    this.limparTemporizador();
    const cliente = this.cliente;
    this.cliente = null;
    this.qrDataUrl = undefined;
    this.numeroConectado = undefined;
    this.erro = undefined;
    this.mudarEstado('desconectado');
    if (!cliente) return;
    cliente.removerOuvintes();
    try {
      await cliente.encerrar();
    } catch {
      this.erro = 'O navegador do WhatsApp não encerrou corretamente.';
      this.mudarEstado('falhou');
      throw new FalhaWhatsappWeb('FALHA_ENCERRAMENTO', this.erro);
    }
  }

  private async iniciarInterno(): Promise<StatusWhatsappWeb> {
    const geracao = ++this.geracao;
    this.contatosLidRecebidos.clear();
    this.qrDataUrl = undefined;
    this.numeroConectado = undefined;
    this.erro = undefined;
    this.mudarEstado('iniciando');
    try {
      if (this.cliente) await this.encerrarClienteAnterior(this.cliente);
      await this.dependencias.prepararDiretorio(this.diretorioSessoes);
      if (geracao !== this.geracao) return this.consultarStatus();
      const executavelNavegador = await this.dependencias.resolverExecutavelNavegador();
      if (geracao !== this.geracao) return this.consultarStatus();
      const cliente = this.dependencias.criarCliente({
        clientId: this.clientId,
        diretorioSessoes: this.diretorioSessoes,
        executavelNavegador,
      });
      this.cliente = cliente;
      this.anexarEventos(cliente, geracao);
      this.agendarLimiteInicializacao(cliente, geracao);
      void cliente.inicializar().catch((erro: unknown) => {
        this.falharSessao(cliente, geracao, diagnosticarFalhaInicializacao(erro));
      });
      return this.consultarStatus();
    } catch (erro) {
      if (geracao !== this.geracao) return this.consultarStatus();
      const mensagem = diagnosticarFalhaInicializacao(erro);
      this.erro = mensagem;
      this.mudarEstado('falhou');
      throw new FalhaWhatsappWeb('FALHA_INICIALIZACAO', mensagem);
    }
  }

  private anexarEventos(cliente: ClienteWhatsappWeb, geracao: number): void {
    cliente.aoQr((qr) => {
      void this.processarQr(cliente, geracao, qr);
    });
    cliente.aoPronto(() => {
      if (!this.sessaoAtual(cliente, geracao)) return;
      this.limparTemporizador();
      this.qrDataUrl = undefined;
      this.numeroConectado = cliente.obterNumeroConectado() ?? undefined;
      this.erro = undefined;
      this.mudarEstado('pronto');
    });
    cliente.aoFalharAutenticacao(() => {
      this.falharSessao(cliente, geracao, 'A autenticação do WhatsApp falhou.');
    });
    cliente.aoDesconectar(() => {
      this.falharSessao(cliente, geracao, 'A sessão do WhatsApp foi desconectada.');
    });
    cliente.aoFalhaInterna(() => {
      this.falharSessao(
        cliente,
        geracao,
        'O WhatsApp apresentou uma falha interna; reconecte antes de continuar.',
      );
    });
    cliente.aoReceberMensagem((mensagem) => {
      this.registrarMensagemRecebida(cliente, geracao, mensagem);
    });
    cliente.aoEnviarMensagemHumana?.(async (mensagem) => {
      if (!this.sessaoAtual(cliente, geracao)) return;
      const normalizada = normalizarMensagemHumana(mensagem);
      if (!normalizada) throw new Error('Intervenção humana inválida.');
      for (const observador of this.observadoresHumanos) await observador(normalizada);
    });
  }

  private async verificarEnvioAtual(
    cliente: ClienteWhatsappWeb,
    geracao: number,
    entrada: Readonly<{
      mensagem: SaidaWhatsapp;
      verificarVigencia?: (() => Promise<boolean>) | undefined;
    }>,
  ): Promise<void> {
    await this.validarVigencia(entrada.verificarVigencia);
    this.validarSessaoParaEnvio(cliente, geracao);
    this.validarPrazoMensagem(entrada.mensagem);
  }
  private async processarQr(
    cliente: ClienteWhatsappWeb,
    geracao: number,
    qr: string,
  ): Promise<void> {
    if (!this.sessaoAtual(cliente, geracao) || this.estado === 'pronto') return;
    const versaoQr = ++this.versaoQr;
    this.qrDataUrl = undefined;
    this.numeroConectado = undefined;
    this.erro = undefined;
    this.mudarEstado('aguardando_qr');
    try {
      const dataUrl = await this.dependencias.gerarQrDataUrl(qr);
      if (!this.qrAtual(cliente, geracao, versaoQr)) return;
      this.qrDataUrl = dataUrl;
      this.limparTemporizador();
      this.notificar();
    } catch {
      if (!this.qrAtual(cliente, geracao, versaoQr)) return;
      this.falharSessao(cliente, geracao, 'Não foi possível gerar o QR Code.');
    }
  }

  private registrarMensagemRecebida(
    cliente: ClienteWhatsappWeb,
    geracao: number,
    mensagem: MensagemRecebidaClienteWhatsapp,
  ): void {
    if (!this.sessaoAtual(cliente, geracao)) return;
    const recebida = normalizarMensagemRecebida(mensagem);
    if (recebida === null) return;
    if (recebida.contatoId.endsWith('@lid')) this.contatosLidRecebidos.add(recebida.contatoId);
    this.mensagensRecebidas += 1;
    this.ultimaMensagemRecebidaEmMs = this.dependencias.agora();
    this.notificar();
    for (const observador of this.observadoresMensagem) observador(recebida);
  }

  private async resolverDestinatario(
    cliente: ClienteWhatsappWeb,
    telefone: string,
  ): Promise<string> {
    try {
      const registrado = await limitarTempo(
        cliente.resolverNumeroRegistrado(telefone),
        this.tempoLimiteEnvioMs,
      );
      if (registrado) return registrado;
    } catch {
      throw new FalhaWhatsappWeb(
        'FALHA_VALIDACAO_DESTINATARIO',
        'Não foi possível validar o telefone no WhatsApp.',
      );
    }
    throw new FalhaWhatsappWeb('NUMERO_SEM_WHATSAPP', 'O telefone não possui WhatsApp.');
  }

  private async enviarTexto(
    cliente: ClienteWhatsappWeb,
    geracao: number,
    destinatario: string,
    entrada: Readonly<{ texto: string; verificar?: () => Promise<void> }>,
  ): Promise<string | undefined> {
    try {
      return await limitarTempo(
        cliente.enviarTexto(destinatario, entrada.texto, {
          ...OPÇÕES_ENVIO_SEGURO,
          verificarVigencia: async () => {
            await entrada.verificar?.();
            this.validarSessaoParaEnvio(cliente, geracao);
          },
        }),
        this.tempoLimiteEnvioMs,
      );
    } catch {
      this.falharSessao(
        cliente,
        geracao,
        'O resultado do envio é indeterminado; reconecte antes de continuar.',
      );
      throw new FalhaWhatsappWeb(
        'RESULTADO_INDETERMINADO',
        'O resultado do envio é indeterminado; não tente novamente automaticamente.',
      );
    }
  }

  private falharSessao(cliente: ClienteWhatsappWeb, geracao: number, mensagem: string): void {
    if (!this.sessaoAtual(cliente, geracao)) return;
    this.limparTemporizador();
    this.qrDataUrl = undefined;
    this.numeroConectado = undefined;
    this.erro = mensagem;
    this.mudarEstado('falhou');
  }

  private agendarLimiteInicializacao(cliente: ClienteWhatsappWeb, geracao: number): void {
    this.limparTemporizador();
    this.temporizadorInicializacao = setTimeout(() => {
      this.falharSessao(cliente, geracao, 'O WhatsApp excedeu o tempo limite de inicialização.');
    }, this.tempoLimiteInicializacaoMs);
    this.temporizadorInicializacao.unref();
  }

  private async encerrarClienteAnterior(cliente: ClienteWhatsappWeb): Promise<void> {
    cliente.removerOuvintes();
    await cliente.encerrar();
    if (this.cliente === cliente) this.cliente = null;
  }

  private sessaoAtual(cliente: ClienteWhatsappWeb, geracao: number): boolean {
    return this.cliente === cliente && this.geracao === geracao && this.estado !== 'falhou';
  }

  private qrAtual(cliente: ClienteWhatsappWeb, geracao: number, versao: number): boolean {
    return (
      this.sessaoAtual(cliente, geracao) &&
      this.estado === 'aguardando_qr' &&
      this.versaoQr === versao
    );
  }

  private mudarEstado(estado: EstadoWhatsappWeb): void {
    this.estado = estado;
    this.notificar();
  }

  private notificar(): void {
    this.atualizadoEmMs = this.dependencias.agora();
    const status = this.consultarStatus();
    for (const observador of this.observadores) observador(status);
  }

  private limparTemporizador(): void {
    if (this.temporizadorInicializacao) clearTimeout(this.temporizadorInicializacao);
    this.temporizadorInicializacao = undefined;
  }
}
