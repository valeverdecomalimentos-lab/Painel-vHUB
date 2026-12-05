import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { criarPedidoAssistido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import { criarImpressorAutomaticoPedidos } from './impressao-automatica-pedidos';
import { imprimirPedidoConferido } from './registrar-pedidos-atendimento';
import type { imprimirDocumento } from './registrar-impressao-cardapio';

const simulacao = vi.hoisted(() => {
  const janelas: BrowserWindowFalsa[] = [];
  class BrowserWindowFalsa {
    static getAllWindows() {
      return janelas;
    }

    isDestroyed() {
      return false;
    }
  }
  const janela = new BrowserWindowFalsa();
  janelas.push(janela);
  return {
    imprimir: vi.fn<typeof imprimirDocumento>(),
    janela,
    BrowserWindowFalsa,
  };
});
vi.mock('electron', () => ({
  BrowserWindow: simulacao.BrowserWindowFalsa,
  ipcMain: { handle: vi.fn() },
  dialog: {},
}));
vi.mock('./registrar-impressao-cardapio', () => ({ imprimirDocumento: simulacao.imprimir }));

let pasta = '';
let banco: PersistenciaAtendimentoSqlite;
let lojaAtiva = 'loja';
const aviso = vi.fn(() => Promise.resolve());
const prato = {
  id: 'bisteca',
  nome: 'Bisteca',
  publicado: true,
  acompanhamentos: ['Arroz'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata', 'Aipim'],
  opcoesSalada: ['Verde'],
};
const contexto = {
  lojaAtiva: () => Promise.resolve(lojaAtiva),
  validarAtivo: () => undefined,
  get diretorioUsuario() {
    return pasta;
  },
  sessaoWhatsapp: () => 'sessao',
  enviarAvisoProducao: aviso,
};

function pedidoCompleto(): PedidoAssistido {
  return {
    ...criarPedidoAssistido('pedido', dataOperacionalAtendimento(Date.now()), Date.now()),
    revisao: 1,
    somenteQuentinhas: true,
    pagamentoNaRetirada: true,
    setor: 'restaurante',
    estado: 'aguardando_revisao',
    etapa: 'confirmacao',
    recebidoNaPrevia: true,
    modalidade: 'retirada',
    itens: [
      {
        prato,
        quantidade: 1,
        formato: 'QT',
        guarnicao: 'Batata',
        salada: 'Verde',
        observacoes: '',
      },
    ],
  };
}

async function salvarPedido(pedido: PedidoAssistido) {
  const salvo = await banco.executar((t) => {
    if (!t.salvarPedido) throw new Error('Persistência ausente.');
    return t.salvarPedido('loja', '5511999999999', pedido);
  });
  expect(salvo.ok).toBe(true);
}

async function verificarAntesDoEnvio(
  opcoes: Parameters<typeof imprimirDocumento>[3],
): Promise<void> {
  if (!opcoes?.verificarAntesDeImprimir) throw new Error('Verificação antes do spooler ausente.');
  await opcoes.verificarAntesDeImprimir();
}

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'vhub-impressao-automatica-'));
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'atendimento.sqlite'));
  lojaAtiva = 'loja';
  await banco.salvarPerfilLoja('loja', {
    ...criarPerfilLoja(),
    impressoraNome: 'COZINHA',
    impressaoAutomaticaPedidos: true,
  });
  simulacao.imprimir.mockImplementation(async (_html, _formato, _pai, opcoes) => {
    await verificarAntesDoEnvio(opcoes);
    return 'enviada_impressora';
  });
});
afterEach(async () => {
  banco.fechar();
  await rm(pasta, { recursive: true, force: true });
});

it('imprime uma vez na transição para recebido e audita a automação sem simular IPC', async () => {
  const preparar = criarImpressorAutomaticoPedidos(banco, contexto);
  const imprimir = await preparar('loja', '5511999999999');
  await salvarPedido(pedidoCompleto());
  const correlacao = await imprimir?.();
  expect(correlacao).toMatch(/^producao:/);
  expect(simulacao.imprimir).toHaveBeenCalledOnce();
  expect(simulacao.imprimir.mock.calls[0]?.[3]).toMatchObject({ impressoraNome: 'COZINHA' });
  expect(aviso).not.toHaveBeenCalled();
  expect((await banco.obterPedido('loja', 'pedido'))?.pedido.producaoEmMs).toBeDefined();
  expect(await banco.historicoPedido('loja', 'pedido')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ acao: 'imprimir', origem: 'automacao_local' }),
    ]),
  );
  await (
    await preparar('loja', '5511999999999')
  )?.();
  expect(simulacao.imprimir).toHaveBeenCalledOnce();
});

it('ativar a política não imprime pedido já recebido nem após reabrir', async () => {
  await salvarPedido(pedidoCompleto());
  banco.fechar();
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'atendimento.sqlite'));
  await (
    await criarImpressorAutomaticoPedidos(banco, contexto)('loja', '5511999999999')
  )?.();
  expect(simulacao.imprimir).not.toHaveBeenCalled();
});

