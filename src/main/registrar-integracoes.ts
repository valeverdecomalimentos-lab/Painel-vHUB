import { join } from 'node:path';
import { BrowserWindow, dialog, ipcMain, Notification } from 'electron';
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
import { FalhaDrivePublico, FalhaRestauracaoConsumer } from '@infrastructure/consumer';
import { AdapterWhatsappWeb, FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import {
  ContextoOperacionalLocal,
  FalhaCofreCredenciaisConsumer,
  FalhaMidiaCardapio,
  RepositorioMidiaCardapio,
  type FonteContextoOperacional,
} from '@infrastructure/configuracao';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';
import { registrarControleConversas } from './registrar-controle-conversas';
import { IntegracoesConsumer } from './integracoes-consumer';
import { converterStatusWhatsapp, criarStatusWhatsappDesconectado } from './status-whatsapp';

let whatsapp: AdapterWhatsappWeb | null = null;
let lojaWhatsapp: string | null = null;
let pararObservacao: (() => void) | null = null;
let pararMensagens: (() => void) | null = null;
let diretorioDados = '';
let operacaoWhatsapp: Promise<unknown> | null = null;
let encerramentoIntegracoes: Promise<void> | null = null;
let contextoOperacional: FonteContextoOperacional | null = null;
let integracoesConsumer: IntegracoesConsumer | null = null;
let persistenciaAtendimento: PersistenciaAtendimentoSqlite | null = null;
let atendimentoWhatsapp: AtendimentoWhatsapp | null = null;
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
    notificar: (mensagem) => {
      if (Notification.isSupported())
        new Notification({ title: 'Atualização Consumer — vHUB', body: mensagem }).show();
    },
    falha,
    lojaAtiva: obterLojaAtiva,
    sucesso,
    validarAtivo: validarAplicativoAtivo,
  });
  persistenciaAtendimento = new PersistenciaAtendimentoSqlite(
    join(diretorioUsuario, 'atendimento.sqlite'),
  );
  atendimentoWhatsapp = new AtendimentoWhatsapp(persistenciaAtendimento, {
    consultarFinanceiro: async (solicitacao) => {
      const atual = whatsapp;
      const sessaoCanalId = atual?.obterIdentificadorSessao();
      const telefone = await atual?.obterTelefoneVerificado(solicitacao.contatoId);
      if (
        !telefone ||
        atual !== whatsapp ||
        lojaWhatsapp !== solicitacao.lojaId ||
        integracoesConsumer === null
      )
        return {
          texto:
            'Não foi possível verificar o telefone desta conversa. Nenhum dado financeiro será divulgado. Aguarde um atendente.',
          exigeHumano: true,
        };
      const resposta = await integracoesConsumer
        .consultarFinanceiro({ ...solicitacao, contatoId: telefone })
        .catch(() => {
          logAtendimento.error(
            { codigo: 'CONSULTA_FINANCEIRA_INDISPONIVEL' },
            'Consulta Consumer indisponível; encaminhada para uma pessoa.',
          );
          return {
            texto:
              'Não foi possível consultar os dados financeiros com segurança. Aguarde um atendente.',
            exigeHumano: true,
          };
        });
      return { ...resposta, ...(sessaoCanalId === undefined ? {} : { sessaoCanalId }) };
    },
    registrarFalha: (codigo) => {
      logAtendimento.error({ codigo }, 'Falha sanitizada no atendimento pelo WhatsApp.');
    },
  });

  registrarAtendimentoOperacional();
  registrarWhatsapp();
  integracoesConsumer.registrar();
}

