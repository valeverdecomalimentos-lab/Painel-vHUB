import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  it('mantém dez compras na consulta curta e usa todo o histórico válido no comportamento', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      const pedidos = Array.from({ length: 13 }, (_, indice) => ({
        id: indice + 1,
        clienteId: 7,
        fechadoEm: `2020-01-${String(indice + 1).padStart(2, '0')}T11:00:00`,
        valorTotal: 10,
        ...(indice === 12 ? { excluidoEm: '2020-01-14T10:00:00' } : {}),
      }));
      const itens: Record<string, number | string>[] = pedidos.map((p) => ({
        id: p.id,
        pedidoId: p.id,
        produtoId: 1,
        quantidade: 1,
        valorTotal: 10,
      }));
      itens.push({
        id: 99,
        pedidoId: 1,
        produtoId: 2,
        quantidade: 1,
        valorTotal: 99,
        excluidoEm: '2020-01-14T10:00:00',
      });
      await projecao.importar({
        ...entrada,
        extracao: {
          ...entrada.extracao,
          grupos: { ...entrada.extracao.grupos, pedidos, itensPedido: itens },
        },
      });
      const perfil = await new VisaoConsumerProjetada(projecao).obterPerfilCliente('loja-a', 7);
      expect(perfil?.compras).toHaveLength(10);
      expect(perfil?.comportamento).toMatchObject({
        comprasValidas: 12,
        totalCentavos: 12000,
        ticketMedioCentavos: 1000,
      });
      expect(perfil?.comportamento?.produtos).toHaveLength(1);
      expect(perfil?.comportamento?.produtos[0]?.compras).toBe(12);
    } finally {
      projecao.fechar();
    }
  });
  it('ignora EXCLUÍDO e data de exclusão antes de escolher o cadastro ativo mais recente', async () => {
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
              { ...entrada.extracao.grupos.contatos![0]!, criadoEm: '2026-10-09T10:00:00' },
              {
                id: 120,
                nome: 'Outro cadastro antigo',
                telefonePrincipal: '5511999999999',
                criadoEm: '2020-01-01T10:00:00',
                saldoAtualContaCorrente: 999,
              },
              {
                id: 121,
                nome: 'EXCLUÍDO',
                celular: '5511999999999',
                criadoEm: '2026-10-10T08:00:00',
              },
              {
                id: 122,
                nome: 'Desativado',
                celular: '5511999999999',
                criadoEm: '2026-10-10T08:00:00',
                excluidoEm: '2026-10-10T08:30:00',
              },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      expect((await visao.obterPerfilPorTelefone('loja-a', '5511999999999'))?.cliente.id).toBe(7);
      expect((await visao.listarClientes('loja-a')).registros).toHaveLength(2);
      expect(await visao.obterPerfilCliente('loja-a', 121)).toBeUndefined();
      expect(await visao.obterPerfilPorTelefone('loja-b', '5511999999999')).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it('consulta apenas nomes públicos do catálogo com origem vigente, sem clientes, finanças ou garantia de estoque', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      const agora = Date.now();
      await projecao.importar({
        ...entrada,
        backupEmMs: agora - 1000,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            produtos: [
              ...entrada.extracao.grupos.produtos!,
              { id: 12, nome: 'Banana prata', estoqueAtual: 0 },
              { id: 13, nome: 'Bananeira' },
              { id: 14, nome: 'TRX' },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      const leitura = vi.spyOn(projecao, 'listarRegistros');
      expect(await visao.consultarNomesProdutos('loja-a', 'banana', agora)).toEqual({
        nomes: ['Banana', 'Banana prata'],
        validaAteEmMs: agora - 1000 + 48 * 3600000,
      });
      expect(leitura.mock.calls.every((c) => c[1] === 'produtos')).toBe(true);
      expect(await visao.consultarNomesProdutos('loja-a', 'TRX', agora)).toMatchObject({
        nomes: [],
      });
      expect(await visao.consultarNomesProdutos('outra-loja', 'banana', agora)).toBeUndefined();
      expect(
        await visao.consultarNomesProdutos('loja-a', 'banana', agora + 48 * 3600000),
      ).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it.each([null, Date.now() - 49 * 3600000, Date.now() + 3600000])(
    'não divulga catálogo sem data vigente %s',
    async (backupEmMs) => {
      const projecao = await criarProjecao();
      try {
        await projecao.importar({ ...criarEntrada(), backupEmMs });
        const leitura = vi.spyOn(projecao, 'listarRegistros');
        expect(
          await new VisaoConsumerProjetada(projecao).consultarNomesProdutos(
            'loja-a',
            'banana',
            Date.now(),
          ),
        ).toBeUndefined();
        expect(leitura).not.toHaveBeenCalled();
      } finally {
        projecao.fechar();
      }
    },
  );
  it('reaproveita endereço mínimo do cliente único em backup vigente, sem ler financeiro', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      const agora = Date.now();
      await projecao.importar({
        ...entrada,
        backupEmMs: agora - 1000,
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              {
                id: 7,
                nome: 'Pessoa Sintética',
                celular: '(11) 99999-9999',
                telefoneRecados: '5511888888888',
                endereco: 'Rua Exemplo',
                numero: '10',
                complemento: 'Casa',
                bairro: 'Centro',
                cidade: 'Cidade Teste',
                uf: 'SP',
              },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      const consultar = vi.spyOn(projecao, 'listarRegistros');
      expect(await visao.obterEnderecoPorTelefone('loja-a', '5511999999999', agora)).toEqual({
        endereco: 'Rua Exemplo, 10, Casa, Centro, Cidade Teste, SP',
        validaAteEmMs: agora - 1000 + 48 * 3600000,
      });
      expect(consultar.mock.calls.every((c) => c[1] === 'contatos')).toBe(true);
      for (const telefone of ['5511888888888', '987654321@lid', 'Pessoa Sintética'])
        expect(await visao.obterEnderecoPorTelefone('loja-a', telefone, agora)).toBeUndefined();
      expect(
        await visao.obterEnderecoPorTelefone('outra-loja', '5511999999999', agora),
      ).toBeUndefined();
      expect(
        await visao.obterEnderecoPorTelefone('loja-a', '5511999999999', agora + 48 * 3600000),
      ).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
  it.each([null, Date.now() - 49 * 3600000, Date.now() + 3600000])(
    'não usa endereço com data de backup inválida %s',
    async (backupEmMs) => {
      const projecao = await criarProjecao();
      try {
        const entrada = criarEntrada();
        await projecao.importar({
          ...entrada,
          backupEmMs,
          extracao: {
            ...entrada.extracao,
            grupos: {
              ...entrada.extracao.grupos,
              contatos: [
                { id: 7, nome: 'Sintética', celular: '5511999999999', endereco: 'Rua Teste, 10' },
              ],
            },
          },
        });
        expect(
          await new VisaoConsumerProjetada(projecao).obterEnderecoPorTelefone(
            'loja-a',
            '5511999999999',
            Date.now(),
          ),
        ).toBeUndefined();
      } finally {
        projecao.fechar();
      }
    },
  );
  it('seleciona o cadastro ativo mais recente para endereço e recusa empates, excluídos ou somente bairro', async () => {
    const projecao = await criarProjecao();
    try {
      const entrada = criarEntrada();
      await projecao.importar({
        ...entrada,
        backupEmMs: Date.now(),
        extracao: {
          ...entrada.extracao,
          grupos: {
            ...entrada.extracao.grupos,
            contatos: [
              {
                id: 7,
                nome: 'Primeiro',
                celular: '5511999999999',
                endereco: 'Rua Primeiro',
                criadoEm: '2026-10-10T08:00:00',
              },
              {
                id: 8,
                nome: 'Segundo',
                telefonePrincipal: '5511999999999',
                endereco: 'Rua Segundo',
                criadoEm: '2026-10-10T09:00:00',
              },
              { id: 9, nome: '**excluido**', celular: '5511888888888', endereco: 'Rua Excluído' },
              { id: 10, nome: 'Sem rua', celular: '5511777777777', bairro: 'Centro' },
            ],
          },
        },
      });
      const visao = new VisaoConsumerProjetada(projecao);
      expect(
        await visao.obterEnderecoPorTelefone('loja-a', '5511999999999', Date.now()),
      ).toMatchObject({ endereco: 'Rua Segundo' });
      for (const telefone of ['5511888888888', '5511777777777'])
        expect(
          await visao.obterEnderecoPorTelefone('loja-a', telefone, Date.now()),
        ).toBeUndefined();
    } finally {
      projecao.fechar();
    }
  });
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
      expect(
        await visao.obterNomesPorTelefones('loja-a', ['5511999999999', '5511888888888']),
      ).toEqual(new Map([['5511999999999', 'Com principal']]));
      expect(await visao.obterNomesPorTelefones('outra-loja', ['5511999999999'])).toEqual(
        new Map(),
      );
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
      expect(
        await new VisaoConsumerProjetada(projecao).obterNomesPorTelefones('loja-a', [
          '5511999999999',
        ]),
      ).toEqual(new Map());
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
