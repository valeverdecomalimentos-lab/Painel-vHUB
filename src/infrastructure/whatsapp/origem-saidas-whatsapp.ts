export class OrigemSaidasWhatsapp {
  private readonly programaticas = new Set<string>();
  private aguardandoId = 0;
  private retidas: Readonly<{ id: string; publicar: () => Promise<void> }>[] = [];
  private publicacoes: Promise<void> = Promise.resolve();
  private ativa = true;

  async enviar(
    operacao: () => Promise<string | undefined>,
    verificar?: () => Promise<void>,
  ): Promise<string | undefined> {
    let publicacao: Promise<void>;
    do {
      publicacao = this.publicacoes;
      await publicacao;
      await verificar?.();
    } while (publicacao !== this.publicacoes);
    if (!this.ativa) throw new Error('Sessão de mensagens encerrada.');
    this.aguardandoId += 1;
    try {
      const id = await operacao();
      if (id) {
        this.programaticas.add(id);
        if (this.programaticas.size > 2048) {
          const antiga = this.programaticas.values().next().value;
          if (antiga !== undefined) this.programaticas.delete(antiga);
        }
      }
      return id;
    } finally {
      this.aguardandoId -= 1;
      if (this.aguardandoId === 0) await this.publicarRetidas();
    }
  }
  observar(id: string, publicar: () => Promise<void>): Promise<void> {
    if (!this.ativa || this.programaticas.has(id)) return Promise.resolve();
    if (this.aguardandoId > 0 && this.retidas.length < 1000) {
      this.retidas.push({ id, publicar });
      return Promise.resolve();
    }
    this.publicacoes = this.publicacoes.then(() => (this.ativa ? publicar() : undefined));
    return this.publicacoes;
  }
  aguardar(): Promise<void> {
    return this.publicacoes;
  }
  estaAtiva(): boolean {
    return this.ativa;
  }
  encerrar(): void {
    this.ativa = false;
    this.retidas = [];
    this.programaticas.clear();
  }
  private async publicarRetidas(): Promise<void> {
    const retidas = this.retidas;
    this.retidas = [];
    for (const evento of retidas) await this.observar(evento.id, evento.publicar);
  }
}
