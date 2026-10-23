import type { CampanhaPersistida, DestinatarioPersistidoCampanha } from '@contracts/fila-campanhas';
import type { DependenciasCampanhas } from '@contracts/operacao-campanhas';
import { textoCampanha } from './vigencia-campanha';

export class ExecutarFilaCampanhas {
  private executando = false;
  constructor(private readonly d: DependenciasCampanhas) {}
  async processar(loja: string): Promise<void> {
    if (this.executando) return;
    this.executando = true;
    try {
      const c = this.d.repositorio.emExecucao(loja, this.d.agora());
      if (!c) return;
      await this.executar(c);
    } finally {
      this.executando = false;
    }
  }
  private async executar(c: CampanhaPersistida): Promise<void> {
    const item = c.itens.find((i) => i.estado === 'pendente');
    if (!item) {
      this.atualizar(c, { operacao: { ...c.operacao, estado: 'concluida' } });
      return;
    }
    const bloqueio = await this.bloqueio(c, item);
    if (!this.mesmaRevisao(c)) return;
    if (bloqueio) {
      this.registrarBloqueio(c, item, bloqueio);
      return;
    }
    const reservada = this.atualizarItem(c, item, { estado: 'enviando' });
    let comprovante: Readonly<{ identificadorExterno?: string }>;
    try {
      comprovante = await this.enviar(reservada, item);
    } catch (erro) {
      await this.registrarFalha(reservada, item, this.d.codigoErro(erro));
      return;
    }
    const atual = this.d.repositorio.obter(c.lojaId, c.operacao.id);
    this.atualizarItem(atual, item, { estado: 'aceito', ...comprovante });
  }
  private async enviar(c: CampanhaPersistida, item: DestinatarioPersistidoCampanha) {
    return this.d.enviar(
      {
        lojaId: c.lojaId,
        contatoId: item.telefone,
        sessaoId: c.sessaoId ?? '',
        validaAteEmMs: c.expiraEmMs ?? 0,
        texto: textoCampanha(c, item.nome),
        ...(c.arquivoId ? { arquivoId: c.arquivoId } : {}),
      },
      async () => this.mesmaRevisao(c) && !(await this.bloqueio(c, item)) && this.mesmaRevisao(c),
    );
  }
  private async bloqueio(
    c: CampanhaPersistida,
    item: DestinatarioPersistidoCampanha,
  ): Promise<string | null> {
    const impedimento = this.impedimentoExecucao(c);
    if (impedimento) return impedimento;
    const fonte = await this.d.fonte(c.lojaId);
    if (!fonte.vigente || fonte.checksum !== c.snapshotChecksum || fonte.nomeLoja !== c.nomeLoja)
      return 'fonte_alterada';
    const contato = fonte.contatos.find((i) => i.clienteId === item.clienteId);
    if (contato?.telefone !== item.telefone || contato.nome !== item.nome)
      return 'cadastro_alterado';
    return contato.bloqueio ?? (await this.d.bloqueioTelefone(c.lojaId, item.telefone));
  }
  private impedimentoExecucao(c: CampanhaPersistida): string | null {
    if (c.operacao.estado !== 'em_execucao') return 'campanha_interrompida';
    if ((c.expiraEmMs ?? 0) <= this.d.agora()) return 'teste_expirado';
    return this.d.sessao(c.lojaId) !== c.sessaoId || c.sessaoId === null ? 'sessao_alterada' : null;
  }
  private async registrarFalha(
    c: CampanhaPersistida,
    item: DestinatarioPersistidoCampanha,
    codigo: string,
  ): Promise<void> {
    const atual = this.d.repositorio.obter(c.lojaId, c.operacao.id);
    if (codigo === 'MENSAGEM_INVALIDA') {
      const motivo = await this.bloqueio(atual, item);
      if (motivo) {
        this.registrarRecusaFinal(atual, item, motivo);
        return;
      }
    }
    const transitorio = codigo === 'ENVIO_EM_ANDAMENTO' || codigo === 'CANAL_INDISPONIVEL';
    const falhaSegura = [
      'TELEFONE_INVALIDO',
      'NUMERO_SEM_WHATSAPP',
      'MIDIA_INVALIDA',
      'MENSAGEM_INVALIDA',
      'FALHA_VALIDACAO_DESTINATARIO',
    ].includes(codigo);
    this.atualizarItem(
      atual,
      item,
      {
        estado: transitorio
          ? atual.operacao.estado === 'cancelada'
            ? 'cancelado'
            : 'pendente'
          : falhaSegura
            ? 'falha'
            : 'indeterminado',
        motivo: codigo,
      },
      (transitorio || !falhaSegura) && atual.operacao.estado !== 'cancelada'
        ? 'Envio pausado. Confira o WhatsApp antes de retomar.'
        : undefined,
    );
  }
  private registrarRecusaFinal(
    c: CampanhaPersistida,
    item: DestinatarioPersistidoCampanha,
    motivo: string,
  ): void {
    if (motivo === 'campanha_interrompida') {
      this.atualizarItem(c, item, {
        estado: c.operacao.estado === 'cancelada' ? 'cancelado' : 'pendente',
        motivo,
      });
    } else if (['sessao_alterada', 'fonte_alterada', 'teste_expirado'].includes(motivo)) {
      this.atualizarItem(
        c,
        item,
        { estado: 'pendente', motivo },
        'Envio pausado. Confira conexão, fonte e validade do teste.',
      );
    } else this.atualizarItem(c, item, { estado: 'bloqueado', motivo });
  }
  private registrarBloqueio(
    c: CampanhaPersistida,
    item: DestinatarioPersistidoCampanha,
    motivo: string,
  ): void {
    if (['sessao_alterada', 'fonte_alterada', 'teste_expirado'].includes(motivo)) {
      this.atualizar(c, {
        operacao: { ...c.operacao, estado: 'pausada' },
        aviso: 'Campanha pausada: confira conexão, fonte e validade do teste.',
      });
    } else this.atualizarItem(c, item, { estado: 'bloqueado', motivo });
  }
  private mesmaRevisao(c: CampanhaPersistida): boolean {
    return this.d.repositorio.obter(c.lojaId, c.operacao.id).operacao.versao === c.operacao.versao;
  }
  private atualizarItem(
    c: CampanhaPersistida,
    item: DestinatarioPersistidoCampanha,
    mudanca: Partial<DestinatarioPersistidoCampanha>,
    pausar?: string,
  ) {
    return this.atualizar(c, {
      itens: c.itens.map((i) => (i.clienteId === item.clienteId ? { ...i, ...mudanca } : i)),
      ...(pausar
        ? {
            operacao: {
              ...c.operacao,
              estado: c.operacao.estado === 'cancelada' ? 'cancelada' : 'pausada',
            },
            aviso: pausar,
          }
        : {}),
    });
  }
  private atualizar(
    c: CampanhaPersistida,
    alteracoes: Partial<CampanhaPersistida>,
  ): CampanhaPersistida {
    const atualizada = {
      ...c,
      ...alteracoes,
      operacao: { ...(alteracoes.operacao ?? c.operacao), versao: c.operacao.versao + 1 },
      atualizadaEmMs: this.d.agora(),
    };
    this.d.repositorio.salvar(atualizada, c.operacao);
    return atualizada;
  }
}
