/* eslint-disable max-lines -- A ponte IPC do painel agrupa os contratos expostos ao renderer. */
import { contextBridge, ipcRenderer } from 'electron';
import { apiCampanhas } from './api-campanhas';
import { PEDIDO_PREVIA, validarPreviaPedido } from '@contracts/previa-pedido';
import { IA_MODELOS_GEMINI_LISTAR, validarModelosGemini } from '@contracts/modelos-ia';
import {
  PEDIDO_EDITAR,
  PEDIDO_HISTORICO,
  validarConsultaPedidos,
  validarEntradaEdicaoPedido,
  validarHistoricoPedido,
  validarReferenciaPedido,
} from '@contracts/gestao-pedidos-atendimento';
import {
  PEDIDOS_LISTAR,
  PEDIDO_REVISAR,
  PEDIDO_IMPRIMIR,
  validarEntradaRevisaoPedido,
  validarEntradaImpressaoPedido,
  validarResultadoPedidos,
  validarResultadoPedido,
  validarResultadoPedidoOperacao,
} from '@contracts/pedidos-atendimento';
import {
  IA_PEDIDO_OBTER,
  IA_PEDIDO_SALVAR,
  IA_PEDIDO_TESTAR,
  validarConfiguracaoIaPedido,
  validarTesteIaPedido,
} from '@contracts/ia-pedido';
import {
  PERFIL_LOJA_OBTER,
  PERFIL_LOJA_SALVAR,
  PERFIL_LOJA_IMPORTAR_LOGO,
  CARDAPIO_IMPRIMIR,
  IMPRESSORAS_LISTAR,
  validarResultadoImpressoras,
  validarPerfilLoja,
  validarResultadoPerfilLoja,
  validarResultadoLogoLoja,
  validarResultadoImpressao,
} from '@contracts/perfil-loja';
import {
  ATENDIMENTO_CONVERSAS_SUSPENSAS,
  ATENDIMENTO_RETOMAR_BOT,
  ATENDIMENTO_ASSUMIR,
  validarEntradaRetomadaBot,
  validarResultadoConversasSuspensas,
  validarResultadoRetomadaBot,
  validarResultadoAssuncaoAtendimento,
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
import {
  CONSUMER_PARCEIRO_ESTADO,
  CONSUMER_PARCEIRO_EMITIR,
  CONSUMER_PARCEIRO_SERVICO_ESTADO,
  CONSUMER_PARCEIRO_SERVICO_INICIAR,
  CONSUMER_PARCEIRO_SERVICO_PARAR,
  estadoServicoParceiroConsumerSchema,
  estadoCredencialParceiroConsumerSchema,
  emissaoCredencialParceiroConsumerSchema,
} from '@contracts/configuracao-parceiro-consumer';
import {
  CONSUMER_CATALOGO_ESTADO,
  CONSUMER_CATALOGO_IMPORTAR,
  estadoCatalogoConsumerSchema,
} from '@contracts/catalogo-exportado-consumer';
import {
  CONSUMER_PEDIDO_PREPARAR,
  CONSUMER_PEDIDO_PUBLICAR,
  CONSUMER_PEDIDO_ESTADO,
  referenciaPublicacaoAtendimentoConsumerSchema,
  entradaPublicacaoAtendimentoConsumerSchema,
  resumoPublicacaoAtendimentoConsumerSchema,
  comprovantePublicacaoAtendimentoConsumerSchema,
  estadoPublicacaoAtendimentoConsumerSchema,
} from '@contracts/publicacao-atendimento-consumer';
const TEMPO_IMPORTACAO_CONSUMER_MS = 20 * 60_000;
const api: PainelApi = {
  campanhas: apiCampanhas,
  pedidos: {
    previa: async (referencia) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PEDIDO_PREVIA, validarReferenciaPedido(referencia)),
          'Atualize o pedido para conferir a prévia.',
        ),
        validarPreviaPedido,
      ),
    listar: async (consulta) =>
      validarResultadoPedidos(
        await invocarIpcComLimite(
          consulta === undefined
            ? ipcRenderer.invoke(PEDIDOS_LISTAR)
            : ipcRenderer.invoke(PEDIDOS_LISTAR, validarConsultaPedidos(consulta)),
          'Atualize a lista de pedidos.',
        ),
      ),
    editar: async (entrada) =>
      validarResultadoPedido(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PEDIDO_EDITAR, validarEntradaEdicaoPedido(entrada)),
          'Confira a revisão antes de repetir a edição.',
        ),
      ),
    historico: async (referencia) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PEDIDO_HISTORICO, validarReferenciaPedido(referencia)),
          'Atualize a linha do tempo.',
        ),
        validarHistoricoPedido,
      ),
    revisar: async (entrada) =>
      validarResultadoPedido(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PEDIDO_REVISAR, validarEntradaRevisaoPedido(entrada)),
          'Confira o pedido antes de repetir.',
        ),
      ),
    imprimir: async (entrada) =>
      validarResultadoImpressao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PEDIDO_IMPRIMIR, validarEntradaImpressaoPedido(entrada)),
          'Confira a fila da impressora antes de repetir.',
          120000,
        ),
      ),
  },
  loja: {
    impressoras: async () =>
      validarResultadoImpressoras(
        await invocarIpcComLimite(
          ipcRenderer.invoke(IMPRESSORAS_LISTAR),
          'Não foi possível consultar as impressoras agora.',
        ),
      ),
    perfil: async () =>
      validarResultadoPerfilLoja(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PERFIL_LOJA_OBTER),
          'A consulta do perfil excedeu o tempo limite.',
        ),
      ),
    salvarPerfil: async (entrada) =>
      validarResultadoPerfilLoja(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PERFIL_LOJA_SALVAR, validarPerfilLoja(entrada)),
          'O salvamento do perfil excedeu o tempo limite. Confira antes de repetir.',
        ),
      ),
    importarLogo: async () =>
      validarResultadoLogoLoja(
        await invocarIpcComLimite(
          ipcRenderer.invoke(PERFIL_LOJA_IMPORTAR_LOGO),
          'A seleção da logo excedeu o tempo limite.',
          120000,
        ),
      ),
    imprimirCardapio: async () =>
      validarResultadoImpressao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CARDAPIO_IMPRIMIR),
          'A impressão excedeu o tempo limite. Confira a fila da impressora antes de repetir.',
          120000,
        ),
      ),
  },
  applicationInfo: async () =>
    assertApplicationInfo(await ipcRenderer.invoke(APPLICATION_INFO_CHANNEL)),
  atendimento: {
    assumirAtendimento: async (entrada) =>
      validarResultadoAssuncaoAtendimento(
        await invocarIpcComLimite(
          ipcRenderer.invoke(ATENDIMENTO_ASSUMIR, validarEntradaRetomadaBot(entrada)),
          'Confira o estado da conversa antes de assumir novamente.',
        ),
      ),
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
    modelosGemini: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(IA_MODELOS_GEMINI_LISTAR),
          'A consulta de modelos excedeu o prazo.',
          10000,
        ),
        validarModelosGemini,
      ),
    pedido: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(IA_PEDIDO_OBTER),
          'A consulta IA excedeu o prazo.',
        ),
        validarConfiguracaoIaPedido,
      ),
    salvarPedido: async (entrada) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(IA_PEDIDO_SALVAR, validarConfiguracaoIaPedido(entrada)),
          'Confira a configuração IA antes de repetir.',
        ),
        validarConfiguracaoIaPedido,
      ),
    testarPedido: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(IA_PEDIDO_TESTAR),
          'O teste IA excedeu o prazo.',
          20000,
        ),
        validarTesteIaPedido,
      ),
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
    estadoPedido: async (id) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(
            CONSUMER_PEDIDO_ESTADO,
            referenciaPublicacaoAtendimentoConsumerSchema.parse({ id }),
          ),
          'A consulta da publicação excedeu o tempo limite.',
        ),
        (valor) => estadoPublicacaoAtendimentoConsumerSchema.nullable().parse(valor),
      ),
    prepararPedido: async (entrada) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(
            CONSUMER_PEDIDO_PREPARAR,
            entradaPublicacaoAtendimentoConsumerSchema.parse(entrada),
          ),
          'A conferência do pedido excedeu o tempo limite.',
        ),
        (valor) => resumoPublicacaoAtendimentoConsumerSchema.parse(valor),
      ),
    publicarPedido: async (entrada) =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(
            CONSUMER_PEDIDO_PUBLICAR,
            entradaPublicacaoAtendimentoConsumerSchema.parse(entrada),
          ),
          'A publicação pode ter sido concluída. Confira o Consumer antes de repetir.',
        ),
        (valor) => comprovantePublicacaoAtendimentoConsumerSchema.parse(valor),
      ),
    estadoCatalogo: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_CATALOGO_ESTADO),
          'A consulta do cardápio Consumer excedeu o tempo limite.',
        ),
        (valor) => estadoCatalogoConsumerSchema.nullable().parse(valor),
      ),
    importarCatalogo: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_CATALOGO_IMPORTAR),
          'A importação pode ter sido concluída. Consulte o estado antes de repetir.',
        ),
        (valor) => estadoCatalogoConsumerSchema.nullable().parse(valor),
      ),
    estadoParceiro: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_PARCEIRO_ESTADO),
          'A consulta da credencial do parceiro excedeu o tempo limite.',
        ),
        (valor) => estadoCredencialParceiroConsumerSchema.parse(valor),
      ),
    emitirTokenParceiro: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_PARCEIRO_EMITIR),
          'A emissão pode ter sido concluída. Consulte o estado antes de repetir.',
        ),
        (valor) => emissaoCredencialParceiroConsumerSchema.parse(valor),
      ),
    servicoParceiro: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_PARCEIRO_SERVICO_ESTADO),
          'A consulta do serviço local excedeu o tempo limite.',
        ),
        (valor) => estadoServicoParceiroConsumerSchema.parse(valor),
      ),
    iniciarServicoParceiro: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_PARCEIRO_SERVICO_INICIAR),
          'Confira se o serviço local iniciou antes de repetir.',
        ),
        (valor) => estadoServicoParceiroConsumerSchema.parse(valor),
      ),
    pararServicoParceiro: async () =>
      validarResultadoPedidoOperacao(
        await invocarIpcComLimite(
          ipcRenderer.invoke(CONSUMER_PARCEIRO_SERVICO_PARAR),
          'Confira se o serviço local parou antes de repetir.',
        ),
        (valor) => estadoServicoParceiroConsumerSchema.parse(valor),
      ),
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
          TEMPO_IMPORTACAO_CONSUMER_MS,
        ),
      ),
    verificarAtualizacao: async () =>
      validarResultadoMonitorConsumer(
        await invocarIpcComLimite(
          ipcRenderer.invoke(MONITOR_CONSUMER_VERIFICAR),
          'A verificação da fonte excedeu o tempo limite.',
          TEMPO_IMPORTACAO_CONSUMER_MS,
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
