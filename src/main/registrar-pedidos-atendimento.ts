import { BrowserWindow, ipcMain } from 'electron';
import { PEDIDO_PREVIA } from '@contracts/previa-pedido';
import {
  PEDIDOS_LISTAR,
  PEDIDO_REVISAR,
  PEDIDO_IMPRIMIR,
  validarEntradaRevisaoPedido,
  validarEntradaImpressaoPedido,
  type EntradaImpressaoPedido,
  type ControlePedidosAtendimento,
  type PedidoAtendimentoOperacional,
} from '@contracts/pedidos-atendimento';
import {
  PEDIDO_EDITAR,
  PEDIDO_HISTORICO,
  validarEntradaEdicaoPedido,
  validarReferenciaPedido,
  validarConsultaPedidos,
} from '@contracts/gestao-pedidos-atendimento';
import { type ConsultaIdentidadeContatos } from '@contracts/identidade-contato-atendimento';
import type { ConfiguracaoPerfilLoja } from '@contracts/perfil-loja';
import type { ResultadoOperacao } from '@contracts/operacoes-integracoes';
import { pedidoTemConteudo } from '@domains/atendimento/pedido-assistido';
import { criarDocumentoPedido } from '@infrastructure/impressao/documento-pedido';
import { repositorioLogoLoja } from './registrar-perfil-loja';
import { imprimirDocumento } from './registrar-impressao-cardapio';
import { FalhaImpressoraSalva, conferirContextoImpressao } from './impressoras-disponiveis';
import { pedidoPermiteImpressaoAutomatica } from '@domains/atendimento/impressao-automatica-pedido';
import pino from 'pino';
import type { ControleProducaoPedido, RegistroImpressaoPedido } from '@contracts/producao-pedido';
const log = pino({ name: 'pedidos-atendimento' });
const pedidosEmImpressao = new Set<string>();

type Contexto = Readonly<{
  lojaAtiva: () => Promise<string>;
  validarAtivo: () => void;
  diretorioUsuario: string;
  identificarContatos?: ConsultaIdentidadeContatos;
  sessaoWhatsapp?: (loja: string) => string | undefined;
  enviarAvisoProducao?: (loja: string, correlacao: string) => Promise<void>;
}>;
type PersistenciaPedidos = ControlePedidosAtendimento &
  ConfiguracaoPerfilLoja &
  Readonly<{ producao?: ControleProducaoPedido }>;
type OpcoesImpressaoConferida = Readonly<{
  persistencia: PersistenciaPedidos;
  contexto: Contexto;
  loja: string;
  entrada: EntradaImpressaoPedido;
  pai: BrowserWindow;
  automatica?: boolean;
}>;
export function registrarPedidosAtendimento(
  persistencia: PersistenciaPedidos,
  contexto: Contexto,
): void {
  const conferirLivre = (loja: string, id: string) => {
    if (pedidosEmImpressao.has(JSON.stringify([loja, id])))
      throw new Error('Impressão em andamento.');
  };
  ipcMain.handle(PEDIDOS_LISTAR, (_evento, valor: unknown) =>
    executar(contexto, async (loja) =>
      enriquecerPedidos(
        await persistencia.listarPedidos(loja, validarConsultaPedidos(valor)),
        loja,
        contexto,
      ),
    ),
  );
  ipcMain.handle(PEDIDO_REVISAR, (_evento, valor: unknown) =>
    executar(contexto, async (loja) => {
      const entrada = validarEntradaRevisaoPedido(valor);
      conferirLivre(loja, entrada.id);
      return enriquecerPedido(await persistencia.revisarPedido(loja, entrada), loja, contexto);
    }),
  );
  ipcMain.handle(PEDIDO_EDITAR, (_evento, valor: unknown) =>
    executar(contexto, async (loja) => {
      const entrada = validarEntradaEdicaoPedido(valor);
      conferirLivre(loja, entrada.id);
      return enriquecerPedido(await persistencia.editarPedido(loja, entrada), loja, contexto);
    }),
  );
  ipcMain.handle(PEDIDO_HISTORICO, (_evento, valor: unknown) =>
    executar(contexto, (loja) =>
      persistencia.historicoPedido(loja, validarReferenciaPedido(valor).id),
    ),
  );
  ipcMain.handle(PEDIDO_PREVIA, (_evento, valor: unknown) =>
    executar(contexto, (loja) =>
      prepararDocumentoPedido({
        persistencia,
        contexto,
        loja,
        entrada: validarReferenciaPedido(valor),
      }).then(({ html, formato }) => ({ html, formato })),
    ),
  );
  ipcMain.handle(PEDIDO_IMPRIMIR, (evento, valor: unknown) =>
    executar(contexto, async (loja) => {
      const entrada = validarEntradaImpressaoPedido(valor);
      conferirLivre(loja, entrada.id);
      return imprimirPedidoAtual({ persistencia, contexto, loja, entrada, evento });
    }),
  );
}
async function imprimirPedidoAtual({
  evento,
  ...opcoes
}: Readonly<{
  persistencia: PersistenciaPedidos;
  contexto: Contexto;
  loja: string;
  entrada: EntradaImpressaoPedido;
  evento: Electron.IpcMainInvokeEvent;
}>) {
  const pai = BrowserWindow.fromWebContents(evento.sender);
  if (!pai || !(pai instanceof BrowserWindow) || evento.senderFrame !== evento.sender.mainFrame)
    throw new Error('Janela inválida.');
  return imprimirPedidoConferido({ ...opcoes, pai });
}

