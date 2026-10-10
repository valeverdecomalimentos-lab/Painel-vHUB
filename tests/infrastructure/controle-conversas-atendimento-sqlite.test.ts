import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '../../src/infrastructure/persistencia/persistencia-atendimento-sqlite';

let diretorio: string;
let persistencia: PersistenciaAtendimentoSqlite;
let banco: DatabaseSync;
const ENTRADA = {
  contatoId: '5511999999999',
  ultimaInteracaoEmMs: 1000,
  confirmado: true as const,
};

beforeEach(async () => {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-controle-conversas-'));
  const caminho = join(diretorio, 'atendimento.sqlite');
  persistencia = new PersistenciaAtendimentoSqlite(caminho, [
    { lojaId: 'loja-a', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
  ]);
  banco = new DatabaseSync(caminho);
  banco
    .prepare('INSERT INTO conversas_atendimento VALUES (?, ?, ?, ?)')
    .run('loja-a', ENTRADA.contatoId, 'aguardando_humano', 1000);
  banco
    .prepare('INSERT INTO conversas_atendimento VALUES (?, ?, ?, ?)')
    .run('loja-a', '5511888888888', 'humana', 1000);
  banco
    .prepare('INSERT INTO conversas_atendimento VALUES (?, ?, ?, ?)')
    .run('loja-b', ENTRADA.contatoId, 'humana', 1000);
  banco
    .prepare('INSERT INTO eventos_atendimento VALUES (?, ?, ?, ?, ?)')
    .run('loja-a', 'entrada-anterior', ENTRADA.contatoId, 2000, 'ignorado_automacao');
  banco
    .prepare('INSERT INTO preferencias_atendimento VALUES (?, ?, ?, ?)')
    .run('loja-a', ENTRADA.contatoId, 'divulgacao', 1000);
});
afterEach(async () => {
  banco.close();
  persistencia.fechar();
  await rm(diretorio, { recursive: true, force: true });
});

describe('controle durável de conversas', () => {
  it('lista somente a loja solicitada e ordena pela última entrada mesmo sem resposta', async () => {
    const lista = await persistencia.listarConversasSuspensas('loja-a');
    expect(lista).toHaveLength(2);
    expect(lista[0]).toMatchObject({ contatoId: ENTRADA.contatoId, ultimaEntradaEmMs: 2000 });
    expect(await persistencia.listarConversasSuspensas('loja-b')).toHaveLength(1);
  });
  it('retoma uma conversa sem apagar histórico, preferências ou enviar mensagens', async () => {
    await persistencia.retomarConversa('loja-a', ENTRADA);
    expect(
      banco
        .prepare('SELECT estado FROM conversas_atendimento WHERE loja_id = ? AND contato_id = ?')
        .get('loja-a', ENTRADA.contatoId),
    ).toEqual({ estado: 'encerrada' });
    expect(await persistencia.listarConversasSuspensas('loja-a')).toHaveLength(1);
    expect(await persistencia.listarConversasSuspensas('loja-b')).toHaveLength(1);
    expect(banco.prepare('SELECT resultado FROM eventos_atendimento').get()).toEqual({
      resultado: 'ignorado_automacao',
    });
    expect(banco.prepare('SELECT COUNT(*) AS total FROM preferencias_atendimento').get()).toEqual({
      total: 1,
    });
    expect(banco.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
      total: 0,
    });
    expect(
      banco.prepare('SELECT estado_anterior, origem FROM auditoria_retomadas_atendimento').get(),
    ).toEqual({ estado_anterior: 'aguardando_humano', origem: 'operador_local' });
    await expect(persistencia.retomarConversa('loja-a', ENTRADA)).rejects.toThrow('conversa mudou');
    expect(
      banco.prepare('SELECT COUNT(*) AS total FROM auditoria_retomadas_atendimento').get(),
    ).toEqual({ total: 1 });
  });
  it.each(['suprimida', 'automatica', 'aguardando_ferramenta'])(
    'não libera estado %s',
    async (estado) => {
      banco
        .prepare('UPDATE conversas_atendimento SET estado = ? WHERE loja_id = ? AND contato_id = ?')
        .run(estado, 'loja-a', ENTRADA.contatoId);
      await expect(persistencia.retomarConversa('loja-a', ENTRADA)).rejects.toThrow();
      expect(
        banco.prepare('SELECT COUNT(*) AS total FROM auditoria_retomadas_atendimento').get(),
      ).toEqual({ total: 0 });
    },
  );
  it('recusa confirmação antiga, menu ausente e pedido sem confirmação', async () => {
    await expect(
      persistencia.retomarConversa('loja-a', { ...ENTRADA, ultimaInteracaoEmMs: 999 }),
    ).rejects.toThrow();
    await expect(persistencia.retomarConversa('loja-b', ENTRADA)).rejects.toThrow(
      'Configure o menu',
    );
    await expect(
      persistencia.retomarConversa('loja-a', { ...ENTRADA, confirmado: false as unknown as true }),
    ).rejects.toThrow();
    expect(await persistencia.listarConversasSuspensas('loja-a')).toHaveLength(2);
  });
  it('faz rollback do estado quando não consegue registrar a auditoria', async () => {
    banco.exec(`CREATE TRIGGER falha_auditoria BEFORE INSERT ON auditoria_retomadas_atendimento
      BEGIN SELECT RAISE(ABORT, 'Auditoria indisponível'); END`);
    await expect(persistencia.retomarConversa('loja-a', ENTRADA)).rejects.toThrow(
      'Auditoria indisponível',
    );
    expect((await persistencia.listarConversasSuspensas('loja-a'))[0]?.estado).toBe(
      'aguardando_humano',
    );
  });
});
