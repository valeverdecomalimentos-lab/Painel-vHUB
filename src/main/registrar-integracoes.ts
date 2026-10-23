import { join } from 'node:path';
import { registrarCampanhas } from './registrar-campanhas';
import { dialog, ipcMain } from 'electron';
import { notificarAtualizacaoConsumer } from './notificacao-consumer';
import { criarNotificadorPedidos } from './notificacao-pedidos';
import { criarAvisosProducaoWhatsapp } from './avisos-producao-whatsapp';
import pino from 'pino';
import {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
  ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL,
  validarEntradaConfiguracaoAtendimento,
  type EstadoConfiguracaoAtendimento,
  type ImagemCardapioImportada,
} from '@contracts/configuracao-atendimento';
import {
  validarEnvioTesteWhatsapp,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
  WHATSAPP_STATUS_CHANNEL,
} from '@contracts/operacoes-integracoes';
import type {
  ComprovanteEnvioTeste,
  ResultadoOperacao,
  StatusWhatsapp,
} from '@contracts/operacoes-integracoes';
import { falhaIntegracao as falha } from './falhas-integracoes';
import { AdapterWhatsappWeb, FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import {
  ContextoOperacionalLocal,
  RepositorioMidiaCardapio,
  type FonteContextoOperacional,
} from '@infrastructure/configuracao';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';
import { aguardarDrenagemAtendimento } from './aguardar-drenagem-atendimento';
import { IdentificarContatosAtendimento } from './identificar-contatos-atendimento';
import { registrarControleConversas } from './registrar-controle-conversas';
import { registrarPerfilLoja } from './registrar-perfil-loja';
import { registrarImpressaoCardapio } from './registrar-impressao-cardapio';
import { registrarPedidosAtendimento } from './registrar-pedidos-atendimento';
import { registrarIaPedidos } from './registrar-ia-pedidos';
import { criarFerramentasIaOperacionais } from './criar-assistente-pedido';
import { criarConsultaEnderecoPedido } from './criar-consulta-endereco-pedido';
import { criarConsultaFinanceiraWhatsapp } from './criar-consulta-financeira-whatsapp';
import { obterCamposCardapio, obterPersonalizacaoMenu } from './estado-editor-atendimento';
import { IntegracoesConsumer } from './integracoes-consumer';
import {
  converterStatusWhatsapp,
  criarStatusWhatsappDesconectado,
  publicarStatus,
} from './status-whatsapp';

let whatsapp: AdapterWhatsappWeb | null = null;
let lojaWhatsapp: string | null = null;
let pararObservacao: (() => void) | null = null;
let pararMensagens: (() => Promise<void>) | null = null;
let diretorioDados = '';
let operacaoWhatsapp: Promise<unknown> | null = null;
let encerramentoIntegracoes: Promise<void> | null = null;
let contextoOperacional: FonteContextoOperacional | null = null;
let integracoesConsumer: IntegracoesConsumer | null = null;
let persistenciaAtendimento: PersistenciaAtendimentoSqlite | null = null;
let atendimentoWhatsapp: AtendimentoWhatsapp | null = null;
let encerrarCampanhas: (() => Promise<void>) | null = null;
const logAtendimento = pino({ name: 'atendimento-whatsapp' });
const LIMITE_DRENAGEM_ATENDIMENTO_MS = 30_000;

export function registrarIntegracoes(
  diretorioUsuario: string,
  contexto: FonteContextoOperacional = new ContextoOperacionalLocal(
    join(diretorioUsuario, 'configuracao', 'contexto-operacional.v1.json'),
  ),
): void {
  diretorioDados = diretorioUsuario;
  contextoOperacional = contexto;
  integracoesConsumer = new IntegracoesConsumer(diretorioUsuario, {
    notificar: notificarAtualizacaoConsumer,
    falha,
    lojaAtiva: obterLojaAtiva,
    sucesso,
    validarAtivo: validarAplicativoAtivo,
  });
  persistenciaAtendimento = new PersistenciaAtendimentoSqlite(
    join(diretorioUsuario, 'atendimento.sqlite'),
  );
  const identificacao = criarIdentificacaoContatos(persistenciaAtendimento);
  atendimentoWhatsapp = new AtendimentoWhatsapp(persistenciaAtendimento, {
    notificarPedido: criarNotificadorPedidos(persistenciaAtendimento, obterLojaAtiva),
    registrarContato: (loja, contato) => identificacao.registrarEntrada(loja, contato),
    ...criarFerramentasIaOperacionais(
      persistenciaAtendimento,
      diretorioUsuario,
      (consulta) =>
        integracoesConsumer?.consultarCatalogoAtendimento(consulta.lojaId, consulta.termo) ??
        Promise.resolve(undefined),
    ),
    consultarEnderecoPedido: criarConsultaEnderecoPedido({
      registrarFalha: (codigo) => {
        logAtendimento.warn({ codigo }, 'Endereço cadastrado indisponível; solicitar ao cliente.');
      },
      sessao: () => ({ lojaId: lojaWhatsapp, adapter: whatsapp }),
      consultar: (loja, telefone) =>
        integracoesConsumer?.obterEnderecoPorTelefone(loja, telefone) ?? Promise.resolve(undefined),
    }),
    consultarFinanceiro: criarConsultaFinanceiraWhatsapp({
      sessao: () => ({ lojaId: lojaWhatsapp, adapter: whatsapp }),
      consultar: async (solicitacao) => {
        if (!integracoesConsumer) throw new Error('Consumer indisponível.');
        return integracoesConsumer.consultarFinanceiro(solicitacao);
      },
      registrarFalha: () => {
        logAtendimento.error(
          { codigo: 'CONSULTA_FINANCEIRA_INDISPONIVEL' },
          'Consulta Consumer indisponível; encaminhada para uma pessoa.',
        );
      },
    }),
    registrarFalha: (codigo) => {
      logAtendimento.error({ codigo }, 'Falha sanitizada no atendimento pelo WhatsApp.');
    },
  });

  registrarAtendimentoOperacional(identificacao);
  prepararCampanhas();
  registrarWhatsapp();
  integracoesConsumer.registrar();
}

function prepararCampanhas(): void {
  if (!integracoesConsumer || !persistenciaAtendimento)
    throw new Error('Integrações indisponíveis.');
  encerrarCampanhas = registrarCampanhas({
    diretorioUsuario: diretorioDados,
    lojaAtiva: obterLojaAtiva,
    validarAtivo: validarAplicativoAtivo,
    consumer: integracoesConsumer,
    persistencia: persistenciaAtendimento,
    sessao: () => ({ lojaId: lojaWhatsapp, canal: whatsapp }),
  });
}
function criarIdentificacaoContatos(persistencia: PersistenciaAtendimentoSqlite) {
  return new IdentificarContatosAtendimento(
    persistencia,
    (loja, telefones) =>
      integracoesConsumer?.obterNomesPorTelefones(loja, telefones) ?? Promise.resolve(new Map()),
    () => ({ lojaId: lojaWhatsapp, adapter: whatsapp }),
  );
}

function registrarAtendimentoOperacional(identificacao: IdentificarContatosAtendimento): void {
  if (persistenciaAtendimento === null) throw new Error('Atendimento indisponível.');
  registrarConfiguracaoAtendimento();
  const contextoDados = {
    lojaAtiva: obterLojaAtiva,
    validarAtivo: validarAplicativoAtivo,
    diretorioUsuario: diretorioDados,
    identificarContatos: identificacao.consultar.bind(identificacao),
    ...criarAvisosProducaoWhatsapp(() => ({
      lojaId: lojaWhatsapp,
      canal: whatsapp,
      atendimento: atendimentoWhatsapp,
    })),
  };
  registrarIaPedidos(persistenciaAtendimento, contextoDados);
  registrarPedidosAtendimento(persistenciaAtendimento, contextoDados);
  registrarPerfilLoja(persistenciaAtendimento, contextoDados);
  registrarImpressaoCardapio(persistenciaAtendimento, contextoDados);
  registrarControleConversas(persistenciaAtendimento, contextoDados);
}

function registrarWhatsapp(): void {
  ipcMain.handle(WHATSAPP_STATUS_CHANNEL, () => statusWhatsapp());
  ipcMain.handle(WHATSAPP_INICIAR_CHANNEL, () =>
    executarComandoWhatsapp(
      async () => {
        await prepararWhatsapp();
        const adaptador = whatsapp;
        if (adaptador === null) throw new Error('WhatsApp indisponível.');
        return converterStatusWhatsapp(await adaptador.iniciar());
      },
      'FALHA_INICIALIZACAO',
      'Não foi possível iniciar o WhatsApp.',
    ),
  );
  ipcMain.handle(WHATSAPP_DESCONECTAR_CHANNEL, () =>
    executarComandoWhatsapp(
      async () => {
        await encerrarWhatsapp();
        return statusWhatsapp();
      },
      'FALHA_ENCERRAMENTO',
      'Não foi possível encerrar o WhatsApp.',
    ),
  );
  ipcMain.handle(WHATSAPP_ENVIAR_TESTE_CHANNEL, async (_evento, valor: unknown) => {
    try {
      validarDisponibilidadeWhatsapp();
      const entrada = validarEnvioTesteWhatsapp(valor);
      if (whatsapp === null)
        throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'WhatsApp indisponível.');
      const comprovante = await whatsapp.enviarMensagemManual(entrada);
      const valorComprovante: ComprovanteEnvioTeste = {
        mensagemId: comprovante.identificadorExterno ?? null,
        telefoneMascarado: mascararTelefone(entrada.telefone),
        enviadoEm: new Date(comprovante.aceitoEmMs).toISOString(),
      };
      return sucesso(valorComprovante);
    } catch (erro) {
      return falha(erro, 'FALHA_ENVIO', 'Não foi possível concluir o envio manual.');
    }
  });
}