export async function imprimirPedidoConferido(
  opcoes: Parameters<typeof executarImpressaoPedido>[0],
) {
  const chave = JSON.stringify([opcoes.loja, opcoes.entrada.id]);
  if (pedidosEmImpressao.has(chave)) throw new Error('Impressão em andamento.');
  pedidosEmImpressao.add(chave);
  try {
    return await executarImpressaoPedido(opcoes);
  } finally {
    pedidosEmImpressao.delete(chave);
  }
}

async function executarImpressaoPedido({
  persistencia,
  contexto,
  loja,
  entrada,
  pai,
  automatica = false,
}: OpcoesImpressaoConferida) {
  const documento = await prepararDocumentoPedido({ persistencia, contexto, loja, entrada });
  if (
    automatica &&
    (!documento.perfil.impressaoAutomaticaPedidos || !documento.perfil.impressoraNome)
  )
    throw new Error('Selecione uma impressora e ative a impressão automática nesta loja.');
  let registro: RegistroImpressaoPedido | undefined;
  const sessao = contexto.sessaoWhatsapp?.(loja);
  let estado: 'enviada_impressora' | 'cancelada';
  try {
    estado = await imprimirDocumento(documento.html, documento.formato, pai, {
      impressoraNome: documento.perfil.impressoraNome,
      verificarAntesDeImprimir: async () => {
        const atual = conferirDocumento(
          await persistencia.obterPedido(loja, entrada.id),
          entrada.revisao,
          entrada.acao,
        );
        if (automatica && !pedidoPermiteImpressaoAutomatica(atual.pedido))
          throw new Error('O pedido precisa de conferência antes de imprimir.');
        await conferirContextoImpressao(persistencia, contexto, loja, documento.perfil);
        registro = await persistencia.producao?.reservarImpressaoPedido(
          loja,
          entrada,
          automatica ? { impressoraNome: documento.perfil.impressoraNome ?? '' } : undefined,
        );
        if (entrada.acao === 'recebido' && !registro)
          throw new Error('Registro da impressão indisponível.');
      },
    });
  } catch (erro) {
    if (registro) await persistencia.producao?.concluirImpressaoPedido(registro, 'indeterminada');
    throw erro;
  }
  const correlacao = registro
    ? await concluirImpressaoConferida({
        persistencia,
        contexto,
        registro,
        estado,
        sessao,
        automatica,
      })
    : undefined;
  return { estado, ...(automatica && correlacao ? { correlacao } : {}) };
}

