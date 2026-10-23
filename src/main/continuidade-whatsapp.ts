import type {
  ControleContinuidadeAtendimento,
  ProvedorRespostaAtendimento,
  ReferenciaContinuidade,
} from '@contracts/continuidade-atendimento';
import type { EventoMensagemRecebida } from '@contracts/index';
import {
  criarContextoRespostaAtendimento,
  criarRespostaContextual,
  mensagemProtegidaAtendimento,
  solicitaAtendenteContinuidade,
} from '@application/atendimento/resposta-contextual-atendimento';

type Sessao = Readonly<{
  obterIdentificadorSessao?: () => string;
  consultarStatus?: () => Readonly<{ estado: string }>;
}>;

export class ContinuidadeWhatsapp {
  constructor(
    private readonly controle: ControleContinuidadeAtendimento,
    private readonly provedor: ProvedorRespostaAtendimento | undefined,
    private readonly registrar: (codigo: 'FALHA_PROCESSAMENTO_ATENDIMENTO') => void,
  ) {}
  async aposEntrada(
    canal: Sessao,
    evento: EventoMensagemRecebida,
    resultado: string,
  ): Promise<void> {
    const sessao = this.sessaoPronta(canal);
    if (
      !sessao ||
      [
        'ignorado_duplicado',
        'ignorado_mensagem_propria',
        'ignorado_suprimido',
        'opt_out_registrado',
      ].includes(resultado)
    )
      return;
    const texto = evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '';
    await this.controle.registrarEntrada(evento, sessao, mensagemProtegidaAtendimento(texto));
    if (!texto || !['ignorado_automacao', 'orientacao_enfileirada'].includes(resultado)) return;
    const ref = await this.controle.prepararEntrada(evento, sessao);
    if (
      !ref ||
      (ref.pedido?.estado === 'rascunho' &&
        ref.estado !== 'aguardando_humano' &&
        resultado !== 'orientacao_enfileirada')
    )
      return;
    await this.responder(canal, ref, texto);
  }
  async processarEsperas(
    canal: Sessao,
    loja: string,
    enviar: (correlacao: string) => Promise<void>,
  ): Promise<void> {
    const sessao = this.sessaoPronta(canal);
    if (!sessao) return;
    const esperas = await this.controle.listarEsperas(loja, sessao);
    for (const origem of esperas.slice(0, 1)) {
      if (this.sessaoPronta(canal) !== sessao) return;
      const ref = await this.controle.prepararEspera(origem, sessao);
      if (!ref) continue;
      if (
        await this.responder(
          canal,
          ref,
          'Cliente aguardando cinco minutos; oferecer ajuda com o cardápio e pedido.',
        )
      )
        await enviar(ref.correlacao);
    }
  }
  private async responder(
    canal: Sessao,
    ref: ReferenciaContinuidade,
    pergunta: string,
  ): Promise<boolean> {
    try {
      const contexto = criarContextoRespostaAtendimento(ref, pergunta);
      const usarIa =
        this.provedor &&
        pedidoPermiteIa(ref) &&
        !ref.sensivel &&
        !mensagemProtegidaAtendimento(pergunta) &&
        !solicitaAtendenteContinuidade(pergunta) &&
        JSON.stringify(contexto).length <= ref.ia.maxCaracteresContexto &&
        (await this.controle.reservarIa(ref));
      const resposta = usarIa
        ? await this.provedor.responderAtendimento(ref.ia, contexto).catch(() => {
            this.registrar('FALHA_PROCESSAMENTO_ATENDIMENTO');
            return undefined;
          })
        : undefined;
      if (this.sessaoPronta(canal) !== ref.sessaoCanalId) return false;
      return await this.controle.concluirResposta(
        ref,
        criarRespostaContextual(ref, pergunta, resposta),
      );
    } catch {
      this.registrar('FALHA_PROCESSAMENTO_ATENDIMENTO');
      return false;
    }
  }
  private sessaoPronta(canal: Sessao): string | undefined {
    return canal.consultarStatus?.().estado === 'pronto'
      ? canal.obterIdentificadorSessao?.()
      : undefined;
  }
}

function pedidoPermiteIa(ref: ReferenciaContinuidade): boolean {
  return (
    (ref.duvidaInformativa === true || ref.pedido?.setor !== 'hortifruti') &&
    !ref.pedido?.enderecoPendente &&
    ref.pedido?.etapa !== 'troco'
  );
}
