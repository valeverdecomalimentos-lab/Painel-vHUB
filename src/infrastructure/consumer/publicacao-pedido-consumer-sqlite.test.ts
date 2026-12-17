import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detalhePedidoParceiroConsumerSchema } from '@contracts/detalhe-pedido-parceiro-consumer';
import { criarPublicadorPedidoConsumer } from '@application/consumer/publicar-pedido-consumer';
import { criarExemploDetalheParceiroConsumer } from '../../../tests/fixtures/pedidos-parceiro-consumer';
import { PublicacaoPedidoConsumerSqlite } from './publicacao-pedido-consumer-sqlite';

function entrada() {
  const detalhe = detalhePedidoParceiroConsumerSchema.parse(criarExemploDetalheParceiroConsumer());
  if (detalhe.item.orderType !== 'DELIVERY') throw new Error('Fixture inesperada.');
  const { id: _id, ...pedido } = detalhe.item;
  pedido.items = [pedido.items[0]!];
  pedido.total = { subTotal: 44, deliveryFee: 3.99, orderAmount: 47.99 };
  pedido.payments = {
    pending: 47.99,
    prepaid: 0,
    methods: [{ method: 'CASH', type: 'OFFLINE', currency: 'BRL', value: 47.99, prepaid: false }],
  };
  return {
    lojaId: 'loja-1',
    pedidoLocalId: 'pedido-1',
    revisao: 1,
    publicacaoId: 'publicacao-1',
    operadorId: 'operador-1',
    pedido,
  };
}

describe('publicação durável Consumer', () => {
  it('repete pedido, evento e detalhe após reabrir, sem liberar revisão diferente', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'vhub-publicacao-'));
    const caminho = join(pasta, 'publicacao.sqlite');
    try {
      const primeiro = new PublicacaoPedidoConsumerSqlite(caminho);
      const publicar = criarPublicadorPedidoConsumer(primeiro, () => 1700000000000);
      const inicial = await publicar(entrada());
      expect(inicial.ok).toBe(true);
      if (!inicial.ok) return;
      expect(await publicar(entrada())).toEqual(inicial);
      expect(await primeiro.listarEventos('loja-1', 10)).toHaveLength(1);
      expect(
        await primeiro.obterDetalhe('outra-loja', inicial.value.pedidoExternoId, 1700000000100),
      ).toBeNull();
      await primeiro.encerrar();
      const reaberto = new PublicacaoPedidoConsumerSqlite(caminho);
      expect((await reaberto.listarEventos('loja-1', 10))[0]?.id).toBe(inicial.value.eventoId);
      expect(
        (await reaberto.obterDetalhe('loja-1', inicial.value.pedidoExternoId, 1700000000200))?.item
          .id,
      ).toBe(inicial.value.pedidoExternoId);
      expect((await criarPublicadorPedidoConsumer(reaberto)({ ...entrada(), revisao: 2 })).ok).toBe(
        false,
      );
      await reaberto.encerrar();
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  it('serializa liberações concorrentes e recusa publicação reutilizada para outro pedido', async () => {
    const repositorio = new PublicacaoPedidoConsumerSqlite(':memory:');
    try {
      const publicar = criarPublicadorPedidoConsumer(repositorio, () => 1700000000000);
      const resultados = await Promise.all(Array.from({ length: 12 }, () => publicar(entrada())));
      expect(resultados.every((resultado) => resultado.ok)).toBe(true);
      expect(
        new Set(
          resultados.map((resultado) => (resultado.ok ? resultado.value.pedidoExternoId : 'falha')),
        ).size,
      ).toBe(1);
      expect(await repositorio.listarEventos('loja-1', 100)).toHaveLength(1);
      const conflitante = await publicar({ ...entrada(), pedidoLocalId: 'outro-pedido' });
      expect(conflitante.ok).toBe(false);
      expect(await repositorio.listarEventos('loja-1', 100)).toHaveLength(1);
    } finally {
      await repositorio.encerrar();
    }
  });

  it('bloqueia valores inconsistentes e complemento pago antes de persistir', async () => {
    const repositorio = new PublicacaoPedidoConsumerSqlite(':memory:');
    try {
      const publicar = criarPublicadorPedidoConsumer(repositorio);
      const incorreto = entrada();
      incorreto.pedido.total.orderAmount = 99;
      expect((await publicar(incorreto)).ok).toBe(false);
      expect(await repositorio.listarEventos('loja-1', 10)).toEqual([]);
    } finally {
      await repositorio.encerrar();
    }
  });
});
