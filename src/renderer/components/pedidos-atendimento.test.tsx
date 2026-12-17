import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PedidosAtendimento } from './pedidos-atendimento';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import { EditorPedidoHumano } from './editor-pedido-humano';
import { PreviaComanda } from './previa-comanda';
const item: PedidoAtendimentoOperacional = {
  contatoId: '11999999999',
  pedido: {
    id: 'p',
    revisao: 5,
    dataCardapio: '2026-10-11',
    etapa: 'confirmacao',
    estado: 'aguardando_revisao',
    modalidade: 'retirada',
    endereco: '',
    formaPagamento: 'pix',
    observacoes: '',
    atualizadoEmMs: 1,
    itens: [
      {
        prato: {
          id: 'b',
          nome: 'Bisteca',
          publicado: true,
          acompanhamentos: ['Arroz', 'Feijão'],
          incluiGuarnicao: true,
          opcoesGuarnicao: ['Aipim'],
          opcoesSalada: ['Verde'],
        },
        quantidade: 2,
        formato: 'QT',
        guarnicao: 'Aipim',
        salada: 'Verde',
        observacoes: 'feijão separado',
      },
    ],
  },
};
it('separa comanda da impressora local da publicação manual no Consumer', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({
    ok: true,
    valor: [{ ...item, pedido: { ...item.pedido, estado: 'aprovado', producaoEmMs: 10 } }],
  });
  render(<PedidosAtendimento />);

  expect(
    await screen.findByText('Em produção · comanda na fila da impressora local'),
  ).toBeVisible();
  expect(await screen.findByText(/Consumer: pedido ainda não publicado/)).toBeVisible();
  expect(
    screen.getByText(/Retirada na loja ainda não pode ser publicada no Consumer/),
  ).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Conferir códigos e valores' }),
  ).not.toBeInTheDocument();
});

it('mostra falha na consulta do estado e permite consultar novamente', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [item] });
  vi.spyOn(window.painel.consumer, 'estadoPedido')
    .mockResolvedValueOnce({
      ok: false,
      erro: { codigo: 'CONSULTA_INDISPONIVEL', mensagem: 'Consulta indisponível.' },
    })
    .mockResolvedValueOnce({ ok: true, valor: null });
  render(<PedidosAtendimento />);
  expect(await screen.findByText('Consulta indisponível.')).toBeVisible();
  expect(screen.getByText('Estado da publicação Consumer não confirmado')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar estado da publicação' }));
  expect(await screen.findByText('Consumer: pedido ainda não publicado')).toBeVisible();
});

