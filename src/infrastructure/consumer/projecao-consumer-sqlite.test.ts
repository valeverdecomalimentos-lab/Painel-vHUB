import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import type { TabelaSchemaConsumer } from './contrato-schema-consumer';
import type { ExtracaoConsumer } from './extrator-consumer-isolado';
import { ProjecaoConsumerSqlite } from './projecao-consumer-sqlite';

let diretorio = '';

it('migra v2 sem sidecar e mantém os registros e a data de origem fechados', async () => {
  const projecao = await criarProjecao();
  const entrada = { ...criarEntrada(), backupEmMs: Date.UTC(2026, 9, 5) };
  const anterior = await projecao.importar(entrada);
  projecao.fechar();
  const banco = new DatabaseSync(join(diretorio, 'consumer.sqlite'));
  banco.exec(`DROP TABLE complementos_contatos_consumer;
    DELETE FROM migrations_projecao_consumer WHERE versao = 3;
    INSERT OR IGNORE INTO migrations_projecao_consumer VALUES (2, 1)`);
  banco.close();
  const migrada = new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
  try {
    expect(await migrada.obterAtual(entrada.lojaId)).toEqual(anterior.snapshot);
    expect(await migrada.listarRegistros(anterior.snapshot.id, 'contatos')).toEqual(
      entrada.extracao.grupos.contatos,
    );
  } finally {
    migrada.fechar();
  }
});

it('reverte complemento parcial e recusa alteração de telefone já confirmado', async () => {
  const projecao = await criarProjecao();
  try {
    const origem = criarEntrada();
    const contatos = [...(origem.extracao.grupos.contatos ?? []), { id: 8, nome: 'Outro cliente' }];
    const entrada = {
      ...origem,
      extracao: { ...origem.extracao, grupos: { ...origem.extracao.grupos, contatos } },
    };
    const original = await projecao.importar(entrada);
    const completos = contatos.map((c) => ({
      ...c,
      telefonePrincipal: '5511999999999',
      telefoneRecados: null,
    }));
    const completar = (registros: typeof completos) =>
      projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: { ...entrada.extracao.grupos, contatos: registros },
        },
      });
    await expect(
      completar(completos.map((c, i) => (i === 1 ? { ...c, nome: 'Divergente' } : c))),
    ).rejects.toThrow('dados diferentes');
    expect(await projecao.listarRegistros(original.snapshot.id, 'contatos')).toEqual(contatos);
    await completar(completos);
    await expect(
      completar(completos.map((c) => ({ ...c, telefonePrincipal: '5511888888888' }))),
    ).rejects.toThrow('já confirmado');
    expect(
      (await projecao.listarRegistros(original.snapshot.id, 'contatos'))[0]?.['telefonePrincipal'],
    ).toBe('5511999999999');
  } finally {
    projecao.fechar();
  }
});

afterEach(async () => {
  if (diretorio !== '') await rm(diretorio, { force: true, recursive: true });
  diretorio = '';
});

