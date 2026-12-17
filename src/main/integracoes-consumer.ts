import { join } from 'node:path';
import pino from 'pino';
import {
  MONITOR_CONSUMER_OBTER,
  MONITOR_CONSUMER_SALVAR,
  MONITOR_CONSUMER_VERIFICAR,
  validarConfiguracaoMonitorConsumer,
  type EstadoMonitorConsumer,
} from '@contracts/monitoramento-consumer';
import type { ConsultaFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import { responderConsultaFinanceiraCliente } from '@application/atendimento/consultar-financeiro-cliente';
import {
  avaliarValidadeBackupConsumer,
  INTERVALO_VERIFICACAO_CONSUMER_MS,
} from '@domains/consumer/validade-backup-consumer';
import { MonitorBackupConsumer } from '@infrastructure/consumer/monitor-backup-consumer';
import { ipcMain } from 'electron';
import {
  CONSUMER_CREDENCIAL_OBTER_CHANNEL,
  CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
  validarEntradaCredenciaisConsumer,
  type CredencialFirebird,
  type EstadoConfiguracaoConsumer,
} from '@contracts/configuracao-consumer';
import {
  CONSUMER_CONSULTAR_DRIVE_CHANNEL,
  CONSUMER_DIAGNOSTICAR_CHANNEL,
  CONSUMER_IMPORTAR_SNAPSHOT_CHANNEL,
  CONSUMER_LISTAR_CLIENTES_CHANNEL,
  CONSUMER_LISTAR_PRODUTOS_CHANNEL,
  CONSUMER_OBTER_PERFIL_CLIENTE_CHANNEL,
  CONSUMER_SINCRONIZAR_DRIVE_CHANNEL,
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  CONSUMER_VALIDAR_DOWNLOAD_CHANNEL,
  validarLinkDrive,
  validarIdRegistroConsumer,
  type ClienteConsumer,
  type ListaProjetadaConsumer,
  type PerfilClienteConsumer,
  type ProdutoConsumer,
  type RestauracaoConsumer,
  type ResultadoOperacao,
  type SnapshotConsumerImportado,
} from '@contracts/operacoes-integracoes';
import {
  consultarBackupDrivePublico,
  diagnosticarFirebird,
  ProjecaoConsumerSqlite,
  RestauradorConsumerIsolado,
  SnapshotDriveLocal,
  VisaoConsumerProjetada,
  validarDownloadBackupDrivePublico,
} from '@infrastructure/consumer';
import { CofreCredenciaisConsumer } from '@infrastructure/configuracao';
import { importarSnapshotConsumer } from './importar-snapshot-consumer';
import { lerFonteConsumerCampanhas } from '@infrastructure/consumer/fonte-consumer-campanhas';
import { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import {
  ServicoParceiroConsumerLocal,
  caminhoBancoParceiroConsumer,
} from './servico-parceiro-consumer-local';
import { registrarServicoParceiroConsumer } from './registrar-servico-parceiro-consumer';
import { registrarCatalogoConsumer } from './registrar-catalogo-consumer';
import {
  CONSUMER_PARCEIRO_ESTADO,
  CONSUMER_PARCEIRO_EMITIR,
} from '@contracts/configuracao-parceiro-consumer';

import type { ContextoConsumer } from './contexto-consumer';

const logConsumer = pino({ name: 'integracoes-consumer' });
const CREDENCIAIS_PUBLICAS_PADRAO_FIREBIRD: readonly CredencialFirebird[] = [
  { usuario: 'SYSDBA', senha: 'masterkey' },
];

export class IntegracoesConsumer {
  async fonteCampanhas(loja: string) {
    return lerFonteConsumerCampanhas(this.projecao, this.visao, loja);
  }
  private readonly monitor: MonitorBackupConsumer;
  private temporizador: ReturnType<typeof setInterval> | null = null;
  private verificacao: Promise<void> | null = null;
  private encerrando = false;
  private ultimoAvisoFalhaEmMs = 0;
  private readonly cofre: CofreCredenciaisConsumer;
  private readonly credencialParceiro: CredencialParceiroConsumerSqlite;
  private readonly servicoParceiro: ServicoParceiroConsumerLocal;
  private readonly projecao: ProjecaoConsumerSqlite;
  private readonly visao: VisaoConsumerProjetada;
  private readonly restaurador = new RestauradorConsumerIsolado();
  private readonly snapshots: SnapshotDriveLocal;
  private cancelamento: AbortController | null = null;
  private operacao: Promise<unknown> | null = null;
  private atualizacao: Promise<boolean> | null = null;
  private recuperacao: Promise<void>;

  constructor(
    private readonly diretorioUsuario: string,
    private readonly contexto: ContextoConsumer,
  ) {
    this.monitor = new MonitorBackupConsumer(
      join(diretorioUsuario, 'configuracao', 'fontes-consumer'),
    );
    this.snapshots = new SnapshotDriveLocal(join(this.diretorioUsuario, 'snapshots-consumer'));
    this.projecao = new ProjecaoConsumerSqlite(
      join(this.diretorioUsuario, 'projecao-consumer.sqlite'),
    );
    this.visao = new VisaoConsumerProjetada(this.projecao);
    this.cofre = new CofreCredenciaisConsumer(
      join(this.diretorioUsuario, 'segredos', 'credenciais-consumer.v1.json'),
    );
    this.credencialParceiro = new CredencialParceiroConsumerSqlite(
      caminhoBancoParceiroConsumer(this.diretorioUsuario),
    );
    this.servicoParceiro = new ServicoParceiroConsumerLocal(
      caminhoBancoParceiroConsumer(this.diretorioUsuario),
      this.credencialParceiro,
      () => this.contexto.lojaAtiva(),
    );
    this.recuperacao = this.snapshots.recuperar();
    void this.recuperacao.catch(() => undefined);
  }
  obterNomesPorTelefones(lojaId: string, telefones: readonly string[]) {
    this.contexto.validarAtivo();
    return this.visao.obterNomesPorTelefones(lojaId, telefones);
  }
  async consultarCatalogoAtendimento(lojaId: string, termo: string) {
    this.contexto.validarAtivo();
    if (lojaId !== (await this.contexto.lojaAtiva())) return undefined;
    return this.visao.consultarNomesProdutos(lojaId, termo, Date.now());
  }
  async obterEnderecoPorTelefone(lojaId: string, telefone: string) {
    this.contexto.validarAtivo();
    if (lojaId !== (await this.contexto.lojaAtiva())) return undefined;
    return this.visao.obterEnderecoPorTelefone(lojaId, telefone, Date.now());
  }
  registrar(): void {
    this.registrarParceiro();
    registrarCatalogoConsumer(this.diretorioUsuario, this.contexto, (operacao) =>
      this.executar(operacao),
    );
    ipcMain.handle(MONITOR_CONSUMER_OBTER, () => this.executar(() => this.estadoMonitor()));
    ipcMain.handle(MONITOR_CONSUMER_SALVAR, async (_evento, valor: unknown) => {
      const salvo = await this.executar(async () => {
        const lojaId = await this.contexto.lojaAtiva();
        const configuracao = validarConfiguracaoMonitorConsumer(valor);
        await this.monitor.salvar(lojaId, configuracao);
        return this.estadoMonitor();
      });
      if (!salvo.ok) return salvo;
      const resultado = await this.executar(async () => {
        await this.atualizarFonteConfigurada();
        return this.estadoMonitor();
      });
      return resultado.ok
        ? resultado
        : {
            ...resultado,
            erro: {
              ...resultado.erro,
              mensagem:
                'Pasta salva, mas a importação falhou. Verifique o Firebird ou informe a credencial personalizada.',
            },
          };
    });
    ipcMain.handle(MONITOR_CONSUMER_VERIFICAR, () =>
      this.executar(async () => {
        if (!(await this.atualizarFonteConfigurada())) await this.verificarFonte(true);
        return this.estadoMonitor();
      }),
    );
    this.temporizador = setInterval(() => void this.verificarFonteSegura(), 60_000);
    this.temporizador.unref();
    void this.atualizarFonteNaAbertura();
    ipcMain.handle(CONSUMER_CREDENCIAL_OBTER_CHANNEL, () => this.obterCredencial());
    ipcMain.handle(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, (_evento, valor: unknown) =>
      this.salvarCredencial(valor),
    );
    ipcMain.handle(CONSUMER_DIAGNOSTICAR_CHANNEL, () => diagnosticarFirebird());
    ipcMain.handle(CONSUMER_CONSULTAR_DRIVE_CHANNEL, (_evento, valor: unknown) =>
      this.consultarDrive(valor),
    );
    ipcMain.handle(CONSUMER_VALIDAR_DOWNLOAD_CHANNEL, (_evento, valor: unknown) =>
      this.validarDownload(valor),
    );
    ipcMain.handle(CONSUMER_SINCRONIZAR_DRIVE_CHANNEL, (_evento, valor: unknown) =>
      this.sincronizarDrive(valor),
    );
    ipcMain.handle(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL, () => this.validarRestauracao());
    ipcMain.handle(CONSUMER_IMPORTAR_SNAPSHOT_CHANNEL, () => this.importar());
    ipcMain.handle(CONSUMER_LISTAR_CLIENTES_CHANNEL, () => this.listarClientes());
    ipcMain.handle(CONSUMER_LISTAR_PRODUTOS_CHANNEL, () => this.listarProdutos());
    ipcMain.handle(CONSUMER_OBTER_PERFIL_CLIENTE_CHANNEL, (_evento, valor: unknown) =>
      this.obterPerfilCliente(valor),
    );
  }
  private registrarParceiro(): void {
    ipcMain.handle(CONSUMER_PARCEIRO_ESTADO, () =>
      this.executar(async () => this.credencialParceiro.estado(await this.contexto.lojaAtiva())),
    );
    ipcMain.handle(CONSUMER_PARCEIRO_EMITIR, () =>
      this.executar(async () =>
        this.credencialParceiro.emitirSeAusente(await this.contexto.lojaAtiva()),
      ),
    );
    registrarServicoParceiroConsumer(this.servicoParceiro, (operacao) => this.executar(operacao));
  }
  async encerrar(): Promise<void> {
    this.encerrando = true;
    if (this.temporizador !== null) clearInterval(this.temporizador);
    await this.monitor.encerrar();
    await this.verificacao;
    await this.atualizacao?.catch(() => undefined);
    this.cancelamento?.abort();
    await Promise.all([this.operacao, this.snapshots.encerrar()]);
    this.projecao.fechar();
    await this.servicoParceiro.encerrar();
    await this.credencialParceiro.encerrar();
  }

  private async obterCredencial(): Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>> {
    return this.executar(async () => this.cofre.consultarEstado(await this.contexto.lojaAtiva()));
  }

  private async salvarCredencial(
    valor: unknown,
  ): Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>> {
    const salvo = await this.executar(async () =>
      this.cofre.salvar(await this.contexto.lojaAtiva(), validarEntradaCredenciaisConsumer(valor)),
    );
    if (!salvo.ok) return salvo;
    const resultado = await this.executar(async () => {
      await this.atualizarFonteConfigurada();
      return salvo.valor;
    });
    return resultado.ok
      ? resultado
      : {
          ...resultado,
          erro: {
            ...resultado.erro,
            mensagem:
              'Credencial salva, mas a importação falhou. Confira a pasta e tente Atualizar dados agora.',
          },
        };
  }

  private async consultarDrive(valor: unknown) {
    return this.executar(() => consultarBackupDrivePublico(validarLinkDrive(valor)));
  }

  private async validarDownload(valor: unknown) {
    return this.executar(() =>
      validarDownloadBackupDrivePublico(
        validarLinkDrive(valor),
        join(this.diretorioUsuario, 'staging-consumer'),
      ),
    );
  }

  private async sincronizarDrive(valor: unknown) {
    const resultado = await this.executar(async () => {
      await this.recuperarSnapshots();
      return this.snapshots.sincronizar(await this.contexto.lojaAtiva(), validarLinkDrive(valor));
    });
    return resultado.ok
      ? resultado
      : { ...resultado, erro: { ...resultado.erro, codigo: 'FALHA_SNAPSHOT_DRIVE' } };
  }

  private validarRestauracao(): Promise<ResultadoOperacao<RestauracaoConsumer>> {
    return this.executarExclusiva(async () => {
      const lojaId = await this.contexto.lojaAtiva();
      return this.restaurador.validar(
        await this.snapshots.obterMaisRecente(lojaId),
        this.novoCancelamento(),
        await this.obterCredenciaisParaRestauracao(lojaId),
      );
    }).then((resultado) =>
      resultado.ok
        ? resultado
        : { ...resultado, erro: { ...resultado.erro, codigo: 'FALHA_RESTAURACAO_CONSUMER' } },
    );
  }

  private importar(): Promise<ResultadoOperacao<SnapshotConsumerImportado>> {
    return this.executarExclusiva(async () => {
      const lojaId = await this.contexto.lojaAtiva();
      return this.importarSnapshot(lojaId, await this.obterCredenciaisParaRestauracao(lojaId));
    });
  }

  private async atualizarFonteNaAbertura(): Promise<void> {
    try {
      const lojaId = await this.contexto.lojaAtiva();
      if (!(await this.monitor.obter(lojaId)).link) return;
      if (!(await this.atualizarFonteConfigurada())) await this.verificarFonteSegura();
    } catch {
      if (!this.encerrando)
        this.notificar(
          'Não foi possível atualizar os dados Consumer na abertura. A última base válida foi mantida. Confira Drive e Firebird; se a senha foi alterada, informe a credencial personalizada.',
        );
    }
  }

  private atualizarFonteConfigurada(): Promise<boolean> {
    const anterior = this.atualizacao ?? Promise.resolve(false);
    const atual = anterior
      .catch(() => false)
      .then(() => this.executarAtualizacaoFonteConfigurada());
    this.atualizacao = atual;
    void atual
      .finally(() => {
        if (this.atualizacao === atual) this.atualizacao = null;
      })
      .catch(() => undefined);
    return atual;
  }

  private async executarAtualizacaoFonteConfigurada(): Promise<boolean> {
    if (this.operacao !== null) await this.operacao;
    await this.recuperarSnapshots();
    const lojaId = await this.contexto.lojaAtiva();
    const link = (await this.monitor.obter(lojaId)).link;
    if (!link) return false;
    const credenciais = await this.obterCredenciaisParaRestauracao(lojaId);
    const resultado = await this.executarExclusiva(async () => {
      const conferirFonteAtual = async (): Promise<void> => {
        const atual = await this.monitor.obter(lojaId);
        if (atual.link !== link || lojaId !== (await this.contexto.lojaAtiva()))
          throw new Error('A fonte Consumer mudou durante a atualização.');
      };
      await conferirFonteAtual();
      await this.snapshots.sincronizar(lojaId, link);
      await conferirFonteAtual();
      const backup = await this.snapshots.obterMaisRecente(lojaId);
      const projetado = await this.projecao.obterAtual(lojaId);
      if (backup.sha256 !== projetado?.checksum)
        await this.importarSnapshot(lojaId, credenciais, conferirFonteAtual);
      await this.monitor.verificar(lojaId, true);
    });
    if (!resultado.ok) throw new Error('Atualização Consumer indisponível.');
    this.notificarEstadoMonitor(await this.estadoMonitor());
    return true;
  }

  private async obterCredenciaisParaRestauracao(
    lojaId: string,
  ): Promise<readonly CredencialFirebird[]> {
    const estado = await this.cofre.consultarEstado(lojaId);
    return estado.principalConfigurada
      ? this.cofre.obter(lojaId)
      : CREDENCIAIS_PUBLICAS_PADRAO_FIREBIRD;
  }

  private async importarSnapshot(
    lojaId: string,
    credenciais: readonly Readonly<{ usuario: string; senha: string }>[],
    validarAtualidade?: () => Promise<void>,
  ): Promise<SnapshotConsumerImportado> {
    return importarSnapshotConsumer({
      credenciais,
      lojaId,
      novoCancelamento: () => this.novoCancelamento(),
      projecao: this.projecao,
      restaurador: this.restaurador,
      snapshots: this.snapshots,
      ...(validarAtualidade === undefined ? {} : { validarAtualidade }),
    });
  }

  readonly consultarFinanceiro: ConsultaFinanceiraAtendimento = async (solicitacao) => {
    this.contexto.validarAtivo();
    if (solicitacao.lojaId !== (await this.contexto.lojaAtiva()))
      throw new Error('A loja ativa mudou.');
    const config = await this.monitor.obter(solicitacao.lojaId);
    if (!config.consultaFinanceiraHabilitada || !/^\d{8,15}$/.test(solicitacao.contatoId))
      return {
        texto:
          'A consulta financeira exige autorização da loja e telefone verificado desta conversa. Aguarde um atendente.',
        exigeHumano: true,
      };
    const perfil = await this.visao.obterPerfilPorTelefone(
      solicitacao.lojaId,
      solicitacao.contatoId,
    );
    return responderConsultaFinanceiraCliente(solicitacao, perfil, Date.now());
  };

  private async estadoMonitor(): Promise<EstadoMonitorConsumer> {
    const lojaId = await this.contexto.lojaAtiva();
    const snapshot = await this.projecao.obterAtual(lojaId);
    return {
      ...(await this.monitor.obter(lojaId)),
      backupImportadoEmMs: snapshot?.backupEmMs ?? null,
      validade: avaliarValidadeBackupConsumer(snapshot?.backupEmMs ?? null, Date.now()),
    };
  }

  private async verificarFonteSegura(): Promise<void> {
    try {
      await this.verificarFonte();
    } catch {
      if (
        !this.encerrando &&
        Date.now() - this.ultimoAvisoFalhaEmMs >= INTERVALO_VERIFICACAO_CONSUMER_MS
      ) {
        this.ultimoAvisoFalhaEmMs = Date.now();
        this.notificar(
          'Não foi possível verificar a fonte Consumer. Confira a configuração no painel.',
        );
      }
    }
  }

  private async verificarFonte(forcar = false): Promise<void> {
    if (this.encerrando) return;
    if (this.verificacao !== null) return this.verificacao;
    const atual = this.executarVerificacaoFonte(forcar);
    this.verificacao = atual;
    try {
      await atual;
    } finally {
      if (this.verificacao === atual) this.verificacao = null;
    }
  }

  private async executarVerificacaoFonte(forcar: boolean): Promise<void> {
    const lojaId = await this.contexto.lojaAtiva();
    const resultado = await this.monitor.verificar(lojaId, forcar);
    if (!resultado.consultou || this.encerrando || lojaId !== (await this.contexto.lojaAtiva()))
      return;
    const estado = await this.estadoMonitor();
    this.notificarEstadoMonitor(estado);
    if (estado.link) await this.atualizarFonteConfigurada();
  }

  private notificarEstadoMonitor(estado: EstadoMonitorConsumer): void {
    if (estado.erro !== null) this.notificar(estado.erro);
    else if (estado.backupRemotoEmMs === null) {
      if (estado.validade !== 'vigente')
        this.notificar(
          'O nome do backup no Drive não informa a data de origem. Baixe e importe para verificar a data gravada no arquivo.',
        );
    } else if (avaliarValidadeBackupConsumer(estado.backupRemotoEmMs, Date.now()) !== 'vigente')
      this.notificar(
        'Atualize o backup Consumer no Drive. Dados com mais de 48 horas ou sem data verificável ficam bloqueados para consultas financeiras.',
      );
    else if (
      estado.validade !== 'vigente' ||
      (estado.backupImportadoEmMs ?? 0) < estado.backupRemotoEmMs
    )
      this.notificar(
        'Há um backup mais recente no Drive. Importe-o no vHUB para atualizar as consultas financeiras.',
      );
  }

  private notificar(mensagem: string): void {
    try {
      this.contexto.notificar?.(mensagem);
    } catch {
      logConsumer.warn(
        { codigo: 'NOTIFICACAO_CONSUMER_INDISPONIVEL' },
        'Não foi possível exibir a notificação Consumer; consulte o estado no painel.',
      );
    }
  }

  private listarClientes(): Promise<ResultadoOperacao<ListaProjetadaConsumer<ClienteConsumer>>> {
    return this.executar(async () => this.visao.listarClientes(await this.contexto.lojaAtiva()));
  }

  private listarProdutos(): Promise<ResultadoOperacao<ListaProjetadaConsumer<ProdutoConsumer>>> {
    return this.executar(async () => this.visao.listarProdutos(await this.contexto.lojaAtiva()));
  }

  private obterPerfilCliente(valor: unknown): Promise<ResultadoOperacao<PerfilClienteConsumer>> {
    return this.executar(async () => {
      const perfil = await this.visao.obterPerfilCliente(
        await this.contexto.lojaAtiva(),
        validarIdRegistroConsumer(valor),
      );
      if (perfil === undefined)
        throw new Error('Cliente não encontrado no snapshot Consumer atual.');
      return perfil;
    });
  }

  private async executar<T>(operacao: () => Promise<T>): Promise<ResultadoOperacao<T>> {
    try {
      this.contexto.validarAtivo();
      return this.contexto.sucesso(await operacao());
    } catch (erro) {
      return this.contexto.falha(
        erro,
        'FALHA_CONSUMER',
        'Não foi possível concluir a operação Consumer.',
      );
    }
  }

  private async executarExclusiva<T>(operacao: () => Promise<T>): Promise<ResultadoOperacao<T>> {
    if (this.operacao !== null)
      return this.contexto.falha(
        new Error('A operação Consumer já está em andamento.'),
        'FALHA_IMPORTACAO_CONSUMER',
        'Não foi possível concluir a operação Consumer.',
      );
    const atual = this.executar(operacao);
    this.operacao = atual;
    try {
      return await atual;
    } finally {
      this.operacao = null;
      this.cancelamento = null;
    }
  }

  private recuperarSnapshots(): Promise<void> {
    return this.recuperacao.catch(async () => {
      this.recuperacao = this.snapshots.recuperar();
      await this.recuperacao;
    });
  }

  private novoCancelamento(): AbortSignal {
    this.cancelamento = new AbortController();
    return this.cancelamento.signal;
  }
}
