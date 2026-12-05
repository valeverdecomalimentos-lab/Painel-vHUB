import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type { RecusaProativaRecebida } from '@contracts/recusa-proativa';
import { resolverComandoOptOut } from '@domains/atendimento/preferencias-mensagem';
import type {
  FilaSaidaAtendimento,
  MensagemSaidaAtendimento,
  PersistenciaAtendimento,
} from '@contracts/index';
import { FalhaWhatsappWeb, type MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import type { ConsultaFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import type { AssistentePedido } from '@application/atendimento/interpretar-pedido-ia';
import type { ConsultaEnderecoPedido } from '@contracts/endereco-pedido';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
import type {
  ControleContinuidadeAtendimento,
  ProvedorRespostaAtendimento,
} from '@contracts/continuidade-atendimento';
import { ContinuidadeWhatsapp } from './continuidade-whatsapp';
import type { MensagemHumanaAtendimento } from '@contracts/pausa-humana-atendimento';
import type { MensagemWhatsappHumana } from '@infrastructure/whatsapp/mensagem-recebida-whatsapp';

type PersistenciaAtendimentoCompleta = PersistenciaAtendimento &
  FilaSaidaAtendimento &
  Readonly<{
    registrarChegada?: (loja: string, contato: string, observada: number) => Promise<number>;
    registrarRecusaProativa?: (entrada: RecusaProativaRecebida) => Promise<void>;
    continuidade?: ControleContinuidadeAtendimento;
    registrarMensagemHumana?: (entrada: MensagemHumanaAtendimento) => Promise<void>;
  }>;
type CanalAtendimentoWhatsapp = Readonly<{
  observarMensagensHumanas?: (
    observador: (mensagem: MensagemWhatsappHumana) => Promise<void>,
  ) => () => void;
  aguardarIntervencoesHumanas?: () => Promise<void>;
  obterIdentificadorSessao?: () => string;
  consultarStatus?: () => Readonly<{ estado: string }>;
  observarMensagens(observador: (mensagem: MensagemWhatsappRecebida) => void): () => void;
  enviarMensagemAtendimento(
    mensagem: MensagemSaidaAtendimento,
    verificarVigencia?: () => Promise<boolean>,
  ): Promise<
    Readonly<{
      identificadorExterno?: string;
    }>
  >;
}>;

type CodigoFalhaAtendimentoWhatsapp =
  | 'FILA_ATENDIMENTO_CHEIA'
  | 'FALHA_PROCESSAMENTO_ATENDIMENTO'
  | 'IDENTIDADE_CONTATO_INDISPONIVEL'
  | 'ENDERECO_PEDIDO_INDISPONIVEL'
  | 'CONSULTA_PRODUTO_INDISPONIVEL';
type OpcoesAtendimentoWhatsapp = Readonly<{
  consultarFinanceiro?: ConsultaFinanceiraAtendimento;
  assistentePedido?: AssistentePedido;
  tradutorHortifruti?: AssistentePedido;
  assistenteContinuidade?: ProvedorRespostaAtendimento;
  consultarEnderecoPedido?: ConsultaEnderecoPedido;
  consultarCatalogo?: ConsultaCatalogoAtendimento;
  registrarContato?: (lojaId: string, contatoId: string) => Promise<void>;
  notificarPedido?: (lojaId: string, contatoId: string) => Promise<void>;
  prepararImpressaoAutomatica?: (
    lojaId: string,
    contatoId: string,
  ) => Promise<(() => Promise<string | undefined>) | undefined>;
  limiteFila?: number;
  registrarFalha: (codigo: CodigoFalhaAtendimentoWhatsapp) => void;
}>;

const LIMITE_FILA = 100;
const FALHAS_ANTES_DO_ENVIO = new Set([
  'CANAL_INDISPONIVEL',
  'ENVIO_EM_ANDAMENTO',
  'FALHA_VALIDACAO_DESTINATARIO',
  'MENSAGEM_INVALIDA',
  'NUMERO_SEM_WHATSAPP',
  'TELEFONE_INVALIDO',
  'MIDIA_INVALIDA',
]);

export class AtendimentoWhatsapp {
  private operacao: Promise<void> = Promise.resolve();
  private readonly limiteFila: number;
  private readonly registrarFalha: (codigo: CodigoFalhaAtendimentoWhatsapp) => void;
  private aceitandoMensagens = true;
  private itensNaFila = 0;
  private readonly consultarFinanceiro: ConsultaFinanceiraAtendimento | undefined;
  private readonly assistentePedido: AssistentePedido | undefined;
  private readonly tradutorHortifruti: AssistentePedido | undefined;
  private readonly consultarEnderecoPedido: ConsultaEnderecoPedido | undefined;
  private readonly consultarCatalogo: ConsultaCatalogoAtendimento | undefined;
  private readonly registrarContato: OpcoesAtendimentoWhatsapp['registrarContato'];
  private readonly notificarPedido: OpcoesAtendimentoWhatsapp['notificarPedido'];
  private readonly prepararImpressaoAutomatica: OpcoesAtendimentoWhatsapp['prepararImpressaoAutomatica'];
  private readonly continuidade: ContinuidadeWhatsapp | undefined;
  private pulsoEmFila = false;
  private readonly pararPulsos = new Set<() => Promise<void>>();

  constructor(
    private readonly persistencia: PersistenciaAtendimentoCompleta,
    opcoes: OpcoesAtendimentoWhatsapp,
  ) {
    this.consultarFinanceiro = opcoes.consultarFinanceiro;
    this.assistentePedido = opcoes.assistentePedido;
    this.tradutorHortifruti = opcoes.tradutorHortifruti;
    this.consultarEnderecoPedido = opcoes.consultarEnderecoPedido;
    this.consultarCatalogo = opcoes.consultarCatalogo;
    this.registrarContato = opcoes.registrarContato;
    this.notificarPedido = opcoes.notificarPedido;
    this.prepararImpressaoAutomatica = opcoes.prepararImpressaoAutomatica;
    this.limiteFila = opcoes.limiteFila ?? LIMITE_FILA;
    if (!Number.isSafeInteger(this.limiteFila) || this.limiteFila < 1) {
      throw new Error('O limite da fila de atendimento é inválido.');
    }
    this.registrarFalha = opcoes.registrarFalha;
    this.continuidade = persistencia.continuidade
      ? new ContinuidadeWhatsapp(
          persistencia.continuidade,
          opcoes.assistenteContinuidade,
          opcoes.registrarFalha,
        )
      : undefined;
  }

  observar(adapter: CanalAtendimentoWhatsapp, lojaId: string): () => Promise<void> {
    const pararHumanas = adapter.observarMensagensHumanas?.((mensagem) => {
      if (!this.persistencia.registrarMensagemHumana) return Promise.resolve();
      const registro = this.persistencia.registrarMensagemHumana({
        lojaId,
        ...mensagem,
        observadaEmMs: Date.now(),
      });
      this.operacao = this.operacao.then(() =>
        registro.catch(() => {
          this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
        }),
      );
      return registro;
    });
    const pararMensagens = adapter.observarMensagens((mensagem) => {
      if (!this.aceitandoMensagens) return;
      this.conservarRecusa(lojaId, mensagem);
      if (this.itensNaFila >= this.limiteFila) {
        this.registrarFalha('FILA_ATENDIMENTO_CHEIA');
        return;
      }
      this.itensNaFila += 1;
      const observada = { ...mensagem, observadaEmMs: Date.now() };
      const sequencia = this.persistencia.registrarChegada?.(
        lojaId,
        mensagem.contatoId,
        observada.observadaEmMs,
      );
      if (sequencia) void sequencia.catch(() => undefined);
      this.operacao = this.operacao.then(() =>
        this.processarSeguro(adapter, lojaId, observada, sequencia),
      );
    });
    const timer = setInterval(() => {
      this.enfileirarPulso(adapter, lojaId);
    }, 1000);
    timer.unref();
    let drenagem: Promise<void> | undefined;
    const parar = () => {
      if (drenagem) return drenagem;
      clearInterval(timer);
      pararMensagens();
      drenagem = this.drenarIntervencoes(adapter).finally(() => {
        pararHumanas?.();
        this.pararPulsos.delete(parar);
      });
      return drenagem;
    };
    this.pararPulsos.add(parar);
    return parar;
  }

  async encerrar(): Promise<void> {
    this.aceitandoMensagens = false;
    await Promise.all([...this.pararPulsos].map((parar) => parar()));
    await this.operacao;
  }
  private conservarRecusa(lojaId: string, mensagem: MensagemWhatsappRecebida): void {
    if (mensagem.conteudo.tipo !== 'texto') return;
    const escopo = resolverComandoOptOut(mensagem.conteudo.texto);
    if (!escopo) return;
    const registro = this.persistencia.registrarRecusaProativa?.({
      lojaId,
      contatoId: mensagem.contatoId,
      escopo,
      emMs: Date.now(),
    });
    if (registro) {
      const concluida = registro.catch(() => {
        this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
      });
      this.operacao = this.operacao.then(() => concluida);
    }
  }
  enviarAvisoProducao(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    correlacao: string,
  ): Promise<void> {
    const envio = this.operacao.then(() => this.enviarSaida(adapter, lojaId, correlacao));
    this.operacao = envio.catch(() => {
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
    });
    return envio;
  }

  private async drenarIntervencoes(adapter: CanalAtendimentoWhatsapp): Promise<void> {
    let anterior: Promise<void>;
    do {
      anterior = this.operacao;
      await anterior;
      await adapter.aguardarIntervencoesHumanas?.();
    } while (anterior !== this.operacao);
  }

  private async processarSeguro(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    mensagem: MensagemWhatsappRecebida,
    chegada?: Promise<number>,
  ): Promise<void> {
    try {
      const sequenciaRecepcao = await chegada;
      await this.processar(adapter, lojaId, {
        ...mensagem,
        ...(sequenciaRecepcao === undefined ? {} : { sequenciaRecepcao }),
      });
    } catch {
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
    } finally {
      try {
        await this.registrarContato?.(lojaId, mensagem.contatoId);
      } catch {
        this.registrarFalha('IDENTIDADE_CONTATO_INDISPONIVEL');
      }
      this.itensNaFila -= 1;
    }
  }

  private async processar(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    mensagem: MensagemWhatsappRecebida,
  ): Promise<void> {
    await adapter.aguardarIntervencoesHumanas?.();
    const imprimir = await this.prepararImpressaoAutomatica?.(lojaId, mensagem.contatoId);
    const recebedor = criarRecebedorMensagemAtendimento(
      this.persistencia,
      this.consultarFinanceiro,
      Date.now,
      {
        assistente: this.assistentePedido,
        tradutorHortifruti: this.tradutorHortifruti,
        consultarEndereco: this.consultarEnderecoPedido,
        registrarFalhaEndereco: this.registrarFalha,
        consultarCatalogo: this.consultarCatalogo,
        registrarFalhaProduto: this.registrarFalha,
      },
    );
    const evento = {
      versao: 1,
      canal: 'whatsapp_web',
      lojaId,
      contatoId: mensagem.contatoId,
      correlacao: mensagem.correlacao,
      direcao: 'recebida',
      recebidaEmMs: mensagem.recebidaEmMs,
      ...(mensagem.observadaEmMs === undefined ? {} : { observadaEmMs: mensagem.observadaEmMs }),
      ...(mensagem.sequenciaRecepcao === undefined
        ? {}
        : { sequenciaRecepcao: mensagem.sequenciaRecepcao }),
      conteudo: mensagem.conteudo,
    } as const;
    const resultado = await recebedor.executar(evento);
    if (!resultado.ok) {
      throw new Error('A entrada do atendimento não pôde ser persistida.');
    }
    if (resultado.value === 'falha_configuracao') {
      throw new Error('O menu de atendimento não está configurado.');
    }
    await this.continuidade?.aposEntrada(adapter, evento, resultado.value);
    await this.enviarSaida(adapter, lojaId, mensagem.correlacao);
    await this.notificarPedido?.(lojaId, mensagem.contatoId);
    const avisoProducao = await imprimir?.();
    if (avisoProducao) await this.enviarSaida(adapter, lojaId, avisoProducao);
  }

  private async enviarSaida(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    correlacao: string,
  ): Promise<void> {
    const saida = await this.persistencia.reservarMensagem(lojaId, correlacao);
    if (saida === undefined) return;
    if (
      this.persistencia.continuidade &&
      !(await this.persistencia.continuidade.saidaVigente(saida))
    ) {
      await this.persistencia.concluirMensagem(saida.idempotencia, { estado: 'falha_confirmada' });
      return;
    }
    if (saida.validaAteEmMs !== undefined && Date.now() > saida.validaAteEmMs) {
      await this.persistencia.concluirMensagem(saida.idempotencia, { estado: 'falha_confirmada' });
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
      return;
    }

    let comprovante: Readonly<{ identificadorExterno?: string }>;
    try {
      const continuidade = this.persistencia.continuidade;
      comprovante = continuidade
        ? await adapter.enviarMensagemAtendimento(saida, () => continuidade.saidaVigente(saida))
        : await adapter.enviarMensagemAtendimento(saida);
    } catch (erro) {
      await this.persistencia.concluirMensagem(saida.idempotencia, {
        estado: falhaComprovadamenteSemEnvio(erro) ? 'falha_confirmada' : 'indeterminada',
      });
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
      return;
    }

    await this.persistencia.concluirMensagem(saida.idempotencia, {
      estado: 'enviada',
      ...(comprovante.identificadorExterno === undefined
        ? {}
        : { identificadorExterno: comprovante.identificadorExterno }),
    });
  }

  private enfileirarPulso(adapter: CanalAtendimentoWhatsapp, lojaId: string): void {
    if (
      !this.aceitandoMensagens ||
      !this.continuidade ||
      this.pulsoEmFila ||
      this.itensNaFila >= this.limiteFila
    )
      return;
    this.pulsoEmFila = true;
    this.operacao = this.operacao.then(async () => {
      try {
        await this.continuidade?.processarEsperas(adapter, lojaId, (correlacao) =>
          this.enviarSaida(adapter, lojaId, correlacao),
        );
      } catch {
        this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
      } finally {
        this.pulsoEmFila = false;
      }
    });
  }
}

function falhaComprovadamenteSemEnvio(erro: unknown): boolean {
  return erro instanceof FalhaWhatsappWeb && FALHAS_ANTES_DO_ENVIO.has(erro.codigo);
}
