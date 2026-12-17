import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { EditorPerfilLoja } from './editor-perfil-loja';

it('ativa impressão automática apenas com impressora salva e sem imprimir ao salvar', async () => {
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  const imprimir = vi.spyOn(window.painel.loja, 'imprimirCardapio');
  const inicial = { perfil: criarPerfilLoja(), logoPreviewDataUrl: null };
  const { unmount } = render(<EditorPerfilLoja inicial={inicial} onSalvo={vi.fn()} aba="perfil" />);
  expect(screen.getByRole('checkbox', { name: /Imprimir automaticamente/ })).toBeDisabled();
  unmount();
  render(
    <EditorPerfilLoja
      inicial={{
        perfil: { ...criarPerfilLoja(), impressoraNome: 'COZINHA' },
        logoPreviewDataUrl: null,
      }}
      onSalvo={vi.fn()}
      aba="perfil"
    />,
  );
  const politica = screen.getByRole('checkbox', { name: /Imprimir automaticamente/ });
  expect(politica).not.toBeChecked();
  fireEvent.click(politica);
  expect(salvar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({ impressaoAutomaticaPedidos: true, impressoraNome: 'COZINHA' }),
    );
  });
  expect(imprimir).not.toHaveBeenCalled();
});

it('busca e salva impressora pelo nome interno sem imprimir ao selecionar ou salvar', async () => {
  vi.spyOn(window.painel.loja, 'impressoras').mockResolvedValueOnce({
    ok: true,
    valor: [
      { nome: 'FILA_INTERNA', nomeExibido: 'Cozinha' },
      { nome: 'OUTRA_FILA', nomeExibido: 'Cozinha' },
    ],
  });
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  const imprimir = vi.spyOn(window.painel.loja, 'imprimirCardapio');
  render(
    <EditorPerfilLoja
      inicial={{ perfil: criarPerfilLoja(), logoPreviewDataUrl: null }}
      onSalvo={vi.fn()}
      aba="perfil"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Buscar / atualizar impressoras' }));
  await screen.findByRole('option', { name: 'Cozinha · FILA_INTERNA' });
  fireEvent.change(screen.getByLabelText('Impressora para comandas e cardápio'), {
    target: { value: 'OUTRA_FILA' },
  });
  expect(salvar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ impressoraNome: 'OUTRA_FILA' }));
  });
  expect(imprimir).not.toHaveBeenCalled();
});

it('impressora ausente continua selecionada e permite voltar ao diálogo do Windows', async () => {
  vi.spyOn(window.painel.loja, 'impressoras').mockResolvedValueOnce({ ok: true, valor: [] });
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  render(
    <EditorPerfilLoja
      inicial={{
        perfil: { ...criarPerfilLoja(), impressoraNome: 'FILA_REMOVIDA' },
        logoPreviewDataUrl: null,
      }}
      onSalvo={vi.fn()}
      aba="perfil"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Buscar / atualizar impressoras' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('não foi encontrada');
  expect(screen.getByLabelText('Impressora para comandas e cardápio')).toHaveValue('FILA_REMOVIDA');
  fireEvent.change(screen.getByLabelText('Impressora para comandas e cardápio'), {
    target: { value: '' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ impressoraNome: null }));
  });
});
it('falha na consulta não apaga a impressora salva nem grava perfil', async () => {
  vi.spyOn(window.painel.loja, 'impressoras').mockRejectedValueOnce(new Error('falha sintética'));
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  render(
    <EditorPerfilLoja
      inicial={{
        perfil: { ...criarPerfilLoja(), impressoraNome: 'FILA' },
        logoPreviewDataUrl: null,
      }}
      onSalvo={vi.fn()}
      aba="perfil"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Buscar / atualizar impressoras' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sua escolha foi mantida');
  expect(screen.getByLabelText('Impressora para comandas e cardápio')).toHaveValue('FILA');
  expect(salvar).not.toHaveBeenCalled();
});

it('importa logo e salva contatos e papel sem habilitar bot', async () => {
  const logo = {
    arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
    nomeArquivo: 'logo.png',
    previewDataUrl: 'data:image/png;base64,AA==',
  };
  vi.spyOn(window.painel.loja, 'importarLogo').mockResolvedValueOnce({ ok: true, valor: logo });
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  const atendimento = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  const onSalvo = vi.fn();
  render(
    <EditorPerfilLoja
      inicial={{ perfil: criarPerfilLoja(), logoPreviewDataUrl: null }}
      onSalvo={onSalvo}
      aba="perfil"
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Importar logo' }));
  expect(await screen.findByAltText('Prévia da logo da loja')).toHaveAttribute(
    'src',
    logo.previewDataUrl,
  );
  fireEvent.change(screen.getByLabelText('Telefone da loja'), {
    target: { value: '11999999999' },
  });
  fireEvent.change(screen.getByLabelText('Papel para impressão'), { target: { value: 'a4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        telefone: '11999999999',
        formatoImpressao: 'a4',
        logo: { arquivoId: logo.arquivoId, nomeArquivo: logo.nomeArquivo },
      }),
    );
  });
  expect(onSalvo).toHaveBeenCalled();
  expect(atendimento).not.toHaveBeenCalled();
});
it('permite remover referência de logo ausente e mantém rascunho ao alternar aparência', () => {
  const inicial = {
    perfil: {
      ...criarPerfilLoja(),
      logo: { arquivoId: '123e4567-e89b-12d3-a456-426614174000.png', nomeArquivo: 'logo.png' },
    },
    logoPreviewDataUrl: null,
  };
  const onSalvo = vi.fn();
  const { rerender } = render(
    <EditorPerfilLoja inicial={inicial} onSalvo={onSalvo} aba="perfil" />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Logo indisponível');
  fireEvent.click(screen.getByRole('button', { name: 'Remover logo' }));
  fireEvent.change(screen.getByLabelText('Endereço da loja'), { target: { value: 'Rua Teste' } });
  rerender(<EditorPerfilLoja inicial={inicial} onSalvo={onSalvo} aba="aparencia" />);
  fireEvent.click(screen.getByRole('radio', { name: 'Verde' }));
  rerender(<EditorPerfilLoja inicial={inicial} onSalvo={onSalvo} aba="perfil" />);
  expect(screen.getByLabelText('Endereço da loja')).toHaveValue('Rua Teste');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('cancelar seleção ou falhar não apaga logo anterior', async () => {
  vi.spyOn(window.painel.loja, 'importarLogo').mockResolvedValueOnce({ ok: true, valor: null });
  const inicial = {
    perfil: {
      ...criarPerfilLoja(),
      logo: { arquivoId: '123e4567-e89b-12d3-a456-426614174000.png', nomeArquivo: 'logo.png' },
    },
    logoPreviewDataUrl: 'data:image/png;base64,AA==',
  };
  render(<EditorPerfilLoja inicial={inicial} onSalvo={vi.fn()} aba="perfil" />);
  fireEvent.click(screen.getByRole('button', { name: 'Importar logo' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Importar logo' })).toBeEnabled());
  expect(screen.getByAltText('Prévia da logo da loja')).toHaveAttribute(
    'src',
    inicial.logoPreviewDataUrl,
  );
});
