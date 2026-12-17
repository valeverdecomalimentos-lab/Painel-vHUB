import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { criarReconciliadorPedidoConsumer } from '@application/consumer/reconciliar-pedido-consumer';
import {
  criarExemploDetalheParceiroConsumer,
  criarExemploRetornoParceiroConsumer,
} from '../../../tests/fixtures/pedidos-parceiro-consumer';
import { ReconciliacaoPedidoConsumerSqlite } from './reconciliacao-pedido-consumer-sqlite';

describe('reconciliação Consumer durável', () => {
  it('repete ACK de status e ODR após reabrir sem duplicar nem regressar', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'vhub-odr-'));
    const caminho = join(pasta, 'consumer.sqlite');
    const detalhe = criarExemploDetalheParceiroConsumer();
    const retorno = { ...criarExemploRetornoParceiroConsumer(), Id: detalhe.item.id };
    const banco = new DatabaseSync(caminho);
    banco.exec(`CREATE TABLE publicacoes_consumer (
      loja_id TEXT, pedido_externo_id TEXT, detalhe_json TEXT,
      PRIMARY KEY(loja_id,pedido_externo_id))`);
    banco
      .prepare('INSERT INTO publicacoes_consumer VALUES(?,?,?)')
      .run('loja-a', detalhe.item.id, JSON.stringify(detalhe));
    banco.close();
    try {
      const primeiro = new ReconciliacaoPedidoConsumerSqlite(caminho);
      const caso = criarReconciliadorPedidoConsumer(primeiro, () => 1000);
      const confirmado = { orderId: detalhe.item.id, status: 'CONFIRMED' };
      expect((await caso.status('loja-a', confirmado)).repetido).toBe(false);
      expect((await caso.status('loja-a', confirmado)).repetido).toBe(true);
      const eventoOdr = await primeiro.solicitarDetalhe('loja-a', detalhe.item.id, 1000);
      expect(await primeiro.solicitarDetalhe('loja-a', detalhe.item.id, 1001)).toBe(eventoOdr);
      expect(
        (await primeiro.listarSolicitacoes('loja-a', 100)).map((evento) => evento.code),
      ).toEqual(['ODR']);
      expect((await caso.detalhe('loja-a', retorno)).divergencia).toBe(true);
      expect(await primeiro.listarSolicitacoes('loja-a', 100)).toEqual([]);
      await primeiro.encerrar();
      const segundo = new ReconciliacaoPedidoConsumerSqlite(caminho);
      const retomado = criarReconciliadorPedidoConsumer(segundo, () => 2000);
      expect((await retomado.detalhe('loja-a', retorno)).repetido).toBe(true);
      await expect(
        retomado.status('loja-a', { orderId: detalhe.item.id, status: 'CREATED' }),
      ).rejects.toThrow('incompatível');
      await expect(retomado.status('loja-b', confirmado)).rejects.toThrow('desconhecido');
      expect(
        (await retomado.status('loja-a', { orderId: detalhe.item.id, status: 'CONCLUDED' })).estado,
      ).toBe('concluido');
      await expect(retomado.status('loja-a', confirmado)).rejects.toThrow('regressiva');
      await segundo.encerrar();
      const leitura = new DatabaseSync(caminho, { readOnly: true });
      expect(
        leitura.prepare('SELECT COUNT(*) AS total FROM retornos_pedidos_consumer').get(),
      ).toEqual({ total: 1 });
      expect(leitura.prepare('SELECT detalhe_json FROM publicacoes_consumer').get()).toEqual({
        detalhe_json: JSON.stringify(detalhe),
      });
      leitura.close();
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