function registrarConfiguracaoAtendimento(): void {
  ipcMain.handle(ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL, () => obterConfiguracaoAtendimento());
  ipcMain.handle(ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL, (_evento, valor: unknown) =>
    salvarConfiguracaoAtendimento(valor),
  );
  ipcMain.handle(ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL, () => importarImagemCardapio());
}

async function importarImagemCardapio(): Promise<
  ResultadoOperacao<ImagemCardapioImportada | null>
> {
  try {
    validarAplicativoAtivo();
    const selecao = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    const caminho = selecao.filePaths[0];
    if (selecao.canceled || caminho === undefined) return sucesso(null);
    const repositorio = new RepositorioMidiaCardapio(join(diretorioDados, 'midias-cardapio'));
    return sucesso(await repositorio.importar(caminho));
  } catch (erro) {
    return falha(erro, 'MIDIA_CARDAPIO_INVALIDA', 'Não foi possível importar a imagem.');
  }
}

async function obterConfiguracaoAtendimento(): Promise<
  ResultadoOperacao<EstadoConfiguracaoAtendimento>
> {
  try {
    validarAplicativoAtivo();
    if (persistenciaAtendimento === null) throw new Error('Atendimento indisponível.');
    const lojaId = await obterLojaAtiva();
    const resultado = await persistenciaAtendimento.executar((transacao) =>
      transacao.obterConfiguracao(lojaId),
    );
    if (!resultado.ok) throw new Error(resultado.error.mensagem);
    return sucesso({
      ...obterCamposCardapio(resultado.value),
      configurada: resultado.value !== undefined,
      nomeLoja: resultado.value?.menu.nomeLoja ?? null,
      ...obterPersonalizacaoMenu(resultado.value?.menu),
    });
  } catch (erro) {
    return falha(
      erro,
      'FALHA_CONFIGURACAO_ATENDIMENTO',
      'Não foi possível consultar a configuração do atendimento.',
    );
  }
}