function registrarAtendimentoOperacional(): void {
  if (persistenciaAtendimento === null) throw new Error('Atendimento indisponível.');
  registrarConfiguracaoAtendimento();
  registrarControleConversas(persistenciaAtendimento, {
    lojaAtiva: obterLojaAtiva,
    validarAtivo: validarAplicativoAtivo,
  });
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

function obterPersonalizacaoMenu(
  menu: Pick<EstadoConfiguracaoAtendimento, 'saudacao' | 'rotulos'> | undefined,
) {
  if (!menu) return {};
  return {
    ...(menu.saudacao === undefined ? {} : { saudacao: menu.saudacao }),
    ...(menu.rotulos === undefined ? {} : { rotulos: menu.rotulos }),
  };
}

function obterCamposCardapio(
  configuracao:
    | Pick<EstadoConfiguracaoAtendimento, 'cardapioImagem' | 'cardapioTexto' | 'publicacaoCardapio'>
    | undefined,
) {
  return {
    cardapioImagem: configuracao?.cardapioImagem ?? null,
    cardapioTexto: configuracao?.cardapioTexto ?? '',
    publicacaoCardapio: configuracao?.publicacaoCardapio ?? null,
  };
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
    pararMensagens?.();
    pararMensagens = null;
    await operacaoWhatsapp;
    await drenarAtendimentoAntesDeEncerrarCanal();
    await integracoesConsumer?.encerrar();
    persistenciaAtendimento?.fechar();
    persistenciaAtendimento = null;
    integracoesConsumer = null;
    atendimentoWhatsapp = null;
  });
  return encerramentoIntegracoes;
}

async function drenarAtendimentoAntesDeEncerrarCanal(): Promise<void> {
  const drenagem = atendimentoWhatsapp?.encerrar() ?? Promise.resolve();
  const drenou = await concluirDentroDoLimite(drenagem, LIMITE_DRENAGEM_ATENDIMENTO_MS);
  if (!drenou) {
    logAtendimento.warn(
      { codigo: 'LIMITE_DRENAGEM_ATENDIMENTO' },
      'A drenagem excedeu o limite; o canal será encerrado para interromper a operação externa.',
    );
  }
  await encerrarWhatsapp();
  await drenagem;
}

async function concluirDentroDoLimite(operacao: Promise<void>, limiteMs: number): Promise<boolean> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<false>((resolve) => {
    temporizador = setTimeout(() => {
      resolve(false);
    }, limiteMs);
    temporizador.unref();
  });
  try {
    return await Promise.race([operacao.then(() => true as const), limite]);
  } finally {
    if (temporizador !== undefined) clearTimeout(temporizador);
  }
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

async function encerrarWhatsapp(): Promise<void> {
  pararMensagens?.();
  pararMensagens = null;
  pararObservacao?.();
  pararObservacao = null;
  const atual = whatsapp;
  whatsapp = null;
  lojaWhatsapp = null;
  if (atual !== null) await atual.encerrar();
  publicarStatus(criarStatusWhatsappDesconectado());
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

function publicarStatus(status: StatusWhatsapp): void {
  for (const janela of BrowserWindow.getAllWindows()) {
    janela.webContents.send(WHATSAPP_STATUS_CHANNEL, status);
  }
}

function sucesso<T>(valor: T): ResultadoOperacao<T> {
  return { ok: true, valor };
}

function falha<T>(
  erro: unknown,
  codigoPadrao: string,
  mensagemPadrao: string,
): ResultadoOperacao<T> {
  if (
    erro instanceof FalhaWhatsappWeb ||
    erro instanceof FalhaDrivePublico ||
    erro instanceof FalhaRestauracaoConsumer ||
    erro instanceof FalhaCofreCredenciaisConsumer ||
    erro instanceof FalhaMidiaCardapio
  ) {
    return { ok: false, erro: { codigo: erro.codigo, mensagem: erro.message } };
  }
  if (erro instanceof Error && erro.message.length <= 240) {
    return { ok: false, erro: { codigo: codigoPadrao, mensagem: erro.message } };
  }
  return { ok: false, erro: { codigo: codigoPadrao, mensagem: mensagemPadrao } };
}

function mascararTelefone(telefone: string): string {
  const digitos = telefone.replace(/\D/g, '');
  return digitos.length <= 4 ? '****' : `${'*'.repeat(digitos.length - 4)}${digitos.slice(-4)}`;
}
