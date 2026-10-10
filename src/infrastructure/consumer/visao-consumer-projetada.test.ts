import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import type { TabelaSchemaConsumer } from './contrato-schema-consumer';
import { ProjecaoConsumerSqlite } from './projecao-consumer-sqlite';
import { VisaoConsumerProjetada } from './visao-consumer-projetada';

let diretorio = '';

afterEach(async () => {
  if (diretorio !== '') await rm(diretorio, { force: true, recursive: true });
  diretorio = '';
});

describe('VisaoConsumerProjetada', () => {
  it('mostra principal/recados, abre perfil sem telefone e não autentica por recados', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              {
                id: 7,
                nome: 'Com principal',
                celular: null,
                telefonePrincipal: '(11) 99999-9999',
                telefoneRecados: '5511888888888',
              },
              { id: 8, nome: 'Sem telefone', celular: null },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      expect((await visao.listarClientes('loja-a')).registros).toHaveLength(2);
      expect((await visao.obterPerfilPorTelefone('loja-a', '5511999999999'))?.cliente.id).toBe(7);
      expect(await visao.obterPerfilPorTelefone('loja-a', '5511888888888')).toBeUndefined();
      expect((await visao.obterPerfilCliente('loja-a', 8))?.cliente.nome).toBe('Sem telefone');
    } finally {
      projecao.fechar();
    }
  });
  it('recusa principal compartilhado com celular de outro cliente ativo', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              ...(entrada.extracao.grupos.contatos ?? []),
              { id: 8, nome: 'Outro', telefonePrincipal: '(11) 99999-9999' },
            ],
          },
        },
      });
      expect(
        await new VisaoConsumerProjetada(projecao).obterPerfilPorTelefone(
          'loja-a',
          '5511999999999',
        ),
      ).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it('identifica apenas telefone único, separa lojas e mantém valores históricos', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        backupEmMs: Date.UTC(2026, 9, 10, 12),
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              ...(entrada.extracao.grupos.contatos ?? []),
              { id: 8, nome: 'Outro cliente', celular: '5511888888888' },
            ],
            itensPedido: [
              {
                id: 31,
                pedidoId: 21,
                produtoId: 11,
                nomeProduto: 'Banana histórica',
                quantidade: 2,
                valorUnitario: 24,
                valorTotal: 42.5,
              },
            ],
            pedidos: [
              ...(entrada.extracao.grupos.pedidos ?? []),
              { id: 22, clienteId: 8, fechadoEm: '2026-10-06T09:00:00.000Z', valorTotal: 999 },
              { id: 23, clienteId: 7, fechadoEm: null, valorTotal: 999 },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      const perfil = await visao.obterPerfilPorTelefone('loja-a', '5511999999999');
      expect(perfil?.compras).toHaveLength(1);
      expect(perfil?.compras[0]?.itens[0]).toMatchObject({
        nomeProduto: 'Banana histórica',
        valorUnitario: 24,
        valorTotal: 42.5,
      });
      expect(perfil?.snapshot.backupEm).toBe('2026-10-10T12:00:00.000Z');
      expect(await visao.obterPerfilPorTelefone('loja-b', '5511999999999')).toBeUndefined();
      expect(await visao.obterPerfilPorTelefone('loja-a', '5511999999999@lid')).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it('recusa telefone compartilhado por dois clientes ativos', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              ...(entrada.extracao.grupos.contatos ?? []),
              { id: 8, nome: 'Outro cliente', celular: '(11) 99999-9999' },
            ],
          },
        },
      });
      expect(
        await new VisaoConsumerProjetada(projecao).obterPerfilPorTelefone(
          'loja-a',
          '5511999999999',
        ),
      ).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it('entrega catálogo e perfil detalhado somente a partir do snapshot fechado', async () => {
    const projecao = await criarProjecao();
    try {
      await projecao.importar(criarEntrada());
      const visao = new VisaoConsumerProjetada(projecao);

      await expect(visao.listarProdutos('loja-a')).resolves.toMatchObject({
        registros: [{ categoria: 'Hortifruti', estoqueAtual: 12, nome: 'Banana', precoVenda: 8.5 }],
      });
      await expect(visao.obterPerfilCliente('loja-a', 7)).resolves.toMatchObject({
        cliente: { nome: 'Cliente sintético', saldoAtualContaCorrente: 10 },
        compras: [{ id: 21, itens: [{ nomeProduto: 'Banana', quantidade: 2 }], valorTotal: 42.5 }],
        movimentacoesConta: [{ saldoFinal: 10 }],
      });
    } finally {
      projecao.fechar();
    }
  });

  it('oculta clientes excluídos e produtos técnicos do catálogo operacional', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [...(entrada.extracao.grupos.contatos ?? []), { id: 8, nome: 'EXCLUIDO' }],
            produtos: [
              ...(entrada.extracao.grupos.produtos ?? []),
              { id: 12, nome: 'TRX', precoVenda: 1 },
              { id: 13, nome: 'Moeda', precoVenda: 1 },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);

      await expect(visao.listarClientes('loja-a')).resolves.toMatchObject({
        registros: [{ id: 7, nome: 'Cliente sintético' }],
      });
      await expect(visao.listarProdutos('loja-a')).resolves.toMatchObject({
        registros: [{ id: 11, nome: 'Banana' }],
      });
    } finally {
      projecao.fechar();
    }
  });
});

async function criarProjecao(): Promise<ProjecaoConsumerSqlite> {
  diretorio = await mkdtemp(join(tmpdir(), 'vhub-visao-consumer-'));
  return new ProjecaoConsumerSqlite(join(diretorio, 'consumer.sqlite'));
}

function criarEntrada(): Parameters<ProjecaoConsumerSqlite['importar']>[0] {
  const grupos = Object.fromEntries(
    CONSULTAS_GRUPOS_CONSUMER.map(({ grupo }) => [grupo, []]),
  ) as Record<string, Record<string, boolean | number | string | null>[]>;
  grupos['contatos'] = [
    { celular: '5511999999999', id: 7, nome: 'Cliente sintético', saldoAtualContaCorrente: 10 },
  ];
  grupos['categorias'] = [{ descricao: 'Hortifruti', id: 3 }];
  grupos['produtos'] = [
    { categoriaId: 3, id: 11, nome: 'Banana', precoVenda: 8.5, estoqueAtual: 12 },
  ];
  grupos['pedidos'] = [
    { clienteId: 7, fechadoEm: '2026-10-05T09:00:00.000Z', id: 21, valorTotal: 42.5 },
  ];
  grupos['itensPedido'] = [{ id: 31, pedidoId: 21, produtoId: 11, quantidade: 2 }];
  grupos['contaCorrente'] = [
    { clienteId: 7, credito: 10, id: 51, ocorridoEm: '2026-10-05T10:00:00.000Z', saldoFinal: 10 },
  ];
  return {
    checksum: 'a'.repeat(64),
    extraidoEmMs: Date.UTC(2026, 9, 5, 9),
    extracao: { grupos, schema: schema() },
    lojaId: 'loja-a',
    origem: 'teste',
  };
}

function schema(): readonly TabelaSchemaConsumer[] {
  return CONSULTAS_GRUPOS_CONSUMER.map(({ consulta }) => ({
    colunas: consulta.campos.map((campo) => campo.coluna),
    nome: consulta.tabela,
  }));
}