it('confere valores antes de disponibilizar o pedido e mostra a leitura pendente', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({
    ok: true,
    valor: [
      {
        ...item,
        pedido: {
          ...item.pedido,
          estado: 'aprovado',
          setor: 'restaurante',
          modalidade: 'entrega',
          endereco: 'Rua Teste, 43, Centro, Cabo Frio, RJ, 28925-680',
        },
      },
    ],
  });
  const { preparar, publicar } = configurarPublicacaoConsumer();
  render(<PedidosAtendimento />);
  fireEvent.change(await screen.findByLabelText('Taxa de entrega confirmada (R$)'), {
    target: { value: '5.00' },
  });
  fireEvent.change(screen.getByLabelText('Previsão de entrega confirmada'), {
    target: { value: '2026-12-12T15:00' },
  });
  fireEvent.change(screen.getByLabelText('Forma de pagamento confirmada'), {
    target: { value: 'PIX' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Conferir códigos e valores' }));
  expect(await screen.findByText(/Produtos R\$\s*49,80/)).toBeVisible();
  expect(preparar).toHaveBeenCalledOnce();
  expect(publicar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar envio para o Consumer' }));
  expect(await screen.findByText(/leitura pendente/)).toBeVisible();
  expect(publicar).toHaveBeenCalledOnce();
});

function configurarPublicacaoConsumer() {
  vi.spyOn(window.painel.consumer, 'estadoCatalogo').mockResolvedValue({
    ok: true,
    valor: {
      quantidadeProdutos: 1,
      importadoEm: '2026-12-12T12:00:00.000Z',
      sha256: 'a'.repeat(64),
    },
  });
  const preparar = vi.spyOn(window.painel.consumer, 'prepararPedido').mockResolvedValue({
    ok: true,
    valor: {
      catalogoSha256: 'a'.repeat(64),
      pedidoId: 'p',
      revisao: 5,
      cliente: 'Cliente Teste',
      endereco: 'Rua Teste, 43, Centro, Cabo Frio, RJ, 28925-680',
      produtos: [{ codigo: '401', nome: 'QT Bisteca', quantidade: 2, precoUnitarioCentavos: 2490 }],
      subtotalCentavos: 4980,
      taxaEntregaCentavos: 500,
      totalCentavos: 5480,
      metodoPagamento: 'PIX',
    },
  });
  const publicar = vi.spyOn(window.painel.consumer, 'publicarPedido').mockResolvedValue({
    ok: true,
    valor: {
      pedidoExternoId: '00000000-0000-4000-8000-000000000001',
      eventoId: '00000000-0000-4000-8000-000000000002',
      oferecidoEmMs: Date.now(),
    },
  });
  return { preparar, publicar };
}

it('abre somente cozinha e deixa rascunhos disponíveis por escolha explícita', async () => {
  const listar = vi.spyOn(window.painel.pedidos, 'listar').mockImplementation((consulta) =>
    Promise.resolve({
      ok: true,
      valor:
        consulta?.grupo === 'rascunhos'
          ? [{ ...item, pedido: { ...item.pedido, estado: 'rascunho' as const, modalidade: null } }]
          : [],
    }),
  );
  render(<PedidosAtendimento />);
  expect(await screen.findByText('Nenhum pedido pronto para cozinha.')).toBeVisible();
  expect(listar).toHaveBeenCalledWith({ grupo: 'cozinha' });
  fireEvent.click(screen.getByRole('button', { name: 'Rascunhos' }));
  expect(await screen.findByText('Em montagem')).toBeVisible();
  expect(listar).toHaveBeenLastCalledWith({ grupo: 'rascunhos' });
  expect(screen.getByRole('button', { name: 'Imprimir rascunho para cozinha' })).toBeEnabled();
});
it('conferência exige aprovação antes de imprimir o caso com dúvida', async () => {
  const recebido = { ...item, pedido: { ...item.pedido, recebidoNaPrevia: true as const } };
  const listar = vi.spyOn(window.painel.pedidos, 'listar');
  listar.mockResolvedValue({ ok: true, valor: [recebido] });
  render(<PedidosAtendimento />);
  await screen.findByText('feijão separado');
  fireEvent.click(screen.getByRole('button', { name: 'Conferência' }));
  expect(await screen.findByRole('button', { name: 'Aprovar pedido para cozinha' })).toBeVisible();
  expect(listar).toHaveBeenLastCalledWith({ grupo: 'conferencia' });
  expect(screen.getByText('Conferência obrigatória')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Imprimir comanda' })).not.toBeInTheDocument();
});

it('pedido recebido imprime diretamente e mantém conferência obrigatória para restrições', async () => {
  const recebido = { ...item, pedido: { ...item.pedido, recebidoNaPrevia: true as const } };
  const listar = vi
    .spyOn(window.painel.pedidos, 'listar')
    .mockResolvedValue({ ok: true, valor: [recebido] });
  const imprimir = vi.spyOn(window.painel.pedidos, 'imprimir');
  const { unmount } = render(<PedidosAtendimento />);
  expect(await screen.findByText('feijão separado')).toBeVisible();
  expect(listar).toHaveBeenCalledWith({ grupo: 'cozinha' });
  expect(screen.queryByText('Linha do tempo do pedido')).not.toBeInTheDocument();
  expect(screen.getByText('Mais ações').closest('details')).not.toHaveAttribute('open');
  fireEvent.click(await screen.findByRole('button', { name: 'Imprimir comanda' }));
  await waitFor(() => {
    expect(imprimir).toHaveBeenCalledWith({ id: 'p', revisao: 5, acao: 'recebido' });
  });
  expect(
    screen.queryByRole('button', { name: 'Aprovar pedido para cozinha' }),
  ).not.toBeInTheDocument();
  unmount();
  listar.mockResolvedValue({
    ok: true,
    valor: [{ ...recebido, pedido: { ...recebido.pedido, requerAtendente: true } }],
  });
  render(<PedidosAtendimento />);
  expect(await screen.findByText('Conferência obrigatória')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Imprimir comanda' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Aprovar pedido para cozinha' })).toBeVisible();
});
it.each(['rascunho', 'aguardando_revisao', 'aprovado', 'cancelado', 'concluido'] as const)(
  'distingue cartão %s com situação escrita e observação destacada',
  async (situacao) => {
    const pedido = {
      ...item,
      ...(situacao === 'concluido' ? { concluidoEmMs: 10 } : {}),
      pedido: { ...item.pedido, estado: situacao === 'concluido' ? 'aprovado' : situacao },
    };
    vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [pedido] });
    render(<PedidosAtendimento />);
    const observacao = await screen.findByText('feijão separado');
    expect(observacao.closest('.observacao-destacada')).toBeInTheDocument();
    const cartao = observacao.closest('article');
    expect(cartao).toHaveAttribute('data-situacao', situacao);
    expect(cartao?.querySelector('.selo-pedido')).toHaveTextContent(
      {
        rascunho: 'Em montagem',
        aguardando_revisao: 'Aguardando revisão da loja',
        aprovado: 'Aprovado pela loja',
        cancelado: 'Cancelado',
        concluido: 'Concluído',
      }[situacao],
    );
  },
);
it('imprime rascunho com pendências por ação direta, sem liberar ou pausar atendimento', async () => {
  const parcial = {
    ...item,
    pedido: { ...item.pedido, estado: 'rascunho' as const, modalidade: null, formaPagamento: null },
  };
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [parcial] });
  const revisar = vi.spyOn(window.painel.pedidos, 'revisar');
  const imprimir = vi
    .spyOn(window.painel.pedidos, 'imprimir')
    .mockResolvedValue({ ok: true, valor: { estado: 'cancelada' } });
  render(<PedidosAtendimento />);
  fireEvent.click(await screen.findByRole('button', { name: 'Imprimir rascunho para cozinha' }));
  expect(await screen.findByText('Impressão cancelada.')).toBeInTheDocument();
  expect(imprimir).toHaveBeenCalledWith({ id: 'p', revisao: 5, acao: 'rascunho' });
  expect(revisar).not.toHaveBeenCalled();
});
it('prévia usa documento salvo em frame sandboxado e não imprime', async () => {
  const html = '<!doctype html><html><body>Comanda sintética</body></html>';
  vi.spyOn(window.painel.pedidos, 'previa').mockResolvedValue({
    ok: true,
    valor: { html, formato: '80mm' },
  });
  const imprimir = vi.spyOn(window.painel.pedidos, 'imprimir');
  render(<PreviaComanda id="p" revisao={6} />);
  fireEvent.click(screen.getByRole('button', { name: 'Visualizar comanda antes de imprimir' }));
  const frame = await screen.findByTitle('Comanda para cozinha');
  expect(frame).toHaveAttribute('sandbox', '');
  expect(frame).toHaveAttribute('srcdoc', html);
  expect(window.painel.pedidos.previa).toHaveBeenCalledWith({ id: 'p', revisao: 6 });
  expect(imprimir).not.toHaveBeenCalled();
});
it('aprova e imprime por ações diretas separadas, exibindo observações', async () => {
  const aprovado = { ...item, pedido: { ...item.pedido, estado: 'aprovado' as const, revisao: 6 } };
  vi.spyOn(window.painel.pedidos, 'listar')
    .mockResolvedValueOnce({ ok: true, valor: [item] })
    .mockResolvedValue({ ok: true, valor: [aprovado] });
  const revisar = vi
    .spyOn(window.painel.pedidos, 'revisar')
    .mockResolvedValue({ ok: true, valor: aprovado });
  const imprimir = vi
    .spyOn(window.painel.pedidos, 'imprimir')
    .mockResolvedValue({ ok: true, valor: { estado: 'cancelada' } });
  render(<PedidosAtendimento />);
  const aprovar = await screen.findByRole('button', { name: 'Aprovar pedido para cozinha' });
  expect(aprovar).toBeEnabled();
  expect(screen.getByText('feijão separado')).toBeInTheDocument();
  fireEvent.click(aprovar);
  const imprimirBotao = await screen.findByRole('button', { name: 'Imprimir comanda' });
  expect(imprimirBotao).toBeEnabled();
  expect(revisar).toHaveBeenCalledWith({ id: 'p', revisao: 5, acao: 'aprovar' });
  expect(imprimir).not.toHaveBeenCalled();
  fireEvent.click(imprimirBotao);
  expect(await screen.findByText('Impressão cancelada.')).toBeInTheDocument();
  expect(imprimir).toHaveBeenCalledWith({ id: 'p', revisao: 6, acao: 'aprovado' });
});
it('seleciona pela versão do prato, sem substituir silenciosamente snapshot de mesmo id', async () => {
  const antigo = item.pedido.itens[0]?.prato;
  if (!antigo) throw new Error('Fixture sem prato.');
  const novo = { ...antigo, nome: 'Frango', opcoesGuarnicao: ['Purê'], opcoesSalada: ['Mista'] };
  vi.spyOn(window.painel.atendimento, 'configuracao').mockResolvedValue({
    ok: true,
    valor: {
      nomeLoja: 'Sintética',
      configurada: true,
      cardapioTexto: '',
      publicacaoCardapio: { data: '2026-10-11', opcoesPedidos: '', pratos: [novo] },
    },
  });
  const editar = vi
    .spyOn(window.painel.pedidos, 'editar')
    .mockResolvedValue({ ok: true, valor: item });
  render(
    <EditorPedidoHumano item={item} aoCancelar={vi.fn()} aoSalvar={() => Promise.resolve()} />,
  );
  await screen.findByRole('option', { name: 'Frango' });
  const selecao = screen.getByLabelText('Prato da refeição 1');
  expect(selecao).toHaveValue(JSON.stringify(antigo));
  expect(
    screen.getByRole('option', { name: 'Bisteca — versão anterior do pedido' }),
  ).toBeInTheDocument();
  fireEvent.change(selecao, { target: { value: JSON.stringify(novo) } });
  fireEvent.change(screen.getByLabelText('Guarnição da refeição 1'), { target: { value: 'Purê' } });
  fireEvent.change(screen.getByLabelText('Salada da refeição 1'), { target: { value: 'Mista' } });
  fireEvent.change(screen.getByLabelText('Motivo da alteração'), {
    target: { value: 'Cliente escolheu prato atual' },
  });
  fireEvent.click(
    screen.getByLabelText('Conferi estas alterações com o cliente e assumo o atendimento humano.'),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações e revisar' }));
  await waitFor(() => {
    expect(editar).toHaveBeenCalledTimes(1);
  });
  expect(editar.mock.calls[0]?.[0].alteracoes.itens[0]?.prato).toEqual(novo);
});
it('nova revisão aprovada invalida confirmação de conclusão antiga', async () => {
  const aprovado = { ...item, pedido: { ...item.pedido, estado: 'aprovado' as const } };
  vi.spyOn(window.painel.pedidos, 'listar')
    .mockResolvedValueOnce({ ok: true, valor: [aprovado] })
    .mockResolvedValue({
      ok: true,
      valor: [{ ...aprovado, pedido: { ...aprovado.pedido, revisao: 6 } }],
    });
  render(<PedidosAtendimento />);
  fireEvent.click(await screen.findByText('Mais ações'));
  fireEvent.click(await screen.findByRole('button', { name: 'Concluir pedido' }));
  expect(screen.getByRole('button', { name: 'Confirmar conclusão do pedido' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar pedidos' }));
  await waitFor(() => {
    expect(
      screen.queryByRole('button', { name: 'Confirmar conclusão do pedido' }),
    ).not.toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Concluir pedido' }));
  expect(screen.getByRole('button', { name: 'Confirmar conclusão do pedido' })).toBeEnabled();
});
it('revisão desatualizada mantém mensagem de erro e não imprime', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [item] });
  vi.spyOn(window.painel.pedidos, 'revisar').mockResolvedValue({
    ok: false,
    erro: { codigo: 'STALE', mensagem: 'Atualize o pedido.' },
  });
  const imprimir = vi.spyOn(window.painel.pedidos, 'imprimir');
  render(<PedidosAtendimento />);
  await screen.findByRole('button', { name: 'Aprovar pedido para cozinha' });
  fireEvent.click(screen.getByRole('button', { name: 'Aprovar pedido para cozinha' }));
  await waitFor(() => {
    expect(screen.getByText('Atualize o pedido.')).toBeInTheDocument();
  });
  expect(imprimir).not.toHaveBeenCalled();
});
it('identifica por nome e telefone, sem expor LID como pessoa', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({
    ok: true,
    valor: [
      {
        ...item,
        contatoId: '987654321@lid',
        identidade: { nome: 'Pessoa Sintética', telefone: '5511999999999' },
      },
    ],
  });
  render(<PedidosAtendimento />);
  expect(await screen.findByText('Cliente: Pessoa Sintética')).toBeVisible();
  expect(screen.getByText('WhatsApp: 5511999999999')).toBeVisible();
  expect(screen.queryByText(/987654321/)).not.toBeInTheDocument();
});
it('conclui só após confirmação e move para aba própria sem apagar ou imprimir', async () => {
  let concluido = false;
  const aprovado = { ...item, pedido: { ...item.pedido, estado: 'aprovado' as const } };
  vi.spyOn(window.painel.pedidos, 'listar').mockImplementation((consulta) =>
    Promise.resolve({
      ok: true,
      valor:
        consulta?.grupo === 'concluidos'
          ? concluido
            ? [{ ...aprovado, concluidoEmMs: 1000 }]
            : []
          : concluido
            ? []
            : [aprovado],
    }),
  );
  const revisar = vi.spyOn(window.painel.pedidos, 'revisar').mockImplementation(() => {
    concluido = true;
    return Promise.resolve({ ok: true, valor: { ...aprovado, concluidoEmMs: 1000 } });
  });
  const imprimir = vi.spyOn(window.painel.pedidos, 'imprimir');
  render(<PedidosAtendimento />);
  fireEvent.click(await screen.findByText('Mais ações'));
  fireEvent.click(await screen.findByRole('button', { name: 'Concluir pedido' }));
  const confirmar = screen.getByRole('button', { name: 'Confirmar conclusão do pedido' });
  expect(confirmar).toBeEnabled();
  fireEvent.click(confirmar);
  expect(await screen.findByText('Nenhum pedido pronto para cozinha.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Histórico' }));
  expect(await screen.findByText('Concluído', { exact: true })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Editar pedido' })).not.toBeInTheDocument();
  expect(revisar).toHaveBeenCalledWith({ id: 'p', revisao: 5, acao: 'concluir' });
  expect(imprimir).not.toHaveBeenCalled();
});
it('edita escolhas, quantidade e observação só com motivo e confirmação, preservando revisão', async () => {
  vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [item] });
  const editar = vi
    .spyOn(window.painel.pedidos, 'editar')
    .mockResolvedValue({ ok: true, valor: item });
  render(<PedidosAtendimento />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar pedido' }));
  fireEvent.change(screen.getByLabelText('Quantidade da refeição 1'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Observações da refeição 1'), {
    target: { value: 'sem feijão' },
  });
  const salvar = screen.getByRole('button', { name: 'Salvar alterações e revisar' });
  expect(salvar).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo da alteração'), {
    target: { value: 'Cliente solicitou' },
  });
  fireEvent.click(
    screen.getByLabelText('Conferi estas alterações com o cliente e assumo o atendimento humano.'),
  );
  fireEvent.click(salvar);
  await waitFor(() => {
    expect(editar).toHaveBeenCalledTimes(1);
  });
  const entrada = editar.mock.calls[0]?.[0];
  expect(entrada).toMatchObject({
    id: 'p',
    revisao: 5,
    confirmado: true,
    motivo: 'Cliente solicitou',
  });
  expect(entrada?.alteracoes.itens[0]).toMatchObject({ quantidade: 3, observacoes: 'sem feijão' });
});