async function salvarConfiguracaoAtendimento(
  valor: unknown,
): Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>> {
  try {
    validarAplicativoAtivo();
    if (persistenciaAtendimento === null) throw new Error('Atendimento indisponível.');
    const entrada = validarEntradaConfiguracaoAtendimento(valor);
    const { nomeLoja, saudacao, rotulos, ...cardapio } = entrada;
    await persistenciaAtendimento.salvarConfiguracao(await obterLojaAtiva(), {
      ...cardapio,
      menu: {
        nomeLoja,
        ...(saudacao === undefined ? {} : { saudacao }),
        ...(rotulos === undefined ? {} : { rotulos }),
      },
    });
    return sucesso({ ...entrada, configurada: true });
  } catch (erro) {
    return falha(
      erro,
      'FALHA_CONFIGURACAO_ATENDIMENTO',
      'Não foi possível salvar a configuração do atendimento.',
    );
  }
}

function validarAplicativoAtivo(): void {
  if (encerramentoIntegracoes !== null) throw new Error('O aplicativo está encerrando.');
}

export function encerrarIntegracoes(): Promise<void> {
  if (encerramentoIntegracoes !== null) return encerramentoIntegracoes;
  encerramentoIntegracoes = Promise.resolve().then(async () => {
    await encerrarCampanhas?.();
    await operacaoWhatsapp;
    try {
      await drenarAtendimentoAntesDeEncerrarCanal();
    } finally {
      await integracoesConsumer?.encerrar();
      persistenciaAtendimento?.fechar();
      persistenciaAtendimento = null;
      integracoesConsumer = null;
      atendimentoWhatsapp = null;
    }
  });
  return encerramentoIntegracoes;
}