it.each(['observacao', 'solicitacao', 'atendente', 'incompleto', 'hortifruti'])(
  'preserva conferência manual para %s',
  async (caso) => {
    const imprimir = await criarImpressorAutomaticoPedidos(banco, contexto)(
      'loja',
      '5511999999999',
    );
    let pedido = pedidoCompleto();
    if (caso === 'observacao') pedido = { ...pedido, observacoes: 'Conferir sem feijão.' };
    if (caso === 'solicitacao')
      pedido = {
        ...pedido,
        solicitacoesCliente: [{ texto: 'Mais uma.', emMs: Date.now(), aposImpressao: false }],
      };
    if (caso === 'atendente') pedido = { ...pedido, requerAtendente: true };
    const {
      recebidoNaPrevia: _recebido,
      somenteQuentinhas: _quentinhas,
      pagamentoNaRetirada: _pagamento,
      ...semRecebimento
    } = pedido;
    if (caso === 'incompleto')
      pedido = { ...semRecebimento, estado: 'rascunho', etapa: 'modalidade', modalidade: null };
    if (caso === 'hortifruti')
      pedido = {
        ...semRecebimento,
        setor: 'hortifruti',
        itens: [],
        listaHortifruti: '2 maçãs',
        formaPagamento: 'pix',
      };
    await salvarPedido(pedido);
    await imprimir?.();
    expect(simulacao.imprimir).not.toHaveBeenCalled();
  },
);

it.each(['politica', 'impressora', 'loja', 'revisao'])(
  'reconfere %s depois de preparar o documento e antes de reservar',
  async (caso) => {
    const imprimir = await criarImpressorAutomaticoPedidos(banco, contexto)(
      'loja',
      '5511999999999',
    );
    await salvarPedido(pedidoCompleto());
    simulacao.imprimir.mockImplementation(async (_html, _formato, _pai, opcoes) => {
      if (caso === 'politica' || caso === 'impressora') {
        const perfil = await banco.obterPerfilLoja('loja');
        await banco.salvarPerfilLoja('loja', {
          ...perfil,
          impressaoAutomaticaPedidos: caso !== 'politica',
          impressoraNome: caso === 'impressora' ? 'OUTRA' : 'COZINHA',
        });
      }
      if (caso === 'loja') lojaAtiva = 'outra';
      if (caso === 'revisao') await salvarPedido({ ...pedidoCompleto(), revisao: 2 });
      await verificarAntesDoEnvio(opcoes);
      throw new Error('Nunca deve enviar ao spooler.');
    });
    await imprimir?.();
    expect((await banco.obterPedido('loja', 'pedido'))?.pedido.producaoEmMs).toBeUndefined();
    expect(aviso).not.toHaveBeenCalled();
  },
);

it('não repete resultado indeterminado, inclusive após reinício; manual continua disponível', async () => {
  const imprimir = await criarImpressorAutomaticoPedidos(banco, contexto)('loja', '5511999999999');
  await salvarPedido(pedidoCompleto());
  simulacao.imprimir.mockImplementationOnce(async (_h, _f, _p, opcoes) => {
    await verificarAntesDoEnvio(opcoes);
    throw new Error('Falha sintética depois da reserva.');
  });
  await imprimir?.();
  banco.fechar();
  banco = new PersistenciaAtendimentoSqlite(join(pasta, 'atendimento.sqlite'));
  const entrada = { id: 'pedido', revisao: 1, acao: 'recebido' } as const;
  await expect(
    banco.producao.reservarImpressaoPedido('loja', entrada, { impressoraNome: 'COZINHA' }),
  ).rejects.toThrow('tentativa');
  const registro = await banco.producao.reservarImpressaoPedido('loja', entrada);
  await banco.producao.concluirImpressaoPedido(registro, 'cancelada');
  expect(aviso).not.toHaveBeenCalled();
});

it('compartilha trava entre impressão automática e manual', async () => {
  await salvarPedido(pedidoCompleto());
  let liberar: () => void = () => undefined;
  const bloqueio = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  let iniciou: () => void = () => undefined;
  const iniciada = new Promise<void>((resolve) => {
    iniciou = resolve;
  });
  simulacao.imprimir.mockImplementationOnce(async (_h, _f, _p, opcoes) => {
    await verificarAntesDoEnvio(opcoes);
    iniciou();
    await bloqueio;
    return 'cancelada';
  });
  const entrada = { id: 'pedido', revisao: 1, acao: 'recebido' } as const;
  const pai = new BrowserWindow({ show: false });
  const primeira = imprimirPedidoConferido({
    persistencia: banco,
    contexto,
    loja: 'loja',
    entrada,
    pai,
    automatica: true,
  });
  await iniciada;
  try {
    await expect(
      imprimirPedidoConferido({ persistencia: banco, contexto, loja: 'loja', entrada, pai }),
    ).rejects.toThrow('andamento');
  } finally {
    liberar();
    await primeira;
  }
});
