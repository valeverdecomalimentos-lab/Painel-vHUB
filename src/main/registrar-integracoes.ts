import { join } from 'node:path';
import { BrowserWindow, ipcMain } from 'electron';
import pino from 'pino';
import {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
  validarEntradaConfiguracaoAtendimento,
  type EstadoConfiguracaoAtendimento,
} from '@contracts/configuracao-atendimento';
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
  ComprovanteEnvioTeste,
  RestauracaoConsumer,
  ResultadoOperacao,
  StatusWhatsapp,
} from '@contracts/operacoes-integracoes';
import {
  diagnosticarFirebird,
  consultarBackupDrivePublico,
  FalhaDrivePublico,
  FalhaRestauracaoConsumer,
  RestauradorConsumerIsolado,
  SnapshotDriveLocal,
  validarDownloadBackupDrivePublico,
} from '@infrastructure/consumer';
import { AdapterWhatsappWeb, FalhaWhatsappWeb } from '@infrastructure/whatsapp';
import {
  ContextoOperacionalLocal,
  type FonteContextoOperacional,
} from '@infrastructure/configuracao';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { AtendimentoWhatsapp } from './atendimento-whatsapp';
import { converterStatusWhatsapp, criarStatusWhatsappDesconectado } from './status-whatsapp';

let whatsapp: AdapterWhatsappWeb | null = null;
let lojaWhatsapp: string | null = null;
let pararObservacao: (() => void) | null = null;
let pararMensagens: (() => void) | null = null;
let diretorioDados = '';
let operacaoWhatsapp: Promise<unknown> | null = null;
let encerramentoIntegracoes: Promise<void> | null = null;
let contextoOperacional: FonteContextoOperacional | null = null;
let snapshotsConsumer: SnapshotDriveLocal | null = null;
let recuperacaoConsumer: Promise<void> | null = null;
let cancelamentoRestauracaoConsumer: AbortController | null = null;
let restauradorConsumer: RestauradorConsumerIsolado | null = null;
let operacaoRestauracaoConsumer: Promise<unknown> | null = null;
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
  snapshotsConsumer = new SnapshotDriveLocal(join(diretorioUsuario, 'snapshots-consumer'));
  restauradorConsumer = new RestauradorConsumerIsolado();
  persistenciaAtendimento = new PersistenciaAtendimentoSqlite(
    join(diretorioUsuario, 'atendimento.sqlite'),
  );
  atendimentoWhatsapp = new AtendimentoWhatsapp(persistenciaAtendimento, {
    registrarFalha: (codigo) => {
      logAtendimento.error({ codigo }, 'Falha sanitizada no atendimento pelo WhatsApp.');
    },
  });
  recuperacaoConsumer = snapshotsConsumer.recuperar();
  void recuperacaoConsumer.catch(() => undefined);

  registrarConfiguracaoAtendimento();
  registrarWhatsapp();
  registrarConsumer();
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
      configurada: resultado.value !== undefined,
      nomeLoja: resultado.value?.menu.nomeLoja ?? null,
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
    await persistenciaAtendimento.salvarConfiguracao(await obterLojaAtiva(), {
      menu: { nomeLoja: entrada.nomeLoja },
    });
    return sucesso({ configurada: true, nomeLoja: entrada.nomeLoja });
  } catch (erro) {
    return falha(
      erro,
      'FALHA_CONFIGURACAO_ATENDIMENTO',
      'Não foi possível salvar a configuração do atendimento.',
    );
  }
}

function registrarConsumer(): void {
  ipcMain.handle(CONSUMER_DIAGNOSTICAR_CHANNEL, () => diagnosticarFirebird());
  ipcMain.handle(CONSUMER_CONSULTAR_DRIVE_CHANNEL, async (_evento, valor: unknown) => {
    try {
      return sucesso(await consultarBackupDrivePublico(validarLinkDrive(valor)));
    } catch (erro) {
      return falha(erro, 'FALHA_DRIVE', 'Não foi possível consultar o Google Drive.');
    }
  });
  ipcMain.handle(CONSUMER_VALIDAR_DOWNLOAD_CHANNEL, async (_evento, valor: unknown) => {
    try {
      return sucesso(
        await validarDownloadBackupDrivePublico(
          validarLinkDrive(valor),
          join(diretorioDados, 'staging-consumer'),
        ),
      );
    } catch (erro) {
      return falha(erro, 'FALHA_DOWNLOAD_DRIVE', 'Não foi possível validar o download do backup.');
    }
  });
  ipcMain.handle(CONSUMER_SINCRONIZAR_DRIVE_CHANNEL, async (_evento, valor: unknown) => {
    try {
      if (snapshotsConsumer === null) throw new Error('Staging Consumer indisponível.');
      validarAplicativoAtivo();
      try {
        await recuperacaoConsumer;
      } catch {
        await snapshotsConsumer.recuperar();
      }
      validarAplicativoAtivo();
      return sucesso(
        await snapshotsConsumer.sincronizar(await obterLojaAtiva(), validarLinkDrive(valor)),
      );
    } catch (erro) {
      return falha(
        erro,
        'FALHA_SNAPSHOT_DRIVE',
        'Não foi possível preparar o snapshot do Consumer.',
      );
    }
  });
  ipcMain.handle(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL, async () => {
    if (operacaoRestauracaoConsumer !== null) {
      return falha(
        new Error('A restauração isolada do Consumer já está em andamento.'),
        'FALHA_RESTAURACAO_CONSUMER',
        'Não foi possível validar a restauração isolada do Consumer.',
      );
    }
    const operacao = validarRestauracaoConsumer();
    operacaoRestauracaoConsumer = operacao;
    try {
      return await operacao;
    } finally {
      operacaoRestauracaoConsumer = null;
    }
  });
}

async function validarRestauracaoConsumer(): Promise<ResultadoOperacao<RestauracaoConsumer>> {
  try {
    if (snapshotsConsumer === null || restauradorConsumer === null) {
      throw new Error('Fonte Consumer indisponível.');
    }
    validarAplicativoAtivo();
    const cancelamento = new AbortController();
    cancelamentoRestauracaoConsumer = cancelamento;
    const lojaId = await obterLojaAtiva();
    const backup = await snapshotsConsumer.obterMaisRecente(lojaId);
    return sucesso(await restauradorConsumer.validar(backup, cancelamento.signal));
  } catch (erro) {
    return falha(
      erro,
      'FALHA_RESTAURACAO_CONSUMER',
      'Não foi possível validar a restauração isolada do Consumer.',
    );
  } finally {
    cancelamentoRestauracaoConsumer = null;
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
    cancelamentoRestauracaoConsumer?.abort();
    await Promise.all([
      operacaoWhatsapp,
      operacaoRestauracaoConsumer,
      snapshotsConsumer?.encerrar(),
    ]);
    await drenarAtendimentoAntesDeEncerrarCanal();
    persistenciaAtendimento?.fechar();
    persistenciaAtendimento = null;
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
    erro instanceof FalhaRestauracaoConsumer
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