describe('ProjecaoConsumerSqlite', () => {
  it('completa DATAINSERT omitido do mesmo backup sem renovar snapshot ou financeiro', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = { ...criarEntrada(), backupEmMs: Date.UTC(2026, 9, 5) };
      const antes = await projecao.importar(entrada);
      const contatos = entrada.extracao.grupos.contatos!.map((c) => ({
        ...c,
        telefonePrincipal: null,
        telefoneRecados: null,
        criadoEm: '2026-09-01T10:00:00',
      }));
      const completo = {
        ...entrada,
        extracao: { ...entrada.extracao, grupos: { ...entrada.extracao.grupos, contatos } },
      };
      expect(await projecao.importar(completo)).toMatchObject({
        idempotente: true,
        snapshot: antes.snapshot,
        contatosComplementados: 1,
      });
      expect((await projecao.listarRegistros(antes.snapshot.id, 'contatos'))[0]).toMatchObject({
        ...entrada.extracao.grupos.contatos![0],
        criadoEm: '2026-09-01T10:00:00',
      });
      await expect(
        projecao.importar({
          ...completo,
          extracao: {
            ...completo.extracao,
            grupos: {
              ...completo.extracao.grupos,
              contatos: contatos.map((c) => ({ ...c, criadoEm: '2026-09-02T10:00:00' })),
            },
          },
        }),
      ).rejects.toThrow('já confirmado');
    } finally {
      projecao.fechar();
    }
  });
  it('completa endereço depois do telefone preservando sidecar anterior e data do backup', async () => {
    const projecao = await criarProjecao();
    try {
      const origem = { ...criarEntrada(), backupEmMs: Date.UTC(2026, 9, 11) };
      const primeiro = await projecao.importar(origem);
      const telefone = (origem.extracao.grupos.contatos ?? []).map((c) => ({
        ...c,
        telefonePrincipal: '5511999999999',
        telefoneRecados: null,
      }));
      const importar = (contatos: NonNullable<typeof origem.extracao.grupos.contatos>) =>
        projecao.importar({
          ...origem,
          backupEmMs: Date.now(),
          extracao: { ...origem.extracao, grupos: { ...origem.extracao.grupos, contatos } },
        });
      await importar(telefone);
      const completos = telefone.map((c) => ({
        ...c,
        endereco: 'Rua Sintética',
        numero: '10',
        bairro: 'Centro',
      }));
      expect(await importar(completos)).toMatchObject({
        idempotente: true,
        contatosComplementados: 1,
        snapshot: primeiro.snapshot,
      });
      expect((await projecao.listarRegistros(primeiro.snapshot.id, 'contatos'))[0]).toMatchObject(
        completos[0]!,
      );
      expect(await importar(completos)).toMatchObject({ contatosComplementados: 0 });
      await expect(
        importar(completos.map((c) => ({ ...c, endereco: 'Rua Divergente' }))),
      ).rejects.toThrow('já confirmado');
      expect(
        (await projecao.listarRegistros(primeiro.snapshot.id, 'contatos'))[0]?.['endereco'],
      ).toBe('Rua Sintética');
      expect((await projecao.obterAtual(origem.lojaId))?.backupEmMs).toBe(origem.backupEmMs);
    } finally {
      projecao.fechar();
    }
  });
  it('completa telefones do mesmo backup sem alterar origem, registros base ou financeiro', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = { ...criarEntrada(), backupEmMs: Date.UTC(2026, 9, 5) };
      const original = await projecao.importar(entrada);
      const contatos = (entrada.extracao.grupos.contatos ?? []).map((c) => ({
        ...c,
        telefonePrincipal: '(11) 98888-8888',
        telefoneRecados: '(11) 97777-7777',
      }));
      const completa = {
        ...entrada,
        backupEmMs: Date.UTC(2026, 9, 10),
        extracao: { ...entrada.extracao, grupos: { ...entrada.extracao.grupos, contatos } },
      };
      const resultado = await projecao.importar(completa);
      expect(resultado).toMatchObject({
        idempotente: true,
        contatosComplementados: 1,
        snapshot: original.snapshot,
      });
      expect((await projecao.listarRegistros(original.snapshot.id, 'contatos'))[0]).toMatchObject({
        telefonePrincipal: '(11) 98888-8888',
        telefoneRecados: '(11) 97777-7777',
      });
      expect(await projecao.importar(completa)).toMatchObject({
        contatosComplementados: 0,
        snapshot: original.snapshot,
      });
      const banco = new DatabaseSync(join(diretorio, 'consumer.sqlite'), { readOnly: true });
      try {
        const base = banco
          .prepare(
            'SELECT registro_json FROM registros_consumer WHERE snapshot_id = ? AND grupo = ?',
          )
          .get(original.snapshot.id, 'contatos') as { registro_json: string };
        expect(JSON.parse(base.registro_json)).toEqual(entrada.extracao.grupos.contatos?.[0]);
      } finally {
        banco.close();
      }
    } finally {
      projecao.fechar();
    }
    const reaberta = new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
    try {
      expect((await reaberta.listarRegistros(1, 'contatos'))[0]?.['telefonePrincipal']).toBe(
        '(11) 98888-8888',
      );
    } finally {
      reaberta.fechar();
    }
  });
  it('recusa complemento com contato diferente e preserva todos os dados fechados', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      const original = await projecao.importar(entrada);
      const contatos = (entrada.extracao.grupos.contatos ?? []).map((c) => ({
        ...c,
        nome: 'Nome divergente',
        telefonePrincipal: '5511999999999',
        telefoneRecados: null,
      }));
      await expect(
        projecao.importar({
          ...entrada,
          extracao: { ...entrada.extracao, grupos: { ...entrada.extracao.grupos, contatos } },
        }),
      ).rejects.toThrow('dados diferentes');
      expect(await projecao.listarRegistros(original.snapshot.id, 'contatos')).toEqual(
        entrada.extracao.grupos.contatos,
      );
      expect(await projecao.obterAtual(entrada.lojaId)).toEqual(original.snapshot);
    } finally {
      projecao.fechar();
    }
  });
  it('persiste a data de origem e não a renova ao reimportar o mesmo checksum', async () => {
    const projecao = await criarProjecao();
    try {
      const primeiro = await projecao.importar({
        ...criarEntrada(),
        backupEmMs: Date.UTC(2026, 9, 5),
      });
      const duplicado = await projecao.importar({
        ...criarEntrada(),
        backupEmMs: Date.UTC(2026, 9, 10),
        extraidoEmMs: Date.UTC(2026, 9, 10),
      });
      expect(duplicado.idempotente).toBe(true);
      expect(duplicado.snapshot.backupEmMs).toBe(primeiro.snapshot.backupEmMs);
      expect(duplicado.snapshot.extraidoEmMs).toBe(primeiro.snapshot.extraidoEmMs);
    } finally {
      projecao.fechar();
    }
    const reaberta = new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
    try {
      expect((await reaberta.obterAtual('loja-vale-verde'))?.backupEmMs).toBe(Date.UTC(2026, 9, 5));
    } finally {
      reaberta.fechar();
    }
  });
  it('migra v1 sem apagar registros e conserva origem desconhecida em snapshots antigos', async () => {
    const projecao = await criarProjecao();
    const primeiro = await projecao.importar(criarEntrada());
    projecao.fechar();
    const antigo = new DatabaseSync(join(diretorio, 'consumer.sqlite'));
    antigo.exec(
      'ALTER TABLE snapshots_consumer DROP COLUMN backup_em_ms; DELETE FROM migrations_projecao_consumer; INSERT INTO migrations_projecao_consumer VALUES (1, 1)',
    );
    antigo.close();
    const migrada = new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
    try {
      expect(await migrada.obterAtual('loja-vale-verde')).toMatchObject({
        id: primeiro.snapshot.id,
        backupEmMs: null,
      });
      expect(await migrada.listarRegistros(primeiro.snapshot.id, 'pedidos')).toHaveLength(1);
      expect(
        (await migrada.importar({ ...criarEntrada(), backupEmMs: Date.UTC(2026, 9, 10) })).snapshot
          .backupEmMs,
      ).toBeNull();
    } finally {
      migrada.fechar();
    }
  });
  it('fecha um snapshot somente após persistir e reconciliar os doze grupos', async () => {
    const projecao = await criarProjecao();
    try {
      const resultado = await projecao.importar(criarEntrada());

      expect(resultado.idempotente).toBe(false);
      expect(resultado.snapshot.contagens).toMatchObject({
        contatos: 1,
        pedidos: 1,
        itensPedido: 1,
      });
      await expect(projecao.listarRegistros(resultado.snapshot.id, 'pedidos')).resolves.toEqual([
        { clienteId: 7, fechadoEm: '2026-10-05T09:00:00', id: 21, valorTotal: 42.5 },
      ]);
      await expect(projecao.obterAtual('loja-vale-verde')).resolves.toMatchObject({
        id: resultado.snapshot.id,
      });
    } finally {
      projecao.fechar();
    }
  });

  it('não duplica um snapshot cujo checksum já foi fechado', async () => {
    const projecao = await criarProjecao();
    try {
      const primeiro = await projecao.importar(criarEntrada());
      const segundo = await projecao.importar(criarEntrada());

      expect(segundo).toMatchObject({ idempotente: true, snapshot: { id: primeiro.snapshot.id } });
    } finally {
      projecao.fechar();
    }
  });

  it('preserva o snapshot fechado quando a nova extração tem chaves duplicadas', async () => {
    const projecao = await criarProjecao();
    try {
      const primeiro = await projecao.importar(criarEntrada());
      const invalida = criarEntrada({ checksum: 'b'.repeat(64) });
      const contatos = invalida.extracao.grupos.contatos ?? [];
      const extracaoComDuplicidade: ExtracaoConsumer = {
        ...invalida.extracao,
        grupos: {
          ...invalida.extracao.grupos,
          contatos: [...contatos, { id: 7, nome: 'Duplicado' }],
        },
      };

      await expect(
        projecao.importar({ ...invalida, extracao: extracaoComDuplicidade }),
      ).rejects.toThrow('Chave Consumer duplicada');
      await expect(projecao.obterAtual('loja-vale-verde')).resolves.toMatchObject({
        id: primeiro.snapshot.id,
      });
    } finally {
      projecao.fechar();
    }
  });
});