async function drenarAtendimentoAntesDeEncerrarCanal(): Promise<void> {
  const drenagem = atendimentoWhatsapp?.encerrar() ?? Promise.resolve();
  let drenou = false;
  try {
    drenou = await aguardarDrenagemAtendimento(drenagem, LIMITE_DRENAGEM_ATENDIMENTO_MS);
    if (!drenou)
      logAtendimento.warn(
        { codigo: 'LIMITE_DRENAGEM_ATENDIMENTO' },
        'A drenagem excedeu o limite; o canal será encerrado para interromper a operação externa.',
      );
  } finally {
    await encerrarWhatsapp(drenou);
  }
  await drenagem;
}

async function executarComandoWhatsapp<T>(
  operacao: () => Promise<T>,
  codigoFalha: string,
  mensagemFalha: string,
): Promise<ResultadoOperacao<T>> {
  try {
    validarDisponibilidadeWhatsapp();
  } catch (erro) {
    return falha(erro, 'CANAL_INDISPONIVEL', 'O WhatsApp está ocupado.');
  }
  const atual = Promise.resolve()
    .then(operacao)
    .then(sucesso, (erro: unknown) => falha<T>(erro, codigoFalha, mensagemFalha));
  operacaoWhatsapp = atual;
  try {
    return await atual;
  } finally {
    operacaoWhatsapp = null;
  }
}

function validarDisponibilidadeWhatsapp(): void {
  if (encerramentoIntegracoes !== null) {
    throw new FalhaWhatsappWeb('CANAL_INDISPONIVEL', 'O aplicativo está encerrando.');
  }
  if (operacaoWhatsapp !== null) {
    throw new FalhaWhatsappWeb(
      'CANAL_INDISPONIVEL',
      'Aguarde a operação atual do WhatsApp terminar.',
    );
  }
}

async function prepararWhatsapp(): Promise<void> {
  const lojaId = await obterLojaAtiva();
  if (whatsapp !== null && lojaWhatsapp === lojaId) return;
  const candidato = new AdapterWhatsappWeb({
    diretorioMidias: join(diretorioDados, 'midias-cardapio'),
    identificadorSessao: lojaId,
    diretorioSessoes: join(diretorioDados, 'sessoes-whatsapp'),
  });
  await encerrarWhatsapp();
  whatsapp = candidato;
  lojaWhatsapp = lojaId;
  pararObservacao = whatsapp.observarStatus((status) => {
    publicarStatus(converterStatusWhatsapp(status));
  });
  pararMensagens = atendimentoWhatsapp?.observar(whatsapp, lojaId) ?? null;
}

async function encerrarWhatsapp(aguardarDrenagem = true): Promise<void> {
  const drenagem = (pararMensagens?.() ?? Promise.resolve()).then(
    () => true,
    () => false,
  );
  pararMensagens = null;
  if (aguardarDrenagem) await drenagem;
  pararObservacao?.();
  pararObservacao = null;
  const atual = whatsapp;
  whatsapp = null;
  lojaWhatsapp = null;
  try {
    if (atual !== null) await atual.encerrar();
  } finally {
    publicarStatus(criarStatusWhatsappDesconectado());
  }
  if (!(await drenagem))
    throw new Error('Não foi possível concluir o registro do atendimento antes de encerrar.');
}

async function obterLojaAtiva(): Promise<string> {
  if (contextoOperacional === null) throw new Error('Contexto operacional indisponível.');
  return contextoOperacional.obterIdLojaAtiva();
}

function statusWhatsapp(): StatusWhatsapp {
  return whatsapp === null
    ? criarStatusWhatsappDesconectado()
    : converterStatusWhatsapp(whatsapp.consultarStatus());
}

function sucesso<T>(valor: T): ResultadoOperacao<T> {
  return { ok: true, valor };
}

function mascararTelefone(telefone: string): string {
  const digitos = telefone.replace(/\D/g, '');
  return digitos.length <= 4 ? '****' : `${'*'.repeat(digitos.length - 4)}${digitos.slice(-4)}`;
}
