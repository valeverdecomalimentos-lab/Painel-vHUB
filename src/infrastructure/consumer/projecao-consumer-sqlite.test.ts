import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import type { TabelaSchemaConsumer } from './contrato-schema-consumer';
import type { ExtracaoConsumer } from './extrator-consumer-isolado';
import { ProjecaoConsumerSqlite } from './projecao-consumer-sqlite';

let diretorio = '';

afterEach(async () => {
  if (diretorio !== '') await rm(diretorio, { force: true, recursive: true });
  diretorio = '';
});

describe('ProjecaoConsumerSqlite', () => {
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
