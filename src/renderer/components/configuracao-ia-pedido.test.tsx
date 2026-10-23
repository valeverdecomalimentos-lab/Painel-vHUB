import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ConfiguracaoIaPedidoEditor } from './configuracao-ia-pedido';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';
import { diagnosticoIa } from '@contracts/diagnostico-ia';
it('consulta opções Gemini por botão, exige salvar seleção e apresenta cota sem mensagem genérica', async () => {
  vi.spyOn(window.painel.configuracaoIa, 'pedido').mockResolvedValue({
    ok: true,
    valor: { ...configuracaoIaPedidoInicial(), modelo: 'gemini-sintetico' },
  });
  const catalogo = vi
    .spyOn(window.painel.configuracaoIa, 'modelosGemini')
    .mockResolvedValue({ ok: true, valor: [{ id: 'gemini-3.5-flash-lite', nome: 'Flash-Lite' }] });
  const salvar = vi
    .spyOn(window.painel.configuracaoIa, 'salvarPedido')
    .mockImplementation((valor) => Promise.resolve({ ok: true, valor }));
  const testar = vi.spyOn(window.painel.configuracaoIa, 'testarPedido').mockResolvedValue({
    ok: true,
    valor: { disponivel: false, diagnostico: diagnosticoIa('COTA_EXCEDIDA') },
  });
  render(<ConfiguracaoIaPedidoEditor />);
  await waitFor(() => {
    expect(screen.getByLabelText('Modelo Gemini')).toBeEnabled();
  });
  expect(catalogo).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Atualizar modelos Gemini' }));
  expect(
    await screen.findByRole('option', { name: 'Flash-Lite (gemini-3.5-flash-lite)' }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Modelo Gemini'), {
    target: { value: 'gemini-3.5-flash-lite' },
  });
  const botaoTeste = screen.getByRole('button', { name: 'Testar IA com pedido sintético' });
  expect(botaoTeste).toBeDisabled();
  expect(testar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar configuração do atendimento IA' }));
  await waitFor(() => {
    expect(botaoTeste).toBeEnabled();
  });
  expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ modelo: 'gemini-3.5-flash-lite' }));
  fireEvent.click(botaoTeste);
  expect(await screen.findByText(/Cota ou limite de requisições/)).toBeInTheDocument();
});
it('explica que a orientação da IA é interna e não é uma mensagem automática ao cliente', async () => {
  render(<ConfiguracaoIaPedidoEditor />);
  expect(await screen.findByLabelText('Orientação da IA para o atendimento')).toBeVisible();
  expect(screen.getByText(/Texto interno para orientar a IA/)).toBeVisible();
  expect(screen.getByPlaceholderText(/ofereça suco natural ou refrigerante/)).toBeVisible();
});
it('identificador manual permanece editável e não permite salvar credencial como modelo', async () => {
  const salvar = vi.spyOn(window.painel.configuracaoIa, 'salvarPedido');
  render(<ConfiguracaoIaPedidoEditor />);
  await waitFor(() => {
    expect(screen.getByLabelText('Modelo Gemini')).toBeEnabled();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Informar identificador manualmente' }));
  fireEvent.change(screen.getByLabelText('Modelo da sua conta'), { target: { value: 'g' } });
  expect(screen.getByLabelText('Modelo da sua conta')).toHaveValue('g');
  fireEvent.change(screen.getByLabelText('Modelo da sua conta'), {
    target: { value: 'AQ.chave-sintetica' },
  });
  expect(screen.getByLabelText('Modelo da sua conta')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Salvar configuração do atendimento IA' }));
  expect(await screen.findByText(/Configuração inválida ou indisponível/)).toBeInTheDocument();
  expect(salvar).not.toHaveBeenCalled();
});
it('permite configurar IA local sem editar chave Gemini', async () => {
  const salvar = vi
    .spyOn(window.painel.configuracaoIa, 'salvarPedido')
    .mockImplementation((valor) => Promise.resolve({ ok: true, valor }));
  const chave = vi.spyOn(window.painel.configuracaoIa, 'salvar');
  render(<ConfiguracaoIaPedidoEditor />);
  await waitFor(() => {
    expect(screen.getByLabelText('Provedor')).toBeEnabled();
  });
  fireEvent.change(screen.getByLabelText('Provedor'), { target: { value: 'local' } });
  fireEvent.change(screen.getByLabelText('Servidor de IA local'), {
    target: { value: 'http://localhost:1234/v1' },
  });
  fireEvent.change(screen.getByLabelText('Modelo da sua conta'), {
    target: { value: 'modelo:7b' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar configuração do atendimento IA' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        provedor: 'local',
        endpointLocal: 'http://127.0.0.1:1234/v1',
        modelo: 'modelo:7b',
      }),
    );
  });
  expect(chave).not.toHaveBeenCalled();
});
it('salva contexto, modelo e teto por loja sem enviar mensagem', async () => {
  vi.spyOn(window.painel.configuracaoIa, 'pedido').mockResolvedValue({
    ok: true,
    valor: configuracaoIaPedidoInicial(),
  });
  const salvar = vi
    .spyOn(window.painel.configuracaoIa, 'salvarPedido')
    .mockImplementation((valor) => Promise.resolve({ ok: true, valor }));
  const whatsapp = vi.spyOn(window.painel.whatsapp, 'enviarTeste');
  render(<ConfiguracaoIaPedidoEditor />);
  await waitFor(() => {
    expect(screen.getByLabelText('Modelo Gemini')).toBeEnabled();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Informar identificador manualmente' }));
  fireEvent.change(screen.getByLabelText('Modelo da sua conta'), {
    target: { value: 'gemini-sintetico' },
  });
  fireEvent.change(screen.getByLabelText('Orientação da IA para o atendimento'), {
    target: { value: 'QT significa quentinha.' },
  });
  fireEvent.change(screen.getByLabelText('Chamadas máximas por dia nesta instalação'), {
    target: { value: '40' },
  });
  fireEvent.click(screen.getByLabelText('Usar IA nos pedidos'));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar configuração do atendimento IA' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        habilitada: true,
        modelo: 'gemini-sintetico',
        contextoLoja: 'QT significa quentinha.',
        maxConsultasDia: 40,
      }),
    );
  });
  expect(whatsapp).not.toHaveBeenCalled();
});
it('informa fallback quando teste não confirma serviço', async () => {
  vi.spyOn(window.painel.configuracaoIa, 'pedido').mockResolvedValue({
    ok: true,
    valor: { ...configuracaoIaPedidoInicial(), modelo: 'gemini-sintetico' },
  });
  vi.spyOn(window.painel.configuracaoIa, 'testarPedido').mockResolvedValue({
    ok: true,
    valor: { disponivel: false },
  });
  render(<ConfiguracaoIaPedidoEditor />);
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Testar IA com pedido sintético' })).toBeEnabled();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Testar IA com pedido sintético' }));
  expect(await screen.findByText(/IA indisponível ou resposta inválida/)).toBeInTheDocument();
});
