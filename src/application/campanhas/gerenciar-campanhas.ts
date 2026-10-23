import {
  registrarTesteCampanha,
  iniciarCampanha,
  pausarCampanha,
  retomarCampanha,
  cancelarCampanha,
} from '@domains/campanhas/campanha-operacional';
import type { CampanhaPersistida } from '@contracts/fila-campanhas';
import type { DependenciasCampanhas } from '@contracts/operacao-campanhas';
import type {
  ComandoCampanha,
  EntradaPreparacaoCampanha,
  ReferenciaCampanha,
} from '@contracts/campanhas';
import { prepararCampanha } from './preparar-campanha';
import { conferirFonteCampanha, resumirCampanha, textoCampanha } from './vigencia-campanha';

export class GerenciarCampanhas {
  constructor(private readonly d: DependenciasCampanhas) {}
  async consultar(loja: string) {
    const fonte = await this.d.fonte(loja);
    return {
      destinatarios: fonte.contatos.map((c) => ({
        clienteId: c.clienteId,
        nome: c.nome,
        telefoneMascarado: c.telefone ? `•••• ${c.telefone.slice(-4)}` : 'Sem celular válido',
        bloqueio: c.bloqueio,
      })),
      campanhas: this.d.repositorio.listar(loja).map(resumirCampanha),
      operadorAtual: this.d.operador(),
      fonte: fonte.snapshotId
        ? `Snapshot #${String(fonte.snapshotId)} · ${fonte.checksum.slice(0, 12)}`
        : 'Nenhum snapshot importado',
      fonteVigente: fonte.vigente,
      whatsappPronto: this.d.sessao(loja) !== null,
    };
  }
  async preparar(loja: string, entrada: EntradaPreparacaoCampanha) {
    const campanha = prepararCampanha(this.d, await this.d.fonte(loja), loja, entrada);
    this.d.repositorio.inserir(campanha);
    return resumirCampanha(campanha);
  }
  async testar(loja: string, ref: ReferenciaCampanha) {
    const c = this.obterRevisao(loja, ref);
    if (c.operacao.estado !== 'rascunho' || c.testeEstado !== 'pendente')
      throw new Error('Este teste já foi utilizado. Prepare uma nova prévia.');
    const sessao = this.exigirSessao(loja);
    await conferirFonteCampanha(this.d, c);
    if (await this.d.bloqueioTelefone(loja, c.telefoneTeste))
      throw new Error(
        'O telefone de teste está bloqueado por preferência ou atendimento pendente. Use outro celular.',
      );
    const reservada = this.atualizar(c, { testeEstado: 'enviando', sessaoId: sessao });
    try {
      await this.d.enviar(
        {
          lojaId: loja,
          contatoId: c.telefoneTeste,
          sessaoId: sessao,
          validaAteEmMs: this.d.agora() + 60_000,
          texto: textoCampanha(c, c.itens[0]?.nome ?? ''),
          ...(c.arquivoId ? { arquivoId: c.arquivoId } : {}),
        },
        async () => {
          const atual = this.d.repositorio.obter(loja, c.operacao.id);
          await conferirFonteCampanha(this.d, atual);
          return (
            !(await this.d.bloqueioTelefone(loja, c.telefoneTeste)) &&
            this.d.repositorio.obter(loja, c.operacao.id).operacao.versao ===
              reservada.operacao.versao &&
            this.d.sessao(loja) === sessao
          );
        },
      );
    } catch (erro) {
      const codigo = this.d.codigoErro(erro);
      const falha = this.atualizar(reservada, {
        testeEstado: codigo === 'RESULTADO_INDETERMINADO' ? 'indeterminado' : 'falha',
        aviso:
          'Teste não confirmado. Confira o telefone; prepare uma nova prévia para testar novamente.',
      });
      return resumirCampanha(falha);
    }
    const resultado = registrarTesteCampanha(reservada.operacao, {
      id: this.d.gerarId(),
      telefone: c.telefoneTeste,
      hashConteudo: c.hashConteudo,
      hashSelecao: c.hashSelecao,
      agoraMs: this.d.agora(),
    });
    if (!resultado.ok) throw new Error('Não foi possível autorizar o teste.');
    const pronta = {
      ...reservada,
      operacao: resultado.campanha,
      testeEstado: 'aceito' as const,
      expiraEmMs: resultado.campanha.autorizacaoTeste?.expiraEmMs ?? null,
      atualizadaEmMs: this.d.agora(),
    };
    this.d.repositorio.salvar(pronta, reservada.operacao);
    return resumirCampanha(pronta);
  }
  async comandar(loja: string, entrada: ComandoCampanha, operador: string) {
    const c = this.obterRevisao(loja, entrada);
    if (entrada.acao === 'iniciar' || entrada.acao === 'retomar') {
      await conferirFonteCampanha(this.d, c);
      this.exigirSessao(loja);
      if ((c.expiraEmMs ?? 0) <= this.d.agora())
        throw new Error('O teste expirou. Prepare e teste uma nova campanha.');
      const emCurso = this.d.repositorio.emExecucao(loja);
      if (emCurso && emCurso.operacao.id !== c.operacao.id)
        throw new Error('Pause ou conclua a campanha em andamento.');
    }
    const resultado = this.transicao(c, entrada.acao);
    if (!resultado.ok) throw new Error('A campanha mudou ou o teste não está mais válido.');
    const alterada: CampanhaPersistida = {
      ...c,
      operacao: resultado.campanha,
      atualizadaEmMs: this.d.agora(),
      sessaoId: this.d.sessao(loja),
      aviso: null,
      aprovacao: { operador, emMs: this.d.agora() },
      itens:
        entrada.acao === 'cancelar'
          ? c.itens.map((i) => (i.estado === 'pendente' ? { ...i, estado: 'cancelado' } : i))
          : c.itens,
    };
    this.d.repositorio.salvar(alterada, c.operacao);
    return resumirCampanha(alterada);
  }
  private transicao(c: CampanhaPersistida, acao: ComandoCampanha['acao']) {
    if (acao === 'iniciar')
      return iniciarCampanha(c.operacao, {
        agoraMs: this.d.agora(),
        hashConteudo: c.hashConteudo,
        hashSelecao: c.hashSelecao,
      });
    if (acao === 'pausar') return pausarCampanha(c.operacao);
    if (acao === 'retomar') return retomarCampanha(c.operacao);
    return cancelarCampanha(c.operacao);
  }
  private obterRevisao(loja: string, ref: ReferenciaCampanha) {
    const c = this.d.repositorio.obter(loja, ref.id);
    if (c.operacao.versao !== ref.versao) throw new Error('A campanha mudou. Atualize a lista.');
    return c;
  }
  private exigirSessao(loja: string) {
    const sessao = this.d.sessao(loja);
    if (!sessao) throw new Error('Conecte o WhatsApp antes de continuar.');
    return sessao;
  }
  private atualizar(c: CampanhaPersistida, alteracoes: Partial<CampanhaPersistida>) {
    const atualizada = {
      ...c,
      ...alteracoes,
      operacao: { ...c.operacao, versao: c.operacao.versao + 1 },
      atualizadaEmMs: this.d.agora(),
    };
    this.d.repositorio.salvar(atualizada, c.operacao);
    return atualizada;
  }
}
