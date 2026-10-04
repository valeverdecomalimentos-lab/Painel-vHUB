import { contextBridge, ipcRenderer } from 'electron';
import { APPLICATION_INFO_CHANNEL, assertApplicationInfo } from '@contracts/application-info';
import type { PainelApi } from '@contracts/painel-api';
import {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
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
import {
  CONSUMER_CONSULTAR_DRIVE_CHANNEL,
  CONSUMER_DIAGNOSTICAR_CHANNEL,
  CONSUMER_SINCRONIZAR_DRIVE_CHANNEL,
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  CONSUMER_VALIDAR_DOWNLOAD_CHANNEL,
  validarEnvioTesteWhatsapp,
  validarLinkDrive,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
  WHATSAPP_STATUS_CHANNEL,
} from '@contracts/operacoes-integracoes';
import type {
  BackupDrive,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  ResultadoOperacao,
  RestauracaoConsumer,
  SnapshotConsumerDrive,
  StatusWhatsapp,
  ValidacaoDownloadDrive,
} from '@contracts/operacoes-integracoes';
import { invocarIpcComLimite } from './invocar-ipc-com-limite';

const api: PainelApi = {
  applicationInfo: async () =>
    assertApplicationInfo(await ipcRenderer.invoke(APPLICATION_INFO_CHANNEL)),
  atendimento: {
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
    diagnosticar: async () =>
      ipcRenderer.invoke(CONSUMER_DIAGNOSTICAR_CHANNEL) as Promise<DiagnosticoFirebird>,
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
    validarRestauracao: async () =>
      ipcRenderer.invoke(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL) as Promise<
        ResultadoOperacao<RestauracaoConsumer>
      >,
  },
};

contextBridge.exposeInMainWorld('painel', api);
