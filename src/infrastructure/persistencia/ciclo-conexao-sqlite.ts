import type { DatabaseSync } from 'node:sqlite';

const conexoesComprometidas = new WeakSet<DatabaseSync>();
const ERRO_REVERSAO = 'A conexão local precisa ser reaberta após falha de reversão.';
const RESERVA_PROTEGIDA = 16;
const ERRO_ENCERRAMENTO = 'A persistência local está encerrando ou já foi encerrada.';

export type EstadoOperacoesSqlite = Readonly<{
  limiteOperacoes: number;
  reservaProtegida: number;
  protecaoInterrompida: boolean;
  aceitasProtegidas: number;
  recusadasProtegidas: number;
  falhasProtecao: number;
  pendentes: number;
  ativa: boolean;
  encerrando: boolean;
  encerrada: boolean;
  comprometida: boolean;
  aceitas: number;
  concluidas: number;
  falhas: number;
  falhasRelogio: number;
  recusadas: number;
  esperaTotalMs: number;
  execucaoTotalMs: number;
  maiorEsperaMs: number;
  maiorExecucaoMs: number;
}>;

export function reverterTransacaoSqlite(banco: DatabaseSync): void {
  if (conexoesComprometidas.has(banco)) throw new Error(ERRO_REVERSAO);
  try {
    if (!banco.isOpen) throw new Error('Conexão fechada.');
    if (banco.isTransaction) banco.exec('ROLLBACK');
    if (banco.isTransaction) throw new Error('A transação permaneceu aberta.');
  } catch {
    conexoesComprometidas.add(banco);
    throw new Error(ERRO_REVERSAO);
  }
}

export class CicloConexaoSqlite {
  private operacao: Promise<void> = Promise.resolve();
  private encerramento: Promise<void> | undefined;
  private pendentes = 0;
  private ativa = false;
  private encerrando = false;
  private encerrada = false;
  private ultimoInstante = 0;
  private protecaoInterrompida = false;
  private readonly medicoes = {
    aceitas: 0,
    aceitasProtegidas: 0,
    recusadasProtegidas: 0,
    falhasProtecao: 0,
    concluidas: 0,
    falhas: 0,
    falhasRelogio: 0,
    recusadas: 0,
    esperaTotalMs: 0,
    execucaoTotalMs: 0,
    maiorEsperaMs: 0,
    maiorExecucaoMs: 0,
  };

  constructor(
    private readonly banco: DatabaseSync,
    private readonly agora: () => number = () => performance.now(),
    private readonly limiteOperacoes = 256,
    private readonly aoFalharProtecao: () => void = () => undefined,
  ) {
    if (!Number.isSafeInteger(limiteOperacoes) || limiteOperacoes < 1)
      throw new Error('O limite de operações locais precisa ser um inteiro positivo.');
  }

  get comprometida(): boolean {
    return conexoesComprometidas.has(this.banco);
  }

  estadoOperacoes(): EstadoOperacoesSqlite {
    return {
      ...this.medicoes,
      limiteOperacoes: this.limiteOperacoes,
      reservaProtegida: RESERVA_PROTEGIDA,
      protecaoInterrompida: this.protecaoInterrompida,
      pendentes: this.pendentes,
      ativa: this.ativa,
      encerrando: this.encerrando,
      encerrada: this.encerrada,
      comprometida: this.comprometida,
    };
  }

  executar<T>(operacao: () => Promise<T>): Promise<T> {
    return this.admitir(operacao, false);
  }

  executarProtegida<T>(operacao: () => Promise<T>): Promise<T> {
    return this.admitir(operacao, true);
  }

  private admitir<T>(operacao: () => Promise<T>, protegida: boolean): Promise<T> {
    if (this.encerrando || this.encerrada) return this.recusar(ERRO_ENCERRAMENTO, protegida);
    const capacidade = this.limiteOperacoes + (protegida ? RESERVA_PROTEGIDA : 0);
    if (this.pendentes + Number(this.ativa) >= capacidade)
      return this.recusar('O limite de operações locais foi atingido. Aguarde a fila.', protegida);
    const chegada = this.lerInstante();
    this.pendentes += 1;
    this.medicoes.aceitas += 1;
    if (protegida) this.medicoes.aceitasProtegidas += 1;
    const resultado = this.operacao.then(() => this.executarAceita(operacao, chegada));
    this.operacao = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }

  private recusar(mensagem: string, protegida: boolean): Promise<never> {
    this.medicoes.recusadas += 1;
    if (protegida) {
      this.medicoes.recusadasProtegidas += 1;
      this.protecaoInterrompida = true;
      try {
        this.aoFalharProtecao();
      } catch {
        this.medicoes.falhasProtecao += 1;
      }
    }
    return Promise.reject(new Error(mensagem));
  }

  fechar(): void {
    if (this.ativa || this.pendentes)
      throw new Error('Há operações locais pendentes. Aguarde encerrar() antes de fechar.');
    this.encerrando = true;
    if (this.banco.isOpen) this.banco.close();
    this.encerrada = true;
  }

  encerrar(): Promise<void> {
    if (this.encerramento) return this.encerramento;
    this.encerrando = true;
    this.encerramento = this.operacao.then(() => {
      this.fechar();
    });
    return this.encerramento;
  }

  private async executarAceita<T>(operacao: () => Promise<T>, chegada: number): Promise<T> {
    this.pendentes -= 1;
    this.ativa = true;
    const inicio = this.lerInstante();
    const espera = Math.max(0, inicio - chegada);
    this.medicoes.esperaTotalMs += espera;
    this.medicoes.maiorEsperaMs = Math.max(this.medicoes.maiorEsperaMs, espera);
    try {
      if (this.comprometida) throw new Error(ERRO_REVERSAO);
      if (!this.banco.isOpen) throw new Error(ERRO_ENCERRAMENTO);
      const resultado = await operacao();
      this.conferirTransacaoEncerrada();
      return resultado;
    } catch (erro) {
      this.medicoes.falhas += 1;
      this.conferirTransacaoEncerrada();
      throw erro;
    } finally {
      this.ativa = false;
      this.medicoes.concluidas += 1;
      const duracao = Math.max(0, this.lerInstante() - inicio);
      this.medicoes.execucaoTotalMs += duracao;
      this.medicoes.maiorExecucaoMs = Math.max(this.medicoes.maiorExecucaoMs, duracao);
    }
  }

  private conferirTransacaoEncerrada(): void {
    if (this.banco.isOpen && this.banco.isTransaction) {
      conexoesComprometidas.add(this.banco);
      throw new Error(ERRO_REVERSAO);
    }
  }

  private lerInstante(): number {
    try {
      const instante = this.agora();
      if (!Number.isFinite(instante)) throw new Error('Relógio inválido.');
      this.ultimoInstante = Math.max(this.ultimoInstante, instante);
    } catch {
      this.medicoes.falhasRelogio += 1;
    }
    return this.ultimoInstante;
  }
}
