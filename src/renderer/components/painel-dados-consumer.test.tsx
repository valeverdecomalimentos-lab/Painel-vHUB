import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PainelClientesConsumer } from './painel-clientes-consumer';
import { PainelProdutosConsumer } from './painel-produtos-consumer';

afterEach(() => {
  vi.restoreAllMocks();
});

const SNAPSHOT = {
  checksumAbreviado: 'a'.repeat(12),
  extraidoEm: '2026-10-05T09:00:00.000Z',
  id: 1,
  importadoEm: '2026-10-05T10:00:00.000Z',
};
const CLIENTE = {
  ativo: true,
  celular: '5511999999999',
  id: 7,
  nome: 'Cliente sintético',
  saldoAtualContaCorrente: 10,
  whatsappId: null,
};
const PERFIL = {
  cliente: CLIENTE,
  compras: [
    {
      fechadoEm: '2026-10-05T09:00:00.000Z',
      id: 21,
      itens: [{ nomeProduto: 'Banana', produtoId: 11, quantidade: 2 }],
      valorTotal: 42.5,
    },
  ],
  movimentacoesConta: [
    {
      credito: 10,
      debito: null,
      ocorridoEm: '2026-10-05T10:00:00.000Z',
      pedidoId: 21,
      saldoFinal: 10,
    },
  ],
  snapshot: SNAPSHOT,
};

describe('telefones Consumer', () => {
  it('exibe principal quando celular está vazio e abre perfil sem depender de telefone', async () => {
    const cliente = {
      ...CLIENTE,
      celular: null,
      telefonePrincipal: '(11) 98888-8888',
      telefoneRecados: '5511777777777',
    };
    vi.spyOn(window.painel.consumer, 'listarClientes').mockResolvedValue({
      ok: true,
      valor: { registros: [cliente], snapshot: SNAPSHOT },
    });
    vi.spyOn(window.painel.consumer, 'obterPerfilCliente').mockResolvedValue({
      ok: true,
      valor: { ...PERFIL, cliente },
    });
    render(<PainelClientesConsumer />);
    expect(await screen.findByText(/98888-8888/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Ver perfil' }));
    expect(await screen.findByText('Telefone principal: (11) 98888-8888')).toBeVisible();
    expect(screen.getByText(/Recados: 5511777777777/)).toHaveTextContent(
      'não autoriza consulta financeira',
    );
    expect(screen.getByText(/2× Banana/)).toBeVisible();
  });
});

describe('painéis de dados Consumer', () => {
  it('mostra estoque, preço e categoria da projeção de produtos', async () => {
    vi.spyOn(window.painel.consumer, 'listarProdutos').mockResolvedValue({
      ok: true,
      valor: {
        registros: [
          {
            ativo: true,
            categoria: 'Hortifruti',
            categoriaId: 3,
            estoqueAtual: 12,
            id: 11,
            nome: 'Banana',
            precoVenda: 8.5,
          },
        ],
        snapshot: SNAPSHOT,
      },
    });
    render(<PainelProdutosConsumer />);

    expect(await screen.findByText('Banana')).toBeVisible();
    expect(screen.getByText('Hortifruti')).toBeVisible();
    expect(screen.getByText(/8,50/)).toBeVisible();
    expect(screen.getByText('12')).toBeVisible();
  });

  it('abre o perfil com compras e conta-corrente do cliente selecionado', async () => {
    vi.spyOn(window.painel.consumer, 'listarClientes').mockResolvedValue({
      ok: true,
      valor: { registros: [CLIENTE], snapshot: SNAPSHOT },
    });
    vi.spyOn(window.painel.consumer, 'obterPerfilCliente').mockResolvedValue({
      ok: true,
      valor: PERFIL,
    });
    render(<PainelClientesConsumer />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ver perfil' }));

    expect(await screen.findByText(/2× Banana/)).toBeVisible();
    expect(screen.getByText(/Conta-corrente/)).toBeVisible();
    expect(window.painel.consumer.obterPerfilCliente).toHaveBeenCalledWith(7);
  });
});
