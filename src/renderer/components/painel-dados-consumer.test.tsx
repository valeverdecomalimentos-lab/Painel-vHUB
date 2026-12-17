import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PainelClientesConsumer } from './painel-clientes-consumer';
import { PainelProdutosConsumer } from './painel-produtos-consumer';

afterEach(() => {
  vi.restoreAllMocks();
});

const SNAPSHOT = {
  backupEm: '2026-10-05T08:00:00.000Z',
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
it('prioriza celular válido e abre endereço e histórico em janela de perfil', async () => {
  vi.spyOn(window.painel.consumer, 'listarClientes').mockResolvedValue({
    ok: true,
    valor: {
      registros: [{ ...CLIENTE, id: 8, nome: 'A sem contato', celular: '123' }, CLIENTE],
      snapshot: SNAPSHOT,
    },
  });
  vi.spyOn(window.painel.consumer, 'obterPerfilCliente').mockResolvedValue({
    ok: true,
    valor: { ...PERFIL, cliente: { ...CLIENTE, endereco: 'Rua Sintética, 10' } },
  });
  render(<PainelClientesConsumer />);
  const lista = await screen.findByRole('list', { name: 'Lista de clientes' });
  expect(within(lista).getAllByRole('listitem')[0]).toHaveTextContent(CLIENTE.nome);
  const primeiro = within(lista).getAllByRole('button', { name: 'Ver perfil' })[0];
  if (!primeiro) throw new Error('Cliente com celular válido não apareceu.');
  fireEvent.click(primeiro);
  const janela = await screen.findByRole('dialog', { name: 'Perfil completo do cliente' });
  expect(await within(janela).findByText('Endereço: Rua Sintética, 10')).toBeVisible();
  expect(within(janela).getByRole('heading', { name: 'Últimas compras' })).toBeVisible();
  fireEvent.click(
    within(janela).getByRole('button', { name: 'Fechar Perfil completo do cliente' }),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each(['sucesso', 'erro'] as const)(
  'mantém perfil e destaque da última seleção diante de %s atrasado',
  async (respostaAntiga) => {
    const segunda = { ...CLIENTE, id: 8, nome: 'Outra cliente sintética' };
    type Resposta = Awaited<ReturnType<typeof window.painel.consumer.obterPerfilCliente>>;
    let responderAntiga: (resposta: Resposta) => void = () => {
      throw new Error('Promise de teste não inicializada.');
    };
    const antiga = new Promise<Resposta>((resolver) => {
      responderAntiga = resolver;
    });
    vi.spyOn(window.painel.consumer, 'listarClientes').mockResolvedValue({
      ok: true,
      valor: { registros: [CLIENTE, segunda], snapshot: SNAPSHOT },
    });
    vi.spyOn(window.painel.consumer, 'obterPerfilCliente')
      .mockReturnValueOnce(antiga)
      .mockResolvedValueOnce({ ok: true, valor: { ...PERFIL, cliente: segunda } });
    render(<PainelClientesConsumer />);
    const botoes = await screen.findAllByRole('button', { name: 'Ver perfil' });
    const [primeiro, segundo] = botoes;
    if (!primeiro || !segundo) throw new Error('Clientes sintéticos não carregaram.');
    fireEvent.click(primeiro);
    fireEvent.click(segundo);
    const perfil = await screen.findByRole('complementary', { name: 'Perfil do cliente' });
    expect(within(perfil).getByRole('heading', { name: segunda.nome })).toBeVisible();
    await act(async () => {
      if (respostaAntiga === 'sucesso') responderAntiga({ ok: true, valor: PERFIL });
      else responderAntiga({ ok: false, erro: { codigo: 'falha', mensagem: 'Resposta antiga' } });
      await antiga;
    });
    expect(botoes[0]).toHaveAttribute('aria-pressed', 'false');
    expect(botoes[1]).toHaveAttribute('aria-pressed', 'true');
    expect(within(perfil).getByRole('heading', { name: segunda.nome })).toBeVisible();
    expect(screen.getByText('Perfil aberto')).toBeVisible();
    expect(
      within(perfil).getByRole('heading', { name: 'Contato e saldo registrado' }),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  },
);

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
    expect(screen.getByText('Código de cadastro #11')).toBeVisible();
    expect(screen.getByText(/backup de 05\/10\/2026/)).toBeVisible();
    expect(screen.getByText(/não são consultas ao vivo/)).toBeVisible();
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
    expect(screen.getByText(/não são consultas ao vivo ao Consumer/)).toBeVisible();
    expect(window.painel.consumer.obterPerfilCliente).toHaveBeenCalledWith(7);
  });
});
