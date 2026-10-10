import { contextBridge, ipcRenderer } from 'electron';
import {
  ATENDIMENTO_CONVERSAS_SUSPENSAS,
  ATENDIMENTO_RETOMAR_BOT,
  validarEntradaRetomadaBot,
  validarResultadoConversasSuspensas,
  validarResultadoRetomadaBot,
} from '@contracts/controle-conversas-atendimento';
import {
  MONITOR_CONSUMER_OBTER,
  MONITOR_CONSUMER_SALVAR,
  MONITOR_CONSUMER_VERIFICAR,
  validarConfiguracaoMonitorConsumer,
  validarResultadoMonitorConsumer,
} from '@contracts/monitoramento-consumer';
import { APPLICATION_INFO_CHANNEL, assertApplicationInfo } from '@contracts/application-info';
import type { PainelApi } from '@contracts/painel-api';
import {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
  ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL,
  validarEntradaConfiguracaoAtendimento,
  validarResultadoConfiguracaoAtendimento,
} from '@contracts/configuracao-atendimento';
import {
  IA_REMOVER_CREDENCIAL_CHANNEL,
  IA_SALVAR_CREDENCIAL_CHANNEL,
  IA_STATUS_CHANNEL,
  validarEntradaCredencialIa,
  validarProvedorIa,
} from '@contracts/configuracao-ia';
import type { EstadoConfiguracaoIa } from '@contracts/configuracao-ia';
import type { EstadoConfiguracaoConsumer } from '@contracts/configuracao-consumer';
import {
  CONSUMER_CREDENCIAL_OBTER_CHANNEL,
  CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
  validarEntradaCredenciaisConsumer,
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
  validarEnvioTesteWhatsapp,
  validarIdRegistroConsumer,
  validarLinkDrive,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
  WHATSAPP_STATUS_CHANNEL,
} from '@contracts/operacoes-integracoes';
import type {
  BackupDrive,
  ClienteConsumer,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  ResultadoOperacao,
  RestauracaoConsumer,
  ListaProjetadaConsumer,
  PerfilClienteConsumer,
  ProdutoConsumer,
  SnapshotConsumerImportado,
  SnapshotConsumerDrive,
  StatusWhatsapp,
  ValidacaoDownloadDrive,
} from '@contracts/operacoes-integracoes';
import { invocarIpcComLimite } from './invocar-ipc-com-limite';

