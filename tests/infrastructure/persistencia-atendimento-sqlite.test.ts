import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { EventoMensagemRecebida } from '@contracts/index';
import { criarRecebedorMensagemAtendimento } from '@application/atendimento';
import { describe, expect, it, vi } from 'vitest';
import { PersistenciaAtendimentoSqlite } from '@infrastructure/persistencia';

function criarEvento(alteracoes: Partial<EventoMensagemRecebida> = {}): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja-teste',
    contatoId: 'contato-teste',
    correlacao: 'evento-teste',
    direcao: 'recebida',
    recebidaEmMs: Date.now(),
    conteudo: { tipo: 'texto', texto: 'Olá' },
    ...alteracoes,
  };
}

async function comBancoTeste(executar: (caminhoBanco: string) => Promise<void>): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-atendimento-'));
  try {
    await executar(join(diretorio, 'atendimento.sqlite'));
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

describe('PersistenciaAtendimentoSqlite', () => {
  it.each(['commit', 'rollback'])(
    'impede escrita tardia depois de %s, inclusive durante outra transação',
    async (desfecho) => {
      await comBancoTeste(async (caminhoBanco) => {
        const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
        const eventoTardio = criarEvento({ correlacao: 'fora-do-contexto' });
        let escreverDepois: () => Promise<unknown> = () => Promise.resolve();
        try {
          const resultado = await persistencia.executar(async (contexto) => {
            escreverDepois = contexto.reservarEvento.bind(contexto, eventoTardio);
            await contexto.reservarEvento(criarEvento());
            if (desfecho === 'rollback') throw new Error('Falha sintética.');
            return 'concluida';
          });
          expect(resultado.ok).toBe(desfecho === 'commit');
          expect(escreverDepois).toThrow('O contexto de atendimento já foi encerrado.');
          await expect(
            persistencia.executar(async (contexto) => {
              expect(escreverDepois).toThrow('O contexto de atendimento já foi encerrado.');
              return contexto.reservarEvento(eventoTardio);
            }),
          ).resolves.toEqual({ ok: true, value: 'reservado' });
        } finally {
          persistencia.fechar();
        }
      });
    },
  );

  it.each(['transacao_aberta', 'reversao_automatica'])(
    'recupera falha no commit com %s e encerra o contexto',
    async (estado) => {
      await comBancoTeste(async (caminhoBanco) => {
        const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
        const execOriginal = Object.getOwnPropertyDescriptor(DatabaseSync.prototype, 'exec')
          ?.value as DatabaseSync['exec'];
        let falharCommit = true;
        let escreverDepois: () => Promise<unknown> = () => Promise.resolve();
        const exec = vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (
          this: DatabaseSync,
          sql: string,
        ) {
          if (sql === 'COMMIT' && falharCommit) {
            falharCommit = false;
            if (estado === 'reversao_automatica') execOriginal.call(this, 'ROLLBACK');
            throw new Error('Falha sintética no commit.');
          }
          execOriginal.call(this, sql);
        });
        try {
          await expect(
            persistencia.executar((contexto) => {
              escreverDepois = contexto.reservarEvento.bind(contexto, criarEvento());
              return contexto.reservarEvento(criarEvento());
            }),
          ).resolves.toMatchObject({ ok: false, error: { recuperavel: true } });
          expect(escreverDepois).toThrow('O contexto de atendimento já foi encerrado.');
          await expect(
            persistencia.executar((contexto) => contexto.reservarEvento(criarEvento())),
          ).resolves.toEqual({ ok: true, value: 'reservado' });
        } finally {
          exec.mockRestore();
          persistencia.fechar();
        }
      });
    },
  );

  it('bloqueia a conexão e operações já enfileiradas quando o rollback falha', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
      const execOriginal = Object.getOwnPropertyDescriptor(DatabaseSync.prototype, 'exec')
        ?.value as DatabaseSync['exec'];
      const exec = vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (
        this: DatabaseSync,
        sql: string,
      ) {
        if (sql === 'ROLLBACK') throw new Error('Falha sintética com informação privada.');
        execOriginal.call(this, sql);
      });
      const operacaoPosterior = vi.fn(() => Promise.resolve('não executar'));
      try {
        const falha = persistencia.executar(async (contexto) => {
          await contexto.reservarEvento(criarEvento());
          throw new Error('Solicita reversão.');
        });
        const posterior = persistencia.executar(operacaoPosterior);
        for (const resultado of await Promise.all([falha, posterior])) {
          expect(resultado).toEqual({
            ok: false,
            error: {
              codigo: 'TRANSACAO_ATENDIMENTO_FALHOU',
              mensagem: 'Não foi possível concluir o atendimento local.',
              recuperavel: false,
            },
          });
        }
        expect(operacaoPosterior).not.toHaveBeenCalled();
        await expect(persistencia.listarPedidos('loja-teste')).rejects.toThrow(
          'A conexão local precisa ser reaberta após falha de reversão.',
        );
      } finally {
        exec.mockRestore();
        persistencia.fechar();
      }
      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      try {
        await expect(
          reaberta.executar((contexto) => contexto.reservarEvento(criarEvento())),
        ).resolves.toEqual({ ok: true, value: 'reservado' });
      } finally {
        reaberta.fechar();
      }
    });
  });

  it('preserva menu personalizado, imagem e conversa LID ao reabrir o banco', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const configuracao = {
        menu: { nomeLoja: 'Loja', saudacao: 'Bom dia!', rotulos: { cardapio: 'Pratos de hoje' } },
        cardapioTexto: 'Confira o cardápio',
        cardapioImagem: {
          arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
          nomeArquivo: 'cardapio.png',
        },
      };
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
      await persistencia.salvarConfiguracao('loja-teste', configuracao);
      await criarRecebedorMensagemAtendimento(persistencia).executar(
        criarEvento({ contatoId: '123456789@lid' }),
      );
      persistencia.fechar();
      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      try {
        const resultado = await reaberta.executar(async (transacao) => ({
          configuracao: await transacao.obterConfiguracao('loja-teste'),
          conversa: await transacao.obterConversa('loja-teste', '123456789@lid'),
        }));
        expect(resultado).toMatchObject({
          ok: true,
          value: { configuracao, conversa: { estado: 'menu_apresentado' } },
        });
      } finally {
        reaberta.fechar();
      }
    });
  });
  it('persiste evento, conversa e outbox no mesmo commit', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      const recebedor = criarRecebedorMensagemAtendimento(persistencia);

      await expect(recebedor.executar(criarEvento())).resolves.toEqual({
        ok: true,
        value: 'menu_enfileirado',
      });
      persistencia.fechar();

      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      const repeticao = await criarRecebedorMensagemAtendimento(reaberta).executar(criarEvento());
      expect(repeticao).toEqual({ ok: true, value: 'ignorado_duplicado' });
      reaberta.fechar();
    });
  });

  it('reserva e conclui uma única mensagem da outbox sem duplicar envio', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      await criarRecebedorMensagemAtendimento(persistencia).executar(criarEvento());

      const mensagem = await persistencia.reservarMensagem('loja-teste', 'evento-teste');
      expect(mensagem?.conteudo).toMatchObject({ tipo: 'texto' });
      if (mensagem === undefined) throw new Error('Mensagem de teste não foi reservada.');
      await expect(
        persistencia.reservarMensagem('loja-teste', 'evento-teste'),
      ).resolves.toBeUndefined();
      await persistencia.concluirMensagem(mensagem.idempotencia, {
        estado: 'enviada',
        identificadorExterno: 'mensagem-externa',
      });
      persistencia.fechar();

      const banco = new DatabaseSync(caminhoBanco);
      expect(
        banco
          .prepare(
            'SELECT estado, identificador_externo FROM outbox_atendimento WHERE idempotencia = ?',
          )
          .get(mensagem.idempotencia),
      ).toEqual({ estado: 'enviada', identificador_externo: 'mensagem-externa' });
      banco.close();
    });
  });

  it('recusa reserva quando colunas e envelope da outbox divergem', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      const cenarios = [
        {
          coluna: 'loja_id',
          valor: 'loja-alterada',
          lojaReserva: 'loja-alterada',
          correlacaoReserva: 'evento-loja',
          correlacao: 'evento-loja',
        },
        {
          coluna: 'correlacao_origem',
          valor: 'correlacao-alterada',
          lojaReserva: 'loja-teste',
          correlacaoReserva: 'correlacao-alterada',
          correlacao: 'evento-correlacao',
        },
        {
          coluna: 'contato_id',
          valor: 'contato-alterado',
          lojaReserva: 'loja-teste',
          correlacaoReserva: 'evento-contato',
          correlacao: 'evento-contato',
        },
        {
          coluna: 'idempotencia',
          valor: 'idempotencia-alterada',
          lojaReserva: 'loja-teste',
          correlacaoReserva: 'evento-idempotencia',
          correlacao: 'evento-idempotencia',
        },
        {
          coluna: 'finalidade',
          valor: 'confirmacao_preferencia',
          lojaReserva: 'loja-teste',
          correlacaoReserva: 'evento-finalidade',
          correlacao: 'evento-finalidade',
        },
        {
          coluna: 'criada_em_ms',
          valor: Date.now() + 1_000,
          lojaReserva: 'loja-teste',
          correlacaoReserva: 'evento-data',
          correlacao: 'evento-data',
        },
      ] as const;

      for (const cenario of cenarios) {
        await criarRecebedorMensagemAtendimento(persistencia).executar(
          criarEvento({ correlacao: cenario.correlacao }),
        );
        const banco = new DatabaseSync(caminhoBanco);
        banco
          .prepare(`UPDATE outbox_atendimento SET ${cenario.coluna} = ? WHERE mensagem_json LIKE ?`)
          .run(cenario.valor, `%"correlacaoOrigem":"${cenario.correlacao}"%`);
        banco.close();

        await expect(
          persistencia.reservarMensagem(cenario.lojaReserva, cenario.correlacaoReserva),
        ).rejects.toThrow('Mensagem de saída local inconsistente.');
      }
      persistencia.fechar();
    });
  });

  it('não reenvia mensagem que ficou reservada após interrupção', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      await criarRecebedorMensagemAtendimento(persistencia).executar(criarEvento());
      await persistencia.reservarMensagem('loja-teste', 'evento-teste');
      persistencia.fechar();

      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      await expect(
        reaberta.reservarMensagem('loja-teste', 'evento-teste'),
      ).resolves.toBeUndefined();
      reaberta.fechar();

      const banco = new DatabaseSync(caminhoBanco);
      expect(banco.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
        estado: 'indeterminada',
      });
      banco.close();
    });
  });

  it('não envia mensagem pendente que já existia antes da abertura', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      await criarRecebedorMensagemAtendimento(persistencia).executar(criarEvento());
      persistencia.fechar();

      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      await expect(
        reaberta.reservarMensagem('loja-teste', 'evento-teste'),
      ).resolves.toBeUndefined();
      reaberta.fechar();

      const banco = new DatabaseSync(caminhoBanco);
      expect(banco.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
        estado: 'indeterminada',
      });
      banco.close();
    });
  });

  it('reverte a reserva se a transação falhar antes do commit', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      const entrada = criarEvento();
      const falha = await persistencia.executar(async (transacao) => {
        await transacao.reservarEvento(entrada);
        throw new Error('falha simulada');
      });
      expect(falha.ok).toBe(false);

      await expect(
        criarRecebedorMensagemAtendimento(persistencia).executar(entrada),
      ).resolves.toEqual({
        ok: true,
        value: 'menu_enfileirado',
      });
      persistencia.fechar();
    });
  });

  it('serializa eventos concorrentes e cria uma única resposta idempotente', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      const recebedor = criarRecebedorMensagemAtendimento(persistencia);

      const resultados = await Promise.all([
        recebedor.executar(criarEvento()),
        recebedor.executar(criarEvento()),
      ]);

      expect(resultados).toEqual([
        { ok: true, value: 'menu_enfileirado' },
        { ok: true, value: 'ignorado_duplicado' },
      ]);
      persistencia.fechar();
    });
  });

  it('isola a mesma correlação entre lojas configuradas', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja A' } } },
        { lojaId: 'loja-secundaria', configuracao: { menu: { nomeLoja: 'Loja B' } } },
      ]);
      const recebedor = criarRecebedorMensagemAtendimento(persistencia);

      await expect(recebedor.executar(criarEvento())).resolves.toEqual({
        ok: true,
        value: 'menu_enfileirado',
      });
      await expect(
        recebedor.executar(
          criarEvento({ lojaId: 'loja-secundaria', contatoId: 'contato-secundario' }),
        ),
      ).resolves.toEqual({ ok: true, value: 'menu_enfileirado' });
      persistencia.fechar();

      const banco = new DatabaseSync(caminhoBanco);
      const mensagens = banco.prepare('SELECT idempotencia FROM outbox_atendimento').all() as {
        idempotencia: string;
      }[];
      expect(mensagens.map((mensagem) => mensagem.idempotencia).sort()).toEqual([
        'loja-secundaria:evento-teste:menu',
        'loja-teste:evento-teste:menu',
      ]);
      banco.close();
    });
  });

  it('classifica falha ao iniciar transação em banco já fechado', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
      persistencia.fechar();

      await expect(
        persistencia.executar(() => Promise.resolve('nunca executa')),
      ).resolves.toMatchObject({
        ok: false,
        error: { codigo: 'TRANSACAO_ATENDIMENTO_FALHOU', recuperavel: true },
      });
    });
  });

  it('serializa configuração depois de reverter a transação em andamento', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
      let liberarTransacao: (() => void) | undefined;
      let avisarInicio: (() => void) | undefined;
      const iniciada = new Promise<void>((resolve) => {
        avisarInicio = resolve;
      });
      const bloqueio = new Promise<void>((resolve) => {
        liberarTransacao = resolve;
      });
      const transacao = persistencia.executar(async (contexto) => {
        await contexto.reservarEvento(criarEvento());
        avisarInicio?.();
        await bloqueio;
        throw new Error('reverter');
      });

      await iniciada;
      const configuracao = persistencia.salvarConfiguracao('loja-teste', {
        menu: { nomeLoja: 'Loja de teste' },
      });
      liberarTransacao?.();
      await expect(transacao).resolves.toMatchObject({ ok: false });
      await expect(configuracao).resolves.toBeUndefined();
      await expect(
        persistencia.executar((contexto) => contexto.obterConfiguracao('loja-teste')),
      ).resolves.toEqual({ ok: true, value: { menu: { nomeLoja: 'Loja de teste' } } });
      persistencia.fechar();
    });
  });

  it('atualiza o nome sem apagar menu, duração e comandos já configurados', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        {
          lojaId: 'loja-teste',
          configuracao: {
            menu: {
              nomeLoja: 'Loja original',
              saudacao: 'Bem-vindo ao atendimento.',
              rotulos: { cardapio: 'Cardápio de hoje' },
            },
            duracaoConversaMs: 90_000,
            comandosMenu: ['opções', 'início'],
          },
        },
      ]);

      await persistencia.salvarConfiguracao('loja-teste', {
        menu: { nomeLoja: 'Loja atualizada' },
      });

      await expect(
        persistencia.executar((contexto) => contexto.obterConfiguracao('loja-teste')),
      ).resolves.toEqual({
        ok: true,
        value: {
          menu: {
            nomeLoja: 'Loja atualizada',
            saudacao: 'Bem-vindo ao atendimento.',
            rotulos: { cardapio: 'Cardápio de hoje' },
          },
          duracaoConversaMs: 90_000,
          comandosMenu: ['opções', 'início'],
        },
      });
      persistencia.fechar();
    });
  });

  it('recusa campos extras e tipos inválidos na configuração persistida', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco);
      await expect(
        persistencia.salvarConfiguracao('loja-teste', {
          menu: { nomeLoja: 'Loja' },
          duracaoConversaMs: Number.NaN,
        }),
      ).rejects.toThrow('Configuração de atendimento local inválida.');
      await expect(
        persistencia.salvarConfiguracao('loja-teste', {
          menu: { nomeLoja: 'Loja', campoInvalido: true } as never,
        }),
      ).rejects.toThrow('Configuração de atendimento local inválida.');
      persistencia.fechar();
    });
  });

  it('recusa banco marcado como migrado mas sem schema completo', async () => {
    await comBancoTeste((caminhoBanco) => {
      const banco = new DatabaseSync(caminhoBanco);
      banco.exec(
        'CREATE TABLE migrations_atendimento (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL)',
      );
      banco
        .prepare('INSERT INTO migrations_atendimento (versao, aplicada_em_ms) VALUES (?, ?)')
        .run(2, 1);
      banco.close();

      expect(() => new PersistenciaAtendimentoSqlite(caminhoBanco)).toThrow(
        'A base local de atendimento está incompleta.',
      );
      return Promise.resolve();
    });
  });

  it('recusa schema sem chave primária ou índice operacional exigido', async () => {
    await comBancoTeste((caminhoBanco) => {
      const inicial = new PersistenciaAtendimentoSqlite(caminhoBanco);
      inicial.fechar();
      const banco = new DatabaseSync(caminhoBanco);
      banco.exec(`
        DROP TABLE configuracoes_atendimento;
        CREATE TABLE configuracoes_atendimento (
          loja_id TEXT, configuracao_json TEXT NOT NULL
        );
      `);
      banco.close();

      expect(() => new PersistenciaAtendimentoSqlite(caminhoBanco)).toThrow(
        'A base local de atendimento está incompatível.',
      );

      const reparo = new DatabaseSync(caminhoBanco);
      reparo.exec(`
        DROP TABLE configuracoes_atendimento;
        CREATE TABLE configuracoes_atendimento (
          loja_id TEXT PRIMARY KEY, configuracao_json TEXT NOT NULL
        );
        DROP INDEX outbox_atendimento_pendente_idx;
      `);
      reparo.close();
      expect(() => new PersistenciaAtendimentoSqlite(caminhoBanco)).toThrow(
        'A base local de atendimento está incompleta.',
      );
      return Promise.resolve();
    });
  });

  it('migra a outbox da versão 1 sem remover mensagens existentes', async () => {
    await comBancoTeste((caminhoBanco) => {
      const criadaEmMs = Date.now();
      const mensagem = JSON.stringify({
        versao: 1,
        idempotencia: 'existente',
        lojaId: 'loja-teste',
        contatoId: 'contato-teste',
        correlacaoOrigem: 'evento-teste',
        finalidade: 'atendimento_solicitado',
        criadaEmMs,
        conteudo: { tipo: 'texto', texto: 'Mensagem existente' },
      });
      const banco = new DatabaseSync(caminhoBanco);
      banco.exec(`
        CREATE TABLE migrations_atendimento (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL);
        CREATE TABLE eventos_atendimento (
          loja_id TEXT NOT NULL, correlacao TEXT NOT NULL, contato_id TEXT NOT NULL,
          recebida_em_ms INTEGER NOT NULL, resultado TEXT, PRIMARY KEY (loja_id, correlacao)
        );
        CREATE TABLE configuracoes_atendimento (
          loja_id TEXT PRIMARY KEY, configuracao_json TEXT NOT NULL
        );
        CREATE TABLE conversas_atendimento (
          loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, estado TEXT NOT NULL,
          ultima_interacao_em_ms INTEGER NOT NULL, PRIMARY KEY (loja_id, contato_id)
        );
        CREATE TABLE preferencias_atendimento (
          loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, escopo TEXT NOT NULL,
          registrada_em_ms INTEGER NOT NULL, PRIMARY KEY (loja_id, contato_id, escopo)
        );
        CREATE TABLE processamentos_atendimento (
          loja_id TEXT NOT NULL, correlacao TEXT NOT NULL, contato_id TEXT NOT NULL,
          motivo TEXT NOT NULL, criado_em_ms INTEGER NOT NULL,
          PRIMARY KEY (loja_id, correlacao, motivo)
        );
        CREATE TABLE outbox_atendimento (
          idempotencia TEXT PRIMARY KEY, loja_id TEXT NOT NULL, contato_id TEXT NOT NULL,
          correlacao_origem TEXT NOT NULL, finalidade TEXT NOT NULL, criada_em_ms INTEGER NOT NULL,
          mensagem_json TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pendente'
        );
        CREATE INDEX eventos_atendimento_contato_idx
          ON eventos_atendimento (loja_id, contato_id, recebida_em_ms);
        CREATE INDEX outbox_atendimento_pendente_idx
          ON outbox_atendimento (estado, criada_em_ms);
        INSERT INTO migrations_atendimento (versao, aplicada_em_ms) VALUES (1, 1);
      `);
      banco
        .prepare(
          `INSERT INTO outbox_atendimento (
             idempotencia, loja_id, contato_id, correlacao_origem, finalidade,
             criada_em_ms, mensagem_json, estado
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pendente')`,
        )
        .run(
          'existente',
          'loja-teste',
          'contato-teste',
          'evento-teste',
          'atendimento_solicitado',
          criadaEmMs,
          mensagem,
        );
      banco.close();

      const migrada = new PersistenciaAtendimentoSqlite(caminhoBanco);
      migrada.fechar();
      const inspecao = new DatabaseSync(caminhoBanco);
      const colunas = inspecao.prepare('PRAGMA table_info(outbox_atendimento)').all() as {
        name: string;
      }[];
      expect(colunas.map((coluna) => coluna.name)).toEqual(
        expect.arrayContaining(['identificador_externo', 'atualizada_em_ms']),
      );
      expect(inspecao.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
        total: 1,
      });
      expect(inspecao.prepare('SELECT estado FROM outbox_atendimento').get()).toEqual({
        estado: 'indeterminada',
      });
      inspecao.close();
      return Promise.resolve();
    });
  });

  it('recusa migração v1 quando as colunas de origem estão incompletas', async () => {
    await comBancoTeste((caminhoBanco) => {
      const banco = new DatabaseSync(caminhoBanco);
      banco.exec(`
        CREATE TABLE migrations_atendimento (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL);
        CREATE TABLE eventos_atendimento (loja_id TEXT);
        CREATE TABLE configuracoes_atendimento (loja_id TEXT);
        CREATE TABLE conversas_atendimento (loja_id TEXT);
        CREATE TABLE preferencias_atendimento (loja_id TEXT);
        CREATE TABLE processamentos_atendimento (loja_id TEXT);
        CREATE TABLE outbox_atendimento (
          idempotencia TEXT PRIMARY KEY, estado TEXT NOT NULL, mensagem_json TEXT NOT NULL
        );
        INSERT INTO migrations_atendimento (versao, aplicada_em_ms) VALUES (1, 1);
      `);
      banco.close();

      expect(() => new PersistenciaAtendimentoSqlite(caminhoBanco)).toThrow(
        'A base local de atendimento está incompleta.',
      );
      const inspecao = new DatabaseSync(caminhoBanco);
      expect(
        inspecao
          .prepare('SELECT COALESCE(MAX(versao), 0) AS versao FROM migrations_atendimento')
          .get(),
      ).toEqual({ versao: 1 });
      inspecao.close();
      return Promise.resolve();
    });
  });

  it('aplica 180 dias para mensagem, 12 meses para auditoria e preserva preferências', async () => {
    await comBancoTeste((caminhoBanco) => {
      const criadaEmMs = Date.now();
      const mensagemExpiradaEmMs = criadaEmMs - 181 * 24 * 60 * 60 * 1_000;
      const auditoriaExpiradaEmMs = criadaEmMs - 366 * 24 * 60 * 60 * 1_000;
      const inicial = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      inicial.fechar();
      const banco = new DatabaseSync(caminhoBanco);
      const inserirEvento = banco.prepare(
        `INSERT INTO eventos_atendimento
         (loja_id, correlacao, contato_id, recebida_em_ms, resultado) VALUES (?, ?, ?, ?, ?)`,
      );
      const inserirConversa = banco.prepare(
        `INSERT INTO conversas_atendimento
         (loja_id, contato_id, estado, ultima_interacao_em_ms) VALUES (?, ?, ?, ?)`,
      );
      const inserirProcessamento = banco.prepare(
        `INSERT INTO processamentos_atendimento
         (loja_id, correlacao, contato_id, motivo, criado_em_ms) VALUES (?, ?, ?, ?, ?)`,
      );
      const inserirSaida = banco.prepare(
        `INSERT INTO outbox_atendimento (
           idempotencia, loja_id, contato_id, correlacao_origem, finalidade,
           criada_em_ms, mensagem_json, estado
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'enviada')`,
      );
      for (const [sufixo, momento] of [
        ['auditoria-expirada', auditoriaExpiradaEmMs],
        ['mensagem-expirada', mensagemExpiradaEmMs],
        ['atual', criadaEmMs],
      ] as const) {
        inserirEvento.run('loja-teste', `evento-${sufixo}`, `contato-${sufixo}`, momento, 'ok');
        inserirConversa.run('loja-teste', `contato-${sufixo}`, 'encerrada', momento);
        inserirProcessamento.run(
          'loja-teste',
          `evento-${sufixo}`,
          `contato-${sufixo}`,
          'classificar_intencao',
          momento,
        );
        inserirSaida.run(
          `saida-${sufixo}`,
          'loja-teste',
          `contato-${sufixo}`,
          `evento-${sufixo}`,
          'atendimento_solicitado',
          momento,
          JSON.stringify({
            versao: 1,
            idempotencia: `saida-${sufixo}`,
            lojaId: 'loja-teste',
            contatoId: `contato-${sufixo}`,
            correlacaoOrigem: `evento-${sufixo}`,
            finalidade: 'atendimento_solicitado',
            criadaEmMs: momento,
            conteudo: { tipo: 'texto', texto: `Mensagem ${sufixo}` },
          }),
        );
      }
      banco
        .prepare(
          `INSERT INTO preferencias_atendimento
           (loja_id, contato_id, escopo, registrada_em_ms) VALUES (?, ?, ?, ?)`,
        )
        .run(
          'loja-teste',
          'contato-auditoria-expirada',
          'retencao_personalizada',
          auditoriaExpiradaEmMs,
        );
      banco.close();

      const reaberta = new PersistenciaAtendimentoSqlite(caminhoBanco);
      reaberta.fechar();
      const inspecao = new DatabaseSync(caminhoBanco);
      expect(
        inspecao.prepare('SELECT correlacao FROM eventos_atendimento ORDER BY correlacao').all(),
      ).toEqual([{ correlacao: 'evento-atual' }, { correlacao: 'evento-mensagem-expirada' }]);
      expect(
        inspecao.prepare('SELECT contato_id FROM conversas_atendimento ORDER BY contato_id').all(),
      ).toEqual([{ contato_id: 'contato-atual' }, { contato_id: 'contato-mensagem-expirada' }]);
      expect(
        inspecao
          .prepare('SELECT correlacao FROM processamentos_atendimento ORDER BY correlacao')
          .all(),
      ).toEqual([{ correlacao: 'evento-atual' }, { correlacao: 'evento-mensagem-expirada' }]);
      expect(inspecao.prepare('SELECT idempotencia FROM outbox_atendimento').all()).toEqual([
        { idempotencia: 'saida-atual' },
      ]);
      expect(inspecao.prepare('SELECT contato_id FROM preferencias_atendimento').all()).toEqual([
        { contato_id: 'contato-auditoria-expirada' },
      ]);
      expect(inspecao.prepare('SELECT loja_id FROM configuracoes_atendimento').all()).toEqual([
        { loja_id: 'loja-teste' },
      ]);
      inspecao.close();
      return Promise.resolve();
    });
  });

  it('reverte toda a retenção quando uma exclusão falha', async () => {
    await comBancoTeste((caminhoBanco) => {
      const antigaEmMs = Date.now() - 366 * 24 * 60 * 60 * 1_000;
      const inicial = new PersistenciaAtendimentoSqlite(caminhoBanco);
      inicial.fechar();
      const banco = new DatabaseSync(caminhoBanco);
      banco
        .prepare(
          `INSERT INTO eventos_atendimento
           (loja_id, correlacao, contato_id, recebida_em_ms) VALUES (?, ?, ?, ?)`,
        )
        .run('loja-teste', 'evento-antigo', 'contato-antigo', antigaEmMs);
      banco
        .prepare(
          `INSERT INTO outbox_atendimento (
             idempotencia, loja_id, contato_id, correlacao_origem, finalidade,
             criada_em_ms, mensagem_json, estado
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 'enviada')`,
        )
        .run(
          'saida-antiga',
          'loja-teste',
          'contato-antigo',
          'evento-antigo',
          'atendimento_solicitado',
          antigaEmMs,
          JSON.stringify({
            versao: 1,
            idempotencia: 'saida-antiga',
            lojaId: 'loja-teste',
            contatoId: 'contato-antigo',
            correlacaoOrigem: 'evento-antigo',
            finalidade: 'atendimento_solicitado',
            criadaEmMs: antigaEmMs,
            conteudo: { tipo: 'texto', texto: 'Mensagem antiga' },
          }),
        );
      banco.exec(`
        CREATE TRIGGER impedir_retencao
        BEFORE DELETE ON eventos_atendimento
        WHEN OLD.correlacao = 'evento-antigo'
        BEGIN
          SELECT RAISE(ABORT, 'falha simulada');
        END;
      `);
      banco.close();

      expect(() => new PersistenciaAtendimentoSqlite(caminhoBanco)).toThrow('falha simulada');
      const inspecao = new DatabaseSync(caminhoBanco);
      expect(inspecao.prepare('SELECT COUNT(*) AS total FROM eventos_atendimento').get()).toEqual({
        total: 1,
      });
      expect(inspecao.prepare('SELECT COUNT(*) AS total FROM outbox_atendimento').get()).toEqual({
        total: 1,
      });
      inspecao.close();
      return Promise.resolve();
    });
  });

  it('mantém opt-out sem bloquear novo atendimento iniciado pelo contato', async () => {
    await comBancoTeste(async (caminhoBanco) => {
      const persistencia = new PersistenciaAtendimentoSqlite(caminhoBanco, [
        { lojaId: 'loja-teste', configuracao: { menu: { nomeLoja: 'Loja de teste' } } },
      ]);
      const recebedor = criarRecebedorMensagemAtendimento(persistencia);

      await expect(
        recebedor.executar(
          criarEvento({
            conteudo: { tipo: 'texto', texto: 'PARAR' },
            correlacao: 'evento-opt-out',
          }),
        ),
      ).resolves.toEqual({ ok: true, value: 'opt_out_registrado' });
      await expect(
        recebedor.executar(criarEvento({ correlacao: 'evento-novo', recebidaEmMs: 2_000 })),
      ).resolves.toEqual({ ok: true, value: 'menu_enfileirado' });
      persistencia.fechar();
    });
  });
});
