import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { CredencialParceiroConsumerSqlite } from '@infrastructure/consumer/credencial-parceiro-consumer-sqlite';
import {
  ServicoParceiroConsumerLocal,
  caminhoBancoParceiroConsumer,
} from './servico-parceiro-consumer-local';

it('recupera a abertura se a porta local já estiver ocupada', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'vhub-parceiro-porta-'));
  const caminho = caminhoBancoParceiroConsumer(pasta);
  const credenciais = new CredencialParceiroConsumerSqlite(caminho);
  const ocupado = createServer();
  await new Promise<void>((resolve) => ocupado.listen(0, '127.0.0.1', resolve));
  const porta = (ocupado.address() as AddressInfo).port;
  const servico = new ServicoParceiroConsumerLocal(
    caminho,
    credenciais,
    () => Promise.resolve('loja-a'),
    porta,
  );
  try {
    await credenciais.emitir('loja-a');
    await expect(servico.iniciar()).rejects.toMatchObject({ code: 'EADDRINUSE' });
    expect(servico.estado()).toEqual({ ativo: false, urls: null });
    await new Promise<void>((resolve) =>
      ocupado.close(() => {
        resolve();
      }),
    );
    expect((await servico.iniciar()).ativo).toBe(true);
  } finally {
    if (ocupado.listening)
      await new Promise<void>((resolve) =>
        ocupado.close(() => {
          resolve();
        }),
      );
    await servico.encerrar();
    await credenciais.encerrar();
    rmSync(pasta, { recursive: true, force: true });
  }
});

it('abre somente no loopback, autentica a loja ativa e fecha antes de reabrir', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'vhub-parceiro-local-'));
  const caminho = caminhoBancoParceiroConsumer(pasta);
  const credenciais = new CredencialParceiroConsumerSqlite(caminho);
  let lojaAtiva = 'loja-a';
  const servico = new ServicoParceiroConsumerLocal(
    caminho,
    credenciais,
    () => Promise.resolve(lojaAtiva),
    0,
  );
  try {
    await expect(servico.iniciar()).rejects.toThrow('Emita um token ativo');
    expect(servico.estado()).toEqual({ ativo: false, urls: null });
    const tokenA = (await credenciais.emitir('loja-a')).token;
    const tokenB = (await credenciais.emitir('loja-b')).token;
    const [primeiro, segundo] = await Promise.all([servico.iniciar(), servico.iniciar()]);
    expect(primeiro).toEqual(segundo);
    expect(primeiro.ativo).toBe(true);
    if (!primeiro.urls) throw new Error('URLs locais ausentes.');
    expect(primeiro.urls.polling).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/Polling$/u);
    const consultar = (token: string) =>
      fetch(primeiro.urls.polling, { headers: { XApiKey: token } });
    expect((await consultar(tokenA)).status).toBe(200);
    expect(await (await consultar(tokenA)).json()).toEqual({ items: [], statusCode: 0 });
    expect((await consultar(tokenB)).status).toBe(401);
    const consultado = servico.estado();
    expect(consultado.ativo && consultado.ultimaConsultaEm).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
    expect(consultado.ativo && consultado.chamadas.polling).toBe(2);
    expect(
      (
        await fetch(primeiro.urls.detalhe + '/00000000-0000-4000-8000-000000000000', {
          headers: { XApiKey: tokenA },
        })
      ).status,
    ).toBe(404);
    const aposDetalhe = servico.estado();
    expect(aposDetalhe.ativo && aposDetalhe.chamadas.detalhe).toBe(1);
    lojaAtiva = 'loja-b';
    expect((await consultar(tokenA)).status).toBe(401);
    expect((await consultar(tokenB)).status).toBe(200);
    const aposTroca = servico.estado();
    expect(aposTroca.ativo && aposTroca.chamadas.polling).toBe(3);
    expect(await servico.parar()).toEqual({ ativo: false, urls: null });
    await expect(consultar(tokenB)).rejects.toThrow();
    const reaberto = await servico.iniciar();
    expect(reaberto.ativo).toBe(true);
    expect(reaberto.ativo && reaberto.chamadas.polling).toBe(0);
    if (!reaberto.urls) throw new Error('URLs locais ausentes após reabrir.');
    expect((await fetch(reaberto.urls.polling, { headers: { XApiKey: tokenB } })).status).toBe(200);
  } finally {
    await servico.encerrar();
    await credenciais.encerrar();
    rmSync(pasta, { recursive: true, force: true });
  }
});
