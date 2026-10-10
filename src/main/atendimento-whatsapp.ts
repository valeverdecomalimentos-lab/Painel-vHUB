import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import type {
  FilaSaidaAtendimento,
  MensagemSaidaAtendimento,
  PersistenciaAtendimento,
} from '@contracts/index';
import { FalhaWhatsappWeb, type MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import type { ConsultaFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';

type PersistenciaAtendimentoCompleta = PersistenciaAtendimento & FilaSaidaAtendimento;
type CanalAtendimentoWhatsapp = Readonly<{
  observarMensagens(observador: (mensagem: MensagemWhatsappRecebida) => void): () => void;
  enviarMensagemAtendimento(mensagem: MensagemSaidaAtendimento): Promise<
    Readonly<{
      identificadorExterno?: string;
    }>
  >;
}>;

type CodigoFalhaAtendimentoWhatsapp = 'FILA_ATENDIMENTO_CHEIA' | 'FALHA_PROCESSAMENTO_ATENDIMENTO';
type OpcoesAtendimentoWhatsapp = Readonly<{
  consultarFinanceiro?: ConsultaFinanceiraAtendimento;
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

  constructor(
    private readonly persistencia: PersistenciaAtendimentoCompleta,
    opcoes: OpcoesAtendimentoWhatsapp,
  ) {
    this.consultarFinanceiro = opcoes.consultarFinanceiro;
    this.limiteFila = opcoes.limiteFila ?? LIMITE_FILA;
    if (!Number.isSafeInteger(this.limiteFila) || this.limiteFila < 1) {
      throw new Error('O limite da fila de atendimento é inválido.');
    }
    this.registrarFalha = opcoes.registrarFalha;
  }

  observar(adapter: CanalAtendimentoWhatsapp, lojaId: string): () => void {
    return adapter.observarMensagens((mensagem) => {
      if (!this.aceitandoMensagens) return;
      if (this.itensNaFila >= this.limiteFila) {
        this.registrarFalha('FILA_ATENDIMENTO_CHEIA');
        return;
      }
      this.itensNaFila += 1;
      this.operacao = this.operacao.then(() => this.processarSeguro(adapter, lojaId, mensagem));
    });
  }

  encerrar(): Promise<void> {
    this.aceitandoMensagens = false;
    return this.operacao;
  }

  private async processarSeguro(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    mensagem: MensagemWhatsappRecebida,
  ): Promise<void> {
    try {
      await this.processar(adapter, lojaId, mensagem);
    } catch {
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
    } finally {
      this.itensNaFila -= 1;
    }
  }

  private async processar(
    adapter: CanalAtendimentoWhatsapp,
    lojaId: string,
    mensagem: MensagemWhatsappRecebida,
  ): Promise<void> {
    const resultado = await criarRecebedorMensagemAtendimento(
      this.persistencia,
      this.consultarFinanceiro,
    ).executar({
      versao: 1,
      canal: 'whatsapp_web',
      lojaId,
      contatoId: mensagem.contatoId,
      correlacao: mensagem.correlacao,
      direcao: 'recebida',
      recebidaEmMs: mensagem.recebidaEmMs,
      conteudo: mensagem.conteudo,
    });
    if (!resultado.ok) {
      throw new Error('A entrada do atendimento não pôde ser persistida.');
    }
    if (resultado.value === 'falha_configuracao') {
      throw new Error('O menu de atendimento não está configurado.');
    }
    const saida = await this.persistencia.reservarMensagem(lojaId, mensagem.correlacao);
    if (saida === undefined) return;
    if (saida.validaAteEmMs !== undefined && Date.now() > saida.validaAteEmMs) {
      await this.persistencia.concluirMensagem(saida.idempotencia, { estado: 'falha_confirmada' });
      this.registrarFalha('FALHA_PROCESSAMENTO_ATENDIMENTO');
      return;
    }

    let comprovante: Readonly<{ identificadorExterno?: string }>;
    try {
      comprovante = await adapter.enviarMensagemAtendimento(saida);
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
}

function falhaComprovadamenteSemEnvio(erro: unknown): boolean {
  return erro instanceof FalhaWhatsappWeb && FALHAS_ANTES_DO_ENVIO.has(erro.codigo);
}