async function concluirImpressaoConferida({
  persistencia,
  contexto,
  registro,
  estado,
  sessao,
  automatica,
}: Readonly<{
  persistencia: PersistenciaPedidos;
  contexto: Contexto;
  registro: RegistroImpressaoPedido;
  estado: 'enviada_impressora' | 'cancelada';
  sessao: string | undefined;
  automatica: boolean;
}>): Promise<string | undefined> {
  const correlacao = await persistencia.producao?.concluirImpressaoPedido(registro, estado, sessao);
  if (!correlacao || automatica) return correlacao;
  try {
    await contexto.enviarAvisoProducao?.(registro.lojaId, correlacao);
  } catch {
    log.warn(
      { codigo: 'AVISO_PRODUCAO_INDISPONIVEL' },
      'Comanda impressa; aviso WhatsApp não confirmado.',
    );
  }
  return undefined;
}
async function prepararDocumentoPedido({
  persistencia,
  contexto,
  loja,
  entrada,
}: Readonly<{
  persistencia: PersistenciaPedidos;
  contexto: Contexto;
  loja: string;
  entrada: Readonly<{ id: string; revisao: number; acao?: 'aprovado' | 'rascunho' | 'recebido' }>;
}>) {
  const atual = conferirDocumento(
    await persistencia.obterPedido(loja, entrada.id),
    entrada.revisao,
    entrada.acao,
  );
  const perfil = await persistencia.obterPerfilLoja(loja);
  const logo = perfil.logo
    ? await repositorioLogoLoja(contexto.diretorioUsuario, loja).obter(perfil.logo.arquivoId)
    : null;
  const identificado = await enriquecerPedido(atual, loja, contexto);
  const html = criarDocumentoPedido(
    perfil,
    atual.pedido,
    identificado.identidade ?? {
      nome: null,
      telefone: /^\d{8,15}$/.test(atual.contatoId) ? atual.contatoId : null,
    },
    logo,
  );
  contexto.validarAtivo();
  if (loja !== (await contexto.lojaAtiva())) throw new Error('A loja ativa mudou.');
  conferirDocumento(
    await persistencia.obterPedido(loja, entrada.id),
    entrada.revisao,
    entrada.acao,
  );
  return { html, formato: perfil.formatoImpressao, perfil };
}
async function enriquecerPedidos(
  lista: readonly PedidoAtendimentoOperacional[],
  loja: string,
  contexto: Contexto,
) {
  if (!contexto.identificarContatos || !lista.length) return lista;
  const identidades = await contexto.identificarContatos(
    loja,
    lista.map((p) => p.contatoId),
  );
  return lista.map((p, i) => ({ ...p, identidade: identidades[i] }));
}
async function enriquecerPedido(
  pedido: PedidoAtendimentoOperacional,
  loja: string,
  contexto: Contexto,
) {
  const identificado = (await enriquecerPedidos([pedido], loja, contexto))[0];
  if (!identificado) throw new Error('Pedido indisponível.');
  return identificado;
}
function conferirDocumento(
  atual: PedidoAtendimentoOperacional | undefined,
  revisao: number,
  acao?: 'aprovado' | 'rascunho' | 'recebido',
) {
  if (!atual) throw new Error('Atualize o pedido antes de preparar ou imprimir a comanda.');
  if (
    atual.pedido.revisao !== revisao ||
    atual.concluidoEmMs !== undefined ||
    !documentoPermitido(atual, acao)
  )
    throw new Error('Atualize o pedido antes de preparar ou imprimir a comanda.');
  return atual;
}
function documentoPermitido(
  atual: PedidoAtendimentoOperacional,
  acao: EntradaImpressaoPedido['acao'] | undefined,
): boolean {
  const pedido = atual.pedido;
  if (pedido.requerAtendente) return false;
  const recebido = pedido.estado === 'aguardando_revisao' && !!pedido.recebidoNaPrevia;
  if (acao === 'aprovado') return pedido.estado === 'aprovado';
  if (acao === 'recebido') return recebido;
  if (acao === 'rascunho') return pedido.estado === 'rascunho' && pedidoTemConteudo(pedido);
  return (
    pedido.estado === 'aprovado' ||
    recebido ||
    (pedido.estado === 'rascunho' && pedidoTemConteudo(pedido))
  );
}
async function executar<T>(
  contexto: Contexto,
  operacao: (loja: string) => Promise<T>,
): Promise<ResultadoOperacao<T>> {
  try {
    contexto.validarAtivo();
    const loja = await contexto.lojaAtiva();
    contexto.validarAtivo();
    return { ok: true, valor: await operacao(loja) };
  } catch (erro) {
    log.warn({ codigo: 'PEDIDO_INDISPONIVEL' }, 'Operação de pedido não confirmada.');
    return {
      ok: false,
      erro: {
        codigo: 'PEDIDO_INDISPONIVEL',
        mensagem:
          erro instanceof FalhaImpressoraSalva
            ? erro.message
            : 'Operação não confirmada. Atualize o pedido e a conversa; confira outros pedidos abertos do cliente, cardápio e envios/impressão em andamento antes de repetir.',
      },
    };
  }
}