const api: PainelApi = {
  applicationInfo: async () =>
    assertApplicationInfo(await ipcRenderer.invoke(APPLICATION_INFO_CHANNEL)),
  atendimento: {
    conversasSuspensas: async () =>
      validarResultadoConversasSuspensas(
        await invocarIpcComLimite(
          ipcRenderer.invoke(ATENDIMENTO_CONVERSAS_SUSPENSAS),
          'A consulta de conversas excedeu o tempo limite.',
        ),
      ),
    retomarBot: async (entrada) =>
      validarResultadoRetomadaBot(
        await invocarIpcComLimite(
          ipcRenderer.invoke(ATENDIMENTO_RETOMAR_BOT, validarEntradaRetomadaBot(entrada)),
          'A retomada excedeu o tempo limite. Atualize a lista antes de repetir.',
        ),
      ),
    configuracao: async () =>
      validarResultadoConfiguracaoAtendimento(
        await invocarIpcComLimite(
          ipcRenderer.invoke(ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL),
          'A consulta da configuração do atendimento excedeu o tempo limite.',
        ),
      ),
    salvarConfiguracao: async (entrada) => {
      const entradaValidada = validarEntradaConfiguracaoAtendimento(entrada);
      return validarResultadoConfiguracaoAtendimento(
        await invocarIpcComLimite(
          ipcRenderer.invoke(ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL, entradaValidada),
          'O salvamento da configuração excedeu o tempo limite; consulte o estado antes de repetir.',
        ),
      );
    },
    importarImagemCardapio: async () =>
      ipcRenderer.invoke(ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL) as ReturnType<
        PainelApi['atendimento']['importarImagemCardapio']
      >,
  },
  configuracaoIa: {
    status: async () =>
      ipcRenderer.invoke(IA_STATUS_CHANNEL) as Promise<ResultadoOperacao<EstadoConfiguracaoIa>>,
    salvar: async (entrada) =>
      ipcRenderer.invoke(
        IA_SALVAR_CREDENCIAL_CHANNEL,
        validarEntradaCredencialIa(entrada),
      ) as Promise<ResultadoOperacao<EstadoConfiguracaoIa>>,
    remover: async (provedor) =>
      ipcRenderer.invoke(IA_REMOVER_CREDENCIAL_CHANNEL, validarProvedorIa(provedor)) as Promise<
        ResultadoOperacao<EstadoConfiguracaoIa>
      >,
  },
  whatsapp: {
    status: async () => ipcRenderer.invoke(WHATSAPP_STATUS_CHANNEL) as Promise<StatusWhatsapp>,
    iniciar: async () =>
      ipcRenderer.invoke(WHATSAPP_INICIAR_CHANNEL) as Promise<ResultadoOperacao<StatusWhatsapp>>,
    desconectar: async () =>
      ipcRenderer.invoke(WHATSAPP_DESCONECTAR_CHANNEL) as Promise<
        ResultadoOperacao<StatusWhatsapp>
      >,
    enviarTeste: async (entrada) =>
      ipcRenderer.invoke(
        WHATSAPP_ENVIAR_TESTE_CHANNEL,
        validarEnvioTesteWhatsapp(entrada),
      ) as Promise<ResultadoOperacao<ComprovanteEnvioTeste>>,
    aoMudarStatus: (ouvinte) => {
      const tratar = (_evento: Electron.IpcRendererEvent, status: StatusWhatsapp): void => {
        ouvinte(status);
      };
      ipcRenderer.on(WHATSAPP_STATUS_CHANNEL, tratar);
      return () => {
        ipcRenderer.removeListener(WHATSAPP_STATUS_CHANNEL, tratar);
      };
    },
  },
  consumer: {
    monitoramento: async () =>
      validarResultadoMonitorConsumer(
        await invocarIpcComLimite(
          ipcRenderer.invoke(MONITOR_CONSUMER_OBTER),
          'A consulta da fonte excedeu o tempo limite.',
        ),
      ),
    salvarMonitoramento: async (entrada) =>
      validarResultadoMonitorConsumer(
        await invocarIpcComLimite(
          ipcRenderer.invoke(MONITOR_CONSUMER_SALVAR, validarConfiguracaoMonitorConsumer(entrada)),
          'O salvamento da fonte excedeu o tempo limite. Consulte o estado antes de repetir.',
        ),
      ),
    verificarAtualizacao: async () =>
      validarResultadoMonitorConsumer(
        await invocarIpcComLimite(
          ipcRenderer.invoke(MONITOR_CONSUMER_VERIFICAR),
          'A verificação da fonte excedeu o tempo limite.',
        ),
      ),
    credencial: async () =>
      ipcRenderer.invoke(CONSUMER_CREDENCIAL_OBTER_CHANNEL) as Promise<
        ResultadoOperacao<EstadoConfiguracaoConsumer>
      >,
    diagnosticar: async () =>
      ipcRenderer.invoke(CONSUMER_DIAGNOSTICAR_CHANNEL) as Promise<DiagnosticoFirebird>,
    importarSnapshot: async () =>
      ipcRenderer.invoke(CONSUMER_IMPORTAR_SNAPSHOT_CHANNEL) as Promise<
        ResultadoOperacao<SnapshotConsumerImportado>
      >,
    listarClientes: async () =>
      ipcRenderer.invoke(CONSUMER_LISTAR_CLIENTES_CHANNEL) as Promise<
        ResultadoOperacao<ListaProjetadaConsumer<ClienteConsumer>>
      >,
    listarProdutos: async () =>
      ipcRenderer.invoke(CONSUMER_LISTAR_PRODUTOS_CHANNEL) as Promise<
        ResultadoOperacao<ListaProjetadaConsumer<ProdutoConsumer>>
      >,
    obterPerfilCliente: async (id) =>
      ipcRenderer.invoke(
        CONSUMER_OBTER_PERFIL_CLIENTE_CHANNEL,
        validarIdRegistroConsumer(id),
      ) as Promise<ResultadoOperacao<PerfilClienteConsumer>>,
    consultarDrive: async (link) =>
      ipcRenderer.invoke(CONSUMER_CONSULTAR_DRIVE_CHANNEL, validarLinkDrive(link)) as Promise<
        ResultadoOperacao<BackupDrive>
      >,
    validarDownload: async (link) =>
      ipcRenderer.invoke(CONSUMER_VALIDAR_DOWNLOAD_CHANNEL, validarLinkDrive(link)) as Promise<
        ResultadoOperacao<ValidacaoDownloadDrive>
      >,
    sincronizarDrive: async (link) =>
      ipcRenderer.invoke(CONSUMER_SINCRONIZAR_DRIVE_CHANNEL, validarLinkDrive(link)) as Promise<
        ResultadoOperacao<SnapshotConsumerDrive>
      >,
    salvarCredencial: async (entrada) =>
      ipcRenderer.invoke(
        CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
        validarEntradaCredenciaisConsumer(entrada),
      ) as Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>>,
    validarRestauracao: async () =>
      ipcRenderer.invoke(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL) as Promise<
        ResultadoOperacao<RestauracaoConsumer>
      >,
  },
};

contextBridge.exposeInMainWorld('painel', api);
