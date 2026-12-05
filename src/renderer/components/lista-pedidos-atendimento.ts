import { useCallback, useEffect, useRef, useState } from 'react';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import type { ConsultaPedidosAtendimento } from '@contracts/gestao-pedidos-atendimento';

export const APRESENTACAO_GRUPOS_PEDIDOS = {
  cozinha: {
    nome: 'Cozinha',
    descricao: 'Pedidos completos ou já aprovados pela equipe, prontos para a cozinha.',
    vazio: 'Nenhum pedido pronto para cozinha.',
  },
  conferencia: {
    nome: 'Conferência',
    descricao:
      'Pedidos com dúvidas, observações ou lista livre. Confira e aprove antes de enviar à cozinha.',
    vazio: 'Nenhum pedido aguardando conferência nesta loja.',
  },
  rascunhos: {
    nome: 'Rascunhos',
    descricao:
      'Pedidos ainda em montagem. A impressão manual mantém as pendências e não avisa produção.',
    vazio: 'Nenhum rascunho com itens nesta loja.',
  },
  concluidos: {
    nome: 'Histórico',
    descricao: 'Pedidos concluídos e cancelados, preservados para consulta.',
    vazio: 'Nenhum pedido concluído ou cancelado nesta loja.',
  },
} as const;

export function useListaPedidosAtendimento() {
  const [grupo, definirGrupo] = useState<'cozinha' | 'conferencia' | 'rascunhos' | 'concluidos'>(
    'cozinha',
  );
  const [itens, definirItens] = useState<readonly PedidoAtendimentoOperacional[]>([]);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  const [ocupado, definirOcupado] = useState(false);
  const [temMais, definirTemMais] = useState(false);
  const [paginada, definirPaginada] = useState(false);
  const versao = useRef(0);
  const carregar = useCallback(
    async (antesDe?: ConsultaPedidosAtendimento['antesDe']) => {
      const atual = ++versao.current;
      definirOcupado(true);
      try {
        const r = await window.painel.pedidos.listar({ grupo, ...(antesDe ? { antesDe } : {}) });
        if (atual !== versao.current) return;
        if (r.ok) {
          definirItens((anteriores) =>
            antesDe
              ? [
                  ...anteriores,
                  ...r.valor.filter((i) => !anteriores.some((a) => a.pedido.id === i.pedido.id)),
                ]
              : r.valor,
          );
          definirTemMais(r.valor.length === 100);
          definirPaginada(!!antesDe);
          definirMensagem(null);
        } else definirMensagem(r.erro.mensagem);
      } catch {
        if (atual === versao.current) definirMensagem('Não foi possível atualizar os pedidos.');
      } finally {
        if (atual === versao.current) definirOcupado(false);
      }
    },
    [grupo],
  );
  const atualizar = useCallback(() => carregar(), [carregar]);
  useCargaPedidos({ atualizar, definirItens, versao, paginada, ocupado });
  const carregarMais = async () => {
    const ultimo = itens.at(-1)?.pedido;
    if (ultimo && !ocupado)
      await carregar({ id: ultimo.id, atualizadoEmMs: ultimo.atualizadoEmMs });
  };
  return {
    grupo,
    definirGrupo,
    itens,
    mensagem,
    ocupado,
    temMais,
    paginada,
    atualizar,
    carregarMais,
  };
}
function useCargaPedidos({
  atualizar,
  definirItens,
  versao,
  paginada,
  ocupado,
}: Readonly<{
  atualizar: () => Promise<void>;
  definirItens: (itens: readonly PedidoAtendimentoOperacional[]) => void;
  versao: React.RefObject<number>;
  paginada: boolean;
  ocupado: boolean;
}>) {
  useEffect(() => {
    definirItens([]);
    void atualizar();
    return () => {
      versao.current += 1;
    };
  }, [atualizar, definirItens, versao]);
  useEffect(() => {
    if (paginada) return;
    const timer = setInterval(() => {
      if (!ocupado) void atualizar();
    }, 8000);
    return () => {
      clearInterval(timer);
    };
  }, [atualizar, paginada, ocupado]);
}
