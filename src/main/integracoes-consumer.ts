import { join } from 'node:path';
import { ipcMain } from 'electron';
import {
  CONSUMER_CREDENCIAL_OBTER_CHANNEL,
  CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
  validarEntradaCredenciaisConsumer,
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
  ExtratorConsumerIsolado,
  ProjecaoConsumerSqlite,
  RestauradorConsumerIsolado,
  SnapshotDriveLocal,
  VisaoConsumerProjetada,
  validarDownloadBackupDrivePublico,
} from '@infrastructure/consumer';
import { CofreCredenciaisConsumer } from '@infrastructure/configuracao';

type ContextoConsumer = Readonly<{
  falha: <T>(erro: unknown, codigo: string, mensagem: string) => ResultadoOperacao<T>;
  lojaAtiva: () => Promise<string>;
  sucesso: <T>(valor: T) => ResultadoOperacao<T>;
  validarAtivo: () => void;
}>;

export class IntegracoesConsumer {
  private readonly cofre: CofreCredenciaisConsumer;
  private readonly projecao: ProjecaoConsumerSqlite;
  private readonly visao: VisaoConsumerProjetada;
  private readonly restaurador = new RestauradorConsumerIsolado();
  private readonly snapshots: SnapshotDriveLocal;
  private cancelamento: AbortController | null = null;
  private operacao: Promise<unknown> | null = null;
  private recuperacao: Promise<void>;

  constructor(
    private readonly diretorioUsuario: string,
    private readonly contexto: ContextoConsumer,
  ) {
    this.snapshots = new SnapshotDriveLocal(join(this.diretorioUsuario, 'snapshots-consumer'));
    this.projecao = new ProjecaoConsumerSqlite(
      join(this.diretorioUsuario, 'projecao-consumer.sqlite'),
    );
    this.visao = new VisaoConsumerProjetada(this.projecao);
    this.cofre = new CofreCredenciaisConsumer(
      join(this.diretorioUsuario, 'segredos', 'credenciais-consumer.v1.json'),
    );
    this.recuperacao = this.snapshots.recuperar();
    void this.recuperacao.catch(() => undefined);
  }

  registrar(): void {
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

  async encerrar(): Promise<void> {
    this.cancelamento?.abort();
    await Promise.all([this.operacao, this.snapshots.encerrar()]);
    this.projecao.fechar();
  }

  private async obterCredencial(): Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>> {
    return this.executar(async () => this.cofre.consultarEstado(await this.contexto.lojaAtiva()));
  }

  private async salvarCredencial(
    valor: unknown,
  ): Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>> {
    return this.executar(async () =>
      this.cofre.salvar(await this.contexto.lojaAtiva(), validarEntradaCredenciaisConsumer(valor)),
    );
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
      const credenciais = await this.cofre.obter(lojaId);
      if (credenciais.length === 0)
        throw new Error('Configure a credencial Firebird protegida antes de importar o Consumer.');
      const backup = await this.snapshots.obterMaisRecente(lojaId);
      const cancelamento = this.novoCancelamento();
      const extracao = await this.restaurador.comBancoRestaurado(
        backup,
        cancelamento,
        (banco) =>
          new ExtratorConsumerIsolado().extrair({
            ...(banco.credencial === undefined
              ? {}
              : {
                  ambiente: {
                    ...process.env,
                    ISC_PASSWORD: banco.credencial.senha,
                    ISC_USER: banco.credencial.usuario,
                  },
                }),
            destino: banco.destino,
            isql: banco.ferramentas.isql,
            sinal: cancelamento,
          }),
        credenciais,
      );
      const resultado = await this.projecao.importar({
        checksum: backup.sha256,
        extracao,
        extraidoEmMs: Date.now(),
        lojaId,
        origem: 'snapshot-drive-local',
      });
      return {
        checksum: resultado.snapshot.checksum,
        idempotente: resultado.idempotente,
        importadoEm: new Date(resultado.snapshot.importadoEmMs).toISOString(),
        snapshotId: resultado.snapshot.id,
      };
    });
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

  private async recuperarSnapshots(): Promise<void> {
    try {
      await this.recuperacao;
    } catch {
      this.recuperacao = this.snapshots.recuperar();
      await this.recuperacao;
    }
  }

  private novoCancelamento(): AbortSignal {
    this.cancelamento = new AbortController();
    return this.cancelamento.signal;
  }
}
