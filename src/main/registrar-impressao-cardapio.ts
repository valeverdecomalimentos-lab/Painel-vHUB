import { BrowserWindow, ipcMain } from 'electron';
import pino from 'pino';
import {
  CARDAPIO_IMPRIMIR,
  type ConfiguracaoPerfilLoja,
  type ResultadoImpressaoCardapio,
  type PerfilLoja,
} from '@contracts/perfil-loja';
import type { PersistenciaAtendimento } from '@contracts/persistencia-atendimento';
import type { ConfiguracaoAtendimentoLoja } from '@contracts/index';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { cardapioEstaVigente } from '@domains/atendimento/publicacao-cardapio';
import { criarDocumentoCardapio } from '@infrastructure/impressao/documento-cardapio';
import { repositorioLogoLoja } from './registrar-perfil-loja';
import {
  conferirImpressoraSalva,
  FalhaImpressoraSalva,
  conferirContextoImpressao,
} from './impressoras-disponiveis';

type Contexto = Readonly<{
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  diretorioUsuario: string;
}>;
const log = pino({ name: 'impressao-cardapio' });
type OpcoesImpressao = Readonly<{
  impressoraNome?: string | null;
  verificarAntesDeImprimir?: () => Promise<void>;
}>;
export function registrarImpressaoCardapio(
  persistencia: ConfiguracaoPerfilLoja & PersistenciaAtendimento,
  contexto: Contexto,
): void {
  let ocupada = false;
  ipcMain.handle(
    CARDAPIO_IMPRIMIR,
    async (evento): Promise<ResultadoOperacao<ResultadoImpressaoCardapio>> => {
      if (ocupada) return falha();
      ocupada = true;
      try {
        contexto.validarAtivo();
        const loja = await contexto.lojaAtiva();
        contexto.validarAtivo();
        const perfil = await persistencia.obterPerfilLoja(loja);
        const consulta = await persistencia.executar((t) => t.obterConfiguracao(loja));
        if (!consulta.ok || !consulta.value?.publicacaoCardapio)
          throw new Error('Publicação ausente.');
        const configuracao = consulta.value;
        const publicacao = consulta.value.publicacaoCardapio;
        if (!cardapioEstaVigente(publicacao, Date.now())) throw new Error('Publicação vencida.');
        const logo = perfil.logo
          ? await repositorioLogoLoja(contexto.diretorioUsuario, loja).obter(perfil.logo.arquivoId)
          : null;
        const documento = criarDocumentoCardapio(
          perfil,
          publicacao,
          consulta.value.cardapioTexto ?? '',
          logo,
        );
        contexto.validarAtivo();
        if (!cardapioEstaVigente(publicacao, Date.now())) throw new Error('Publicação vencida.');
        const pai = BrowserWindow.fromWebContents(evento.sender);
        if (!pai || evento.senderFrame !== evento.sender.mainFrame)
          throw new Error('Janela indisponível.');
        const estado = await imprimirDocumento(documento, perfil.formatoImpressao, pai, {
          impressoraNome: perfil.impressoraNome,
          verificarAntesDeImprimir: () =>
            conferirCardapioAtual(persistencia, contexto, { loja, perfil, configuracao }),
        });
        log.info({ operacao: 'cardapio', estado }, 'Solicitação de impressão concluída.');
        return { ok: true, valor: { estado } };
      } catch (erro) {
        return falha(erro);
      } finally {
        ocupada = false;
      }
    },
  );
}
async function conferirCardapioAtual(
  persistencia: ConfiguracaoPerfilLoja & PersistenciaAtendimento,
  contexto: Contexto,
  entrada: Readonly<{
    loja: string;
    perfil: PerfilLoja;
    configuracao: ConfiguracaoAtendimentoLoja;
  }>,
): Promise<void> {
  const { loja, perfil, configuracao } = entrada;
  const atual = await persistencia.executar((t) => t.obterConfiguracao(loja));
  if (!atual.ok || JSON.stringify(atual.value) !== JSON.stringify(configuracao))
    throw new Error('O cardápio foi atualizado.');
  await conferirContextoImpressao(persistencia, contexto, loja, perfil);
  if (!cardapioEstaVigente(configuracao.publicacaoCardapio, Date.now()))
    throw new Error('Publicação vencida.');
}
function falha(erro?: unknown): ResultadoOperacao<ResultadoImpressaoCardapio> {
  log.warn({ codigo: 'IMPRESSAO_CARDAPIO_INDISPONIVEL' }, 'Impressão não confirmada.');
  return {
    ok: false,
    erro: {
      codigo: 'IMPRESSAO_CARDAPIO_INDISPONIVEL',
      mensagem:
        erro instanceof FalhaImpressoraSalva
          ? erro.message
          : 'Não foi possível confirmar a impressão. Salve o cardápio de hoje e confira a fila da impressora antes de repetir.',
    },
  };
}
let imprimindo = false;
export async function imprimirDocumento(
  html: string,
  formato: '80mm' | 'a4',
  pai: BrowserWindow,
  opcoes: OpcoesImpressao = {},
): Promise<ResultadoImpressaoCardapio['estado']> {
  if (imprimindo) throw new Error('Há uma impressão em andamento.');
  imprimindo = true;
  try {
    return await imprimirJanela(html, formato, pai, opcoes);
  } finally {
    imprimindo = false;
  }
}
async function imprimirJanela(
  html: string,
  formato: '80mm' | 'a4',
  pai: BrowserWindow,
  opcoes: OpcoesImpressao,
): Promise<ResultadoImpressaoCardapio['estado']> {
  const { impressoraNome = null, verificarAntesDeImprimir } = opcoes;
  const janela = new BrowserWindow({
    show: false,
    parent: pai,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
    },
  });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (evento) => {
    evento.preventDefault();
  });
  try {
    await carregarDocumento(janela, html);
    if (impressoraNome !== null) await conferirImpressoraSalva(janela.webContents, impressoraNome);
    await verificarAntesDeImprimir?.();
    if (pai.isDestroyed() || janela.isDestroyed())
      throw new Error('Janela de impressão encerrada.');
    return await new Promise((resolve, reject) => {
      const temporizador = setTimeout(() => {
        reject(new Error('Resultado de impressão indeterminado.'));
      }, 90000);
      const aoFechar = (): void => {
        clearTimeout(temporizador);
        reject(new Error('Janela de impressão encerrada.'));
      };
      janela.once('closed', aoFechar);
      janela.webContents.print(
        {
          silent: impressoraNome !== null,
          ...(impressoraNome !== null ? { deviceName: impressoraNome } : {}),
          printBackground: true,
          copies: 1,
          pageSize: formato === 'a4' ? 'A4' : { width: 80000, height: 297000 },
        },
        (sucesso, motivo) => {
          clearTimeout(temporizador);
          janela.removeListener('closed', aoFechar);
          if (sucesso) resolve('enviada_impressora');
          else if (motivo === 'Print job canceled') resolve('cancelada');
          else reject(new Error('Impressão não confirmada.'));
        },
      );
    });
  } finally {
    if (!janela.isDestroyed()) janela.destroy();
  }
}
async function carregarDocumento(janela: BrowserWindow, html: string): Promise<void> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      janela.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`),
      new Promise<never>((_resolve, reject) => {
        temporizador = setTimeout(() => {
          reject(new Error('Documento não carregado.'));
        }, 5000);
      }),
    ]);
  } finally {
    clearTimeout(temporizador);
  }
}
