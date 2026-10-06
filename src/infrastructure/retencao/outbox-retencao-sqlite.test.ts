import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { OutboxRetencaoSqlite } from './outbox-retencao-sqlite';

const agoraEmMs = Date.UTC(2026, 9, 5, 9);
let diretorio = '';

afterEach(async () => {
  if (diretorio !== '') await rm(diretorio, { force: true, recursive: true });
  diretorio = '';
});

describe('OutboxRetencaoSqlite', () => {
  it('reserva uma única vez a mensagem persistida e conclui o envio', async () => {
    const outbox = await criarOutbox();
    try {
      await expect(outbox.enfileirar(criarMensagem())).resolves.toBe('enfileirada');
      await expect(outbox.reservarProxima(agoraEmMs)).resolves.toMatchObject({
        idempotencia: 'retencao-001',
      });
      await expect(outbox.reservarProxima(agoraEmMs)).resolves.toBeUndefined();
      await expect(
        outbox.concluir(
          'retencao-001',
          { estado: 'enviada', identificadorExterno: 'wamid-1' },
          agoraEmMs,
        ),
      ).resolves.toBeUndefined();
    } finally {
      outbox.fechar();
    }
  });

  it('impede uma nova retenção para o mesmo contato antes de 24 horas', async () => {
    const outbox = await criarOutbox();
    try {
      await outbox.enfileirar(criarMensagem());
      await expect(
        outbox.enfileirar(
          criarMensagem({
            agendadaEmMs: agoraEmMs + 23 * 60 * 60 * 1_000,
            criadaEmMs: agoraEmMs + 23 * 60 * 60 * 1_000,
            idempotencia: 'retencao-002',
          }),
        ),
      ).resolves.toBe('limite_frequencia');
      await expect(
        outbox.enfileirar(
          criarMensagem({
            agendadaEmMs: agoraEmMs + 24 * 60 * 60 * 1_000,
            criadaEmMs: agoraEmMs + 24 * 60 * 60 * 1_000,
            idempotencia: 'retencao-003',
          }),
        ),
      ).resolves.toBe('enfileirada');
    } finally {
      outbox.fechar();
    }
  });

  it('trata a mesma idempotência como uma única intenção de envio', async () => {
    const outbox = await criarOutbox();
    try {
      await outbox.enfileirar(criarMensagem());
      await expect(outbox.enfileirar(criarMensagem())).resolves.toBe('idempotente');
    } finally {
      outbox.fechar();
    }
  });
});

async function criarOutbox(): Promise<OutboxRetencaoSqlite> {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-outbox-retencao-'));
  return new OutboxRetencaoSqlite(join(diretorio, 'operacional.sqlite'));
}

function criarMensagem(
  sobrescrita: Partial<Parameters<OutboxRetencaoSqlite['enfileirar']>[0]> = {},
): Parameters<OutboxRetencaoSqlite['enfileirar']>[0] {
  return {
    agendadaEmMs: agoraEmMs,
    corpo: 'Olá, temos banana fresca hoje.',
    contatoId: 'consumer-7',
    criadaEmMs: agoraEmMs,
    idempotencia: 'retencao-001',
    lojaId: 'loja-vale-verde',
    snapshotChecksum: 'a'.repeat(64),
    telefone: '5511999999999',
    ...sobrescrita,
  };
}
