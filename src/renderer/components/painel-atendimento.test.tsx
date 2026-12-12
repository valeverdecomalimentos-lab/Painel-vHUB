import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PainelAtendimento } from './painel-atendimento';

afterEach(() => {
  vi.restoreAllMocks();
});

async function prepararEnvio() {
  const status = await window.painel.whatsapp.status();
  vi.spyOn(window.painel.whatsapp, 'status').mockResolvedValue({ ...status, estado: 'pronto' });
  render(<PainelAtendimento />);
  await screen.findByText('Estado: conectado');
  fireEvent.change(screen.getByLabelText('Telefone com DDD e país'), {
    target: { value: '5511999999999' },
  });
  fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Teste autorizado' } });
  return screen.getByRole('checkbox');
}

describe('conexão por QR do WhatsApp', () => {
  it('mostra falha de conexão junto ao QR sem revelar o erro interno', async () => {
    vi.spyOn(window.painel.whatsapp, 'iniciar').mockResolvedValue({
      ok: false,
      erro: { codigo: 'FALHA_INICIALIZACAO', mensagem: 'Confira Chrome ou Edge.' },
    });
    render(<PainelAtendimento />);

    fireEvent.click(await screen.findByRole('button', { name: 'Gerar QR Code e conectar' }));

    const aviso = await screen.findByRole('alert');
    const blocoConexao = screen.getByRole('heading', {
      name: 'Conectar WhatsApp por QR Code',
    }).parentElement;
    expect(blocoConexao).toContainElement(aviso);
    expect(aviso).toHaveTextContent('Confira Chrome ou Edge.');
    expect(
      screen.getByRole('button', { name: 'Enviar teste agora' }).closest('form'),
    ).not.toContainElement(aviso);
  });

  it('inicia o QR sem solicitar identificador de loja ao operador', async () => {
    const status = await window.painel.whatsapp.status();
    const iniciar = vi.spyOn(window.painel.whatsapp, 'iniciar').mockResolvedValue({
      ok: true,
      valor: { ...status, estado: 'iniciando' },
    });
    render(<PainelAtendimento />);

    fireEvent.click(await screen.findByRole('button', { name: 'Gerar QR Code e conectar' }));

    await waitFor(() => {
      expect(iniciar).toHaveBeenCalledWith();
    });
    expect(screen.queryByLabelText('Identificador técnico da loja')).not.toBeInTheDocument();
  });
});

describe('operação assistida do WhatsApp', () => {
  it('exige confirmação também no handler do formulário', async () => {
    const enviar = vi.spyOn(window.painel.whatsapp, 'enviarTeste');
    await prepararEnvio();

    const formulario = screen.getByRole('button', { name: 'Enviar teste agora' }).closest('form');
    if (formulario === null) throw new Error('Formulário de envio ausente.');
    fireEvent.submit(formulario);

    expect(enviar).not.toHaveBeenCalled();
    expect(await screen.findByText(/Confirme o contato e revise/)).toBeVisible();
  });

  it('informa aceite sem afirmar entrega e exige nova confirmação após sucesso', async () => {
    const enviar = vi.spyOn(window.painel.whatsapp, 'enviarTeste').mockResolvedValue({
      ok: true,
      valor: {
        mensagemId: 'teste-externo',
        telefoneMascarado: '*********9999',
        enviadoEm: '2026-09-30T12:00:00.000Z',
      },
    });
    const confirmacao = await prepararEnvio();
    fireEvent.click(confirmacao);

    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste agora' }));

    expect(await screen.findByText(/Envio aceito.*Confira o recebimento/)).toBeVisible();
    expect(enviar).toHaveBeenCalledOnce();
    expect(enviar).toHaveBeenCalledWith(expect.objectContaining({ confirmado: true }));
    expect(confirmacao).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Enviar teste agora' })).toBeDisabled();
  });

  it('trata rejeição IPC de envio e não repete a chamada', async () => {
    const enviar = vi
      .spyOn(window.painel.whatsapp, 'enviarTeste')
      .mockRejectedValue(new Error('detalhe interno'));
    fireEvent.click(await prepararEnvio());

    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste agora' }));

    expect(await screen.findByText(/A operação não foi confirmada/)).toBeVisible();
    expect(enviar).toHaveBeenCalledOnce();
    expect(screen.queryByText('detalhe interno')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Desconectar' })).toBeEnabled();
    });
  });

  it('apresenta erro legível se a consulta inicial da conexão falhar', async () => {
    vi.spyOn(window.painel.whatsapp, 'status').mockRejectedValue(new Error('detalhe interno'));

    render(<PainelAtendimento />);

    expect(await screen.findByText(/Não foi possível consultar a conexão/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Enviar teste agora' })).toBeDisabled();
  });
});
