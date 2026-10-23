import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  MensagemSaidaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import { avancarPedidoAssistido } from '@domains/atendimento/avancar-pedido';
import { criarPedidoAssistido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import type { PratoCardapio } from '@domains/atendimento/pratos-cardapio';
import { describe, expect, it } from 'vitest';
import { continuarPedidoAtendimento } from './conduzir-pedido-atendimento';

const prato: PratoCardapio = {
  id: 'frango',
  nome: 'Frango grelhado',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata'],
  opcoesSalada: ['Verde'],
};
const agora = Date.parse('2026-10-10T12:00:00Z');

describe('continuação após confirmação', () => {
  it.each(['CONFIRMAR', '1', 'confirmar escolhas', 'CONFIRMAR!'])(
    'anexa o texto diário quando a confirmação é %s',
    async (confirmacao) => {
      const pedido = pedidoEmConfirmacao();
      const mensagens: MensagemSaidaAtendimento[] = [];
      const transacao: TransacaoAtendimento = {
        reservarEvento: () => Promise.resolve('reservado'),
        entradaAnteriorRetomada: () => Promise.resolve(false),
        atendimentoAutomaticoEstaBloqueado: () => Promise.resolve(false),
        registrarOptOut: () => Promise.resolve(),
        obterConversa: () => Promise.resolve(undefined),
        obterConfiguracao: () => Promise.resolve(undefined),
        salvarConversa: () => Promise.resolve(),
        enfileirarMensagem: (saida) => {
          mensagens.push(saida);
          return Promise.resolve();
        },
        enfileirarProcessamento: () => Promise.resolve(),
        concluirEvento: () => Promise.resolve(),
        obterPedidoAtivo: () => Promise.resolve(pedido),
        salvarPedido: () => Promise.resolve(),
      };

      await continuarPedidoAtendimento(transacao, eventoConfirmacao(confirmacao), {
        agora,
        config: configuracao(),
      });

      expect(mensagens).toHaveLength(1);
      expect(mensagens[0]?.conteudo).toEqual({
        tipo: 'texto',
        texto: expect.stringContaining('Também temos suco natural e refrigerante.'),
      });
    },
  );
});

function pedidoEmConfirmacao(): PedidoAssistido {
  let pedido = criarPedidoAssistido('pedido-1', '2026-10-10', agora);
  for (const texto of [
    '1',
    '1',
    'QT',
    '1',
    '1',
    'sem observações',
    'finalizar',
    'retirada',
    'PIX',
    'sem observações',
  ])
    pedido = avancarPedidoAssistido(pedido, [prato], texto, agora).pedido;
  return pedido;
}
function configuracao(): ConfiguracaoAtendimentoLoja {
  return {
    menu: { nomeLoja: 'Loja' },
    publicacaoCardapio: {
      data: '2026-10-10',
      opcoesPedidos: '',
      pratos: [prato],
      mensagemAposConfirmacao: 'Também temos suco natural e refrigerante.',
    },
  };
}
function eventoConfirmacao(texto: string): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja',
    contatoId: 'contato',
    correlacao: 'confirmacao-1',
    direcao: 'recebida',
    recebidaEmMs: agora,
    conteudo: { tipo: 'texto', texto },
  };
}
