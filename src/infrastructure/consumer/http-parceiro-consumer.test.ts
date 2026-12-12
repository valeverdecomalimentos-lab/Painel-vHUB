import { afterEach, describe, expect, it } from 'vitest';
import { type AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import {
  criarServidorHttpParceiroConsumer,
  type OperacoesHttpParceiroConsumer,
  type RotaParceiroConsumerHttp,
} from './http-parceiro-consumer';
import { validarDetalhePedidoParceiroConsumer } from '@contracts/detalhe-pedido-parceiro-consumer';
import { validarRetornoDetalheParceiroConsumer } from '@contracts/retorno-detalhe-parceiro-consumer';
import {
  criarExemploDetalheParceiroConsumer,
  criarExemploRetornoParceiroConsumer,
} from '../../../tests/fixtures/pedidos-parceiro-consumer';

const pedido = validarDetalhePedidoParceiroConsumer(criarExemploDetalheParceiroConsumer());
const retorno = validarRetornoDetalheParceiroConsumer(criarExemploRetornoParceiroConsumer());
const evento = {
  id: '1b51b42a-f24d-4010-92b2-80bde30b6eb2',
  orderId: pedido.item.id,
  createdAt: '2026-12-09T12:00:00Z',
  fullCode: 'PLACED',
  code: 'PLC',
};
let servidor: Server | undefined;

async function iniciar(
  operacoes: OperacoesHttpParceiroConsumer,
  observarChamada?: (rota: RotaParceiroConsumerHttp) => void,
): Promise<string> {
  servidor = criarServidorHttpParceiroConsumer(operacoes, observarChamada);
  await new Promise<void>((resolve) => servidor!.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${String((servidor.address() as AddressInfo).port)}`;
}

function criarOperacoes() {
  const chamadas = { status: 0, detalhe: 0 };
  const operacoes: OperacoesHttpParceiroConsumer = {
    autenticar: (chave) => Promise.resolve(chave === 'segredo-sintetico' ? 'loja-a' : null),
    consultarEventos: () => Promise.resolve({ items: [evento], statusCode: 0 }),
    obterPedido: (lojaId, pedidoId) =>
      Promise.resolve(lojaId === 'loja-a' && pedidoId === pedido.item.id ? pedido : null),
    alterarStatus: (lojaId) => {
      chamadas.status += 1;
      return Promise.resolve(lojaId === 'loja-a' ? 'aceito' : 'desconhecido');
    },
    receberDetalhe: (lojaId) => {
      chamadas.detalhe += 1;
      return Promise.resolve(lojaId === 'loja-a' ? 'aceito' : 'desconhecido');
    },
  };
  return { operacoes, chamadas };
}

afterEach(async () => {
  if (servidor) {
    const atual = servidor;
    await new Promise<void>((resolve, reject) => {
      atual.close((erro) => {
        if (erro) reject(erro);
        else resolve();
      });
    });
  }
  servidor = undefined;
});

async function postar(base: string, rota: string, corpo: string, chave = 'segredo-sintetico') {
  return fetch(`${base}${rota}`, {
    method: 'POST',
    headers: { XApiKey: chave, 'content-type': 'application/json' },
    body: corpo,
  });
}

describe('API HTTP do parceiro Consumer em loopback', () => {
  it('conta somente tentativas autenticadas nas quatro rotas reconhecidas', async () => {
    const { operacoes } = criarOperacoes();
    const rotas: RotaParceiroConsumerHttp[] = [];
    const base = await iniciar(operacoes, (rota) => rotas.push(rota));
    const headers = { XApiKey: 'segredo-sintetico' };
    expect((await fetch(`${base}/api/Polling`)).status).toBe(401);
    expect((await fetch(`${base}/api/Outra`, { headers })).status).toBe(404);
    expect((await fetch(`${base}/api/Polling`, { headers })).status).toBe(200);
    expect((await fetch(`${base}/api/Order/${pedido.item.id}`, { headers })).status).toBe(200);
    expect((await postar(base, '/api/Order', '{')).status).toBe(400);
    expect((await postar(base, '/api/InfoOrderDetail', JSON.stringify(retorno))).status).toBe(200);
    expect(rotas).toEqual(['polling', 'detalhe', 'status', 'retornoDetalhe']);
  });

  it('autentica XApiKey antes de retornar a fila ou detalhe', async () => {
    const { operacoes } = criarOperacoes();
    const base = await iniciar(operacoes);
    expect((await fetch(`${base}/api/Polling`)).status).toBe(401);
    expect(
      (await fetch(`${base}/api/Polling`, { headers: { XApiKey: 'outra-loja' } })).status,
    ).toBe(401);
    const fila = await fetch(`${base}/api/Polling`, { headers: { XApiKey: 'segredo-sintetico' } });
    expect(fila.status).toBe(200);
    expect(await fila.json()).toMatchObject({ items: [evento], statusCode: 0 });
    const detalhe = await fetch(`${base}/api/Order/${pedido.item.id}`, {
      headers: { XApiKey: 'segredo-sintetico' },
    });
    expect(detalhe.status).toBe(200);
    expect(await detalhe.json()).toMatchObject({ item: { id: pedido.item.id } });
  });

  it('recusa corpo grande e não invoca callback com chave de outra loja', async () => {
    const { operacoes, chamadas } = criarOperacoes();
    const base = await iniciar(operacoes);
    const status = JSON.stringify({ orderId: pedido.item.id, status: 'CONFIRMED' });
    expect((await postar(base, '/api/Order', status, 'chave-errada')).status).toBe(401);
    expect(
      (await postar(base, '/api/Order', JSON.stringify({ dados: 'a'.repeat(65_536) }))).status,
    ).toBe(400);
    expect(chamadas.status).toBe(0);
  });

  it('repetição HTTP entrega mesmo evento e delega idempotência ao callback', async () => {
    const { operacoes, chamadas } = criarOperacoes();
    const base = await iniciar(operacoes);
    const headers = { XApiKey: 'segredo-sintetico' };
    const primeira = await (await fetch(`${base}/api/Polling`, { headers })).json();
    const segunda = await (await fetch(`${base}/api/Polling`, { headers })).json();
    expect(segunda).toEqual(primeira);
    const status = JSON.stringify({ orderId: pedido.item.id, status: 'CONFIRMED' });
    expect((await postar(base, '/api/Order', status)).status).toBe(200);
    expect((await postar(base, '/api/Order', status)).status).toBe(200);
    expect(chamadas.status).toBe(2);
  });

  it('valida status e ODR e não altera callbacks em JSON inválido', async () => {
    const { operacoes, chamadas } = criarOperacoes();
    const base = await iniciar(operacoes);
    const cabecalhos = { XApiKey: 'segredo-sintetico', 'content-type': 'application/json' };
    const invalido = await fetch(`${base}/api/Order`, {
      method: 'POST',
      headers: cabecalhos,
      body: '{',
    });
    expect(invalido.status).toBe(400);
    expect(chamadas.status).toBe(0);
    const status = { orderId: pedido.item.id, status: 'CONFIRMED' };
    expect(
      (
        await fetch(`${base}/api/Order`, {
          method: 'POST',
          headers: cabecalhos,
          body: JSON.stringify(status),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${base}/api/InfoOrderDetail`, {
          method: 'POST',
          headers: cabecalhos,
          body: JSON.stringify(retorno),
        })
      ).status,
    ).toBe(200);
    expect(chamadas).toEqual({ status: 1, detalhe: 1 });
  });
});