async function criarProjecao(): Promise<ProjecaoConsumerSqlite> {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-projecao-consumer-'));
  return new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
}

function criarEntrada(
  sobrescrita: Partial<Pick<Parameters<ProjecaoConsumerSqlite['importar']>[0], 'checksum'>> = {},
): Parameters<ProjecaoConsumerSqlite['importar']>[0] {
  return {
    checksum: 'a'.repeat(64),
    extraidoEmMs: Date.UTC(2026, 9, 5, 9),
    extracao: criarExtracao(),
    lojaId: 'loja-vale-verde',
    origem: 'drive:backup-consumer.fbconsumer',
    ...sobrescrita,
  };
}

function criarExtracao(): ExtracaoConsumer {
  const grupos = Object.fromEntries(
    CONSULTAS_GRUPOS_CONSUMER.map(({ grupo }) => [grupo, []]),
  ) as Record<string, Record<string, boolean | number | string | null>[]>;
  grupos['contatos'] = [{ celular: '5511999999999', id: 7, nome: 'Cliente sintético' }];
  grupos['produtos'] = [{ ativo: true, id: 11, nome: 'Banana', precoVenda: 8.5, estoqueAtual: 12 }];
  grupos['pedidos'] = [
    { clienteId: 7, fechadoEm: '2026-10-05T09:00:00', id: 21, valorTotal: 42.5 },
  ];
  grupos['itensPedido'] = [{ id: 31, pedidoId: 21, produtoId: 11, quantidade: 2 }];
  return {
    grupos,
    schema: CONSULTAS_GRUPOS_CONSUMER.map(({ consulta }): TabelaSchemaConsumer => ({
      colunas: consulta.campos.map((campo) => campo.coluna),
      nome: consulta.tabela,
    })),
  };
}
