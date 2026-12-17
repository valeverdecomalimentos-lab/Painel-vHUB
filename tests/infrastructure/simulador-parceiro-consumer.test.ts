import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { criarPublicadorPedidoConsumer } from '@application/consumer/publicar-pedido-consumer';
import { validarDetalhePedidoParceiroConsumer } from '@contracts/detalhe-pedido-parceiro-consumer';
import { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import { criarServidorHttpParceiroConsumer } from '@infrastructure/consumer/http-parceiro-consumer';
import { PublicacaoPedidoConsumerSqlite } from '@infrastructure/consumer/publicacao-pedido-consumer-sqlite';
import { ReconciliacaoPedidoConsumerSqlite } from '@infrastructure/consumer/reconciliacao-pedido-consumer-sqlite';
import { criarOperacoesParceiroConsumer } from '../../src/main/operacoes-parceiro-consumer';
import {
  criarExemploDetalheParceiroConsumer,
  criarExemploRetornoParceiroConsumer,
} from '../fixtures/pedidos-parceiro-consumer';

function liberacao() {
  const detalhe = validarDetalhePedidoParceiroConsumer(criarExemploDetalheParceiroConsumer());
  const { id: _id, ...pedido } = detalhe.item;
  pedido.items = [pedido.items[0]!];
  pedido.total = { subTotal: 44, deliveryFee: 3.99, orderAmount: 47.99 };
  pedido.payments = {
    pending: 47.99,
    prepaid: 0,
    methods: [{ method: 'CASH', type: 'OFFLINE', currency: 'BRL', value: 47.99, prepaid: false }],
  };
  return {
    lojaId: 'loja-a',
    pedidoLocalId: 'pedido-1',
    revisao: 1,
    publicacaoId: 'publicacao-1',
    operadorId: 'operador-1',
    pedido,
  };
}

describe('simulador local do ciclo Consumer', () => {
  it('mantém publicação, ODR, status e autenticação após reinício', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'vhub-simulador-consumer-'));
    const arquivo = join(pasta, 'parceiro.sqlite');
    const publicacoes = new PublicacaoPedidoConsumerSqlite(arquivo);
    const reconciliacao = new ReconciliacaoPedidoConsumerSqlite(arquivo);
    const credenciais = new CredencialParceiroConsumerSqlite(arquivo);
    const operacoes = criarOperacoesParceiroConsumer(
      credenciais,
      publicacoes,
      reconciliacao,
      () => 1_700_000_000_100,
    );
    const servidor = criarServidorHttpParceiroConsumer(operacoes);
    try {
      const token = (await credenciais.emitir('loja-a')).token;
      const outroToken = (await credenciais.emitir('loja-b')).token;
      const publicar = criarPublicadorPedidoConsumer(publicacoes, () => 1_700_000_000_000);
      const publicada = await publicar(liberacao());
      expect(publicada.ok).toBe(true);
      if (!publicada.ok) throw new Error('Publicação sintética recusada.');

      await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${String((servidor.address() as AddressInfo).port)}`;
      const cabecalhos = { XApiKey: token, 'content-type': 'application/json' };
      const consultar = (rota: string, chave = token) =>
        fetch(`${base}${rota}`, { headers: { XApiKey: chave } });
      const postar = (rota: string, corpo: unknown) =>
        fetch(`${base}${rota}`, {
          method: 'POST',
          headers: cabecalhos,
          body: JSON.stringify(corpo),
        });

      expect((await consultar('/api/Polling', outroToken)).status).toBe(200);
      expect(await (await consultar('/api/Polling', outroToken)).json()).toMatchObject({
        items: [],
      });
      const primeiraFila = await (await consultar('/api/Polling')).json();
      expect(primeiraFila).toMatchObject({
        items: [{ id: publicada.value.eventoId, orderId: publicada.value.pedidoExternoId }],
        statusCode: 0,
      });
      expect(await (await consultar('/api/Polling')).json()).toEqual(primeiraFila);
      expect(
        (await consultar(`/api/Order/${publicada.value.pedidoExternoId}`, outroToken)).status,
      ).toBe(404);
      expect(
        await (await consultar(`/api/Order/${publicada.value.pedidoExternoId}`)).json(),
      ).toMatchObject({
        item: { id: publicada.value.pedidoExternoId },
      });

      const status = { orderId: publicada.value.pedidoExternoId, status: 'CONFIRMED' };
      expect(
        (await postar('/api/Order', { ...status, orderId: '00000000-0000-4000-8000-000000000000' }))
          .status,
      ).toBe(404);
      expect((await postar('/api/Order', { ...status, status: 'UNRECOGNIZED' })).status).toBe(409);
      expect((await postar('/api/Order', status)).status).toBe(200);
      expect((await postar('/api/Order', status)).status).toBe(200);
      expect((await postar('/api/Order', { ...status, status: 'CONCLUDED' })).status).toBe(200);
      expect((await postar('/api/Order', status)).status).toBe(409);
      const odrId = await reconciliacao.solicitarDetalhe(
        'loja-a',
        publicada.value.pedidoExternoId,
        1_700_000_000_200,
      );
      expect(await (await consultar('/api/Polling')).json()).toMatchObject({
        items: [
          { id: publicada.value.eventoId, code: 'PLC' },
          { id: odrId, code: 'ODR' },
        ],
      });
      const retorno = {
        ...criarExemploRetornoParceiroConsumer(),
        Id: publicada.value.pedidoExternoId,
      };
      expect((await postar('/api/InfoOrderDetail', retorno)).status).toBe(200);
      expect((await postar('/api/InfoOrderDetail', retorno)).status).toBe(200);
      expect(await reconciliacao.listarSolicitacoes('loja-a', 50)).toEqual([]);

      await credenciais.revogar('loja-a');
      expect((await consultar('/api/Polling')).status).toBe(401);
      await new Promise<void>((resolve, reject) => {
        servidor.close((erro) => {
          if (erro) reject(erro);
          else resolve();
        });
      });
      await Promise.all([publicacoes.encerrar(), reconciliacao.encerrar(), credenciais.encerrar()]);

      const reaberto = new PublicacaoPedidoConsumerSqlite(arquivo);
      try {
        expect((await reaberto.listarEventos('loja-a', 50))[0]?.id).toBe(publicada.value.eventoId);
        expect(
          (
            await reaberto.obterDetalhe(
              'loja-a',
              publicada.value.pedidoExternoId,
              1_700_000_000_300,
            )
          )?.item.id,
        ).toBe(publicada.value.pedidoExternoId);
      } finally {
        await reaberto.encerrar();
      }
    } finally {
      if (servidor.listening)
        await new Promise<void>((resolve) => {
          servidor.close(() => {
            resolve();
          });
        });
      await Promise.allSettled([
        publicacoes.encerrar(),
        reconciliacao.encerrar(),
        credenciais.encerrar(),
      ]);
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});