it.each(['cancelar', 'concluir'] as const)(
  'confirma %s sem checkbox nem retomada automática do bot',
  async (acao) => {
    const suspenso = {
      ...item,
      conversaSuspensa: { ultimaInteracaoEmMs: 123 },
      pedido: {
        ...item.pedido,
        estado: acao === 'concluir' ? ('aprovado' as const) : ('aguardando_revisao' as const),
      },
    };
    vi.spyOn(window.painel.pedidos, 'listar').mockResolvedValue({ ok: true, valor: [suspenso] });
    const revisar = vi.spyOn(window.painel.pedidos, 'revisar').mockResolvedValue({
      ok: false,
      erro: { codigo: 'STALE', mensagem: 'Atualize o pedido e a conversa.' },
    });
    const retomar = vi.spyOn(window.painel.atendimento, 'retomarBot');
    const imprimir = vi.spyOn(window.painel.pedidos, 'imprimir');
    render(<PedidosAtendimento />);
    fireEvent.click(await screen.findByText('Mais ações'));
    fireEvent.click(
      await screen.findByRole('button', {
        name: acao === 'concluir' ? 'Concluir pedido' : 'Cancelar rascunho',
      }),
    );
    const confirmar = screen.getByRole('button', {
      name:
        acao === 'concluir' ? 'Confirmar conclusão do pedido' : 'Confirmar cancelamento do pedido',
    });
    expect(confirmar).toBeEnabled();
    fireEvent.click(confirmar);
    expect(await screen.findByText('Atualize o pedido e a conversa.')).toBeVisible();
    expect(revisar).toHaveBeenCalledOnce();
    expect(revisar).toHaveBeenCalledWith({
      id: 'p',
      revisao: 5,
      acao,
    });
    expect(retomar).not.toHaveBeenCalled();
    expect(imprimir).not.toHaveBeenCalled();
  },
);

it('atualização fecha o diálogo de cancelamento sem mostrar checkboxes de encerramento', async () => {
  const suspenso = { ...item, conversaSuspensa: { ultimaInteracaoEmMs: 123 } };
  vi.spyOn(window.painel.pedidos, 'listar')
    .mockResolvedValueOnce({ ok: true, valor: [suspenso] })
    .mockResolvedValue({
      ok: true,
      valor: [{ ...suspenso, conversaSuspensa: { ultimaInteracaoEmMs: 456 } }],
    });
  render(<PedidosAtendimento />);
  fireEvent.click(await screen.findByText('Mais ações'));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar rascunho' }));
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar pedidos' }));
  await waitFor(() => {
    expect(
      screen.queryByRole('button', { name: 'Confirmar cancelamento do pedido' }),
    ).not.toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar rascunho' }));
  expect(screen.getByRole('button', { name: 'Confirmar cancelamento do pedido' })).toBeEnabled();
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
});
