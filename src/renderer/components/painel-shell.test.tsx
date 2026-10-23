import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PainelShell } from './painel-shell';
import { criarPerfilLoja } from '@contracts/perfil-loja';

function abrirConfiguracoes(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Configurações' }));
}

describe('Editor na página de Atendimento', () => {
  it('oferece editor dentro de Atendimento e preserva rascunho ao alternar as abas', async () => {
    render(<PainelShell version="0.1.0" />);
    fireEvent.click(screen.getByRole('button', { name: 'Atendimento' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menu e cardápio' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Importar imagem' })).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText('Cardápio do dia'), {
      target: { value: 'Novidade de hoje' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conexão e teste' }));
    expect(screen.getByRole('button', { name: 'Gerar QR Code e conectar' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Menu e cardápio' }));
    expect(screen.getByLabelText('Cardápio do dia')).toHaveValue('Novidade de hoje');
  });
});

describe('PainelShell', () => {
  it.each([
    [
      'Atendimento',
      'Clique no botão abaixo. O QR Code será gerado nesta tela para leitura pelo celular.',
    ],
    [
      'Campanhas',
      'Escreva, selecione os clientes, confira um teste no seu celular e libere a campanha.',
    ],
    ['Cobranças', 'Informações de cobrança serão apresentadas para apoio à administração.'],
  ])('altera a seção ativa para %s pela navegação acessível', (label, description) => {
    render(<PainelShell version="0.1.0" />);

    fireEvent.click(screen.getByRole('button', { name: label }));

    expect(screen.getByRole('heading', { level: 1, name: label })).toBeVisible();
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText(description)).toBeVisible();
  });

  it('mostra a versão recebida pela ponte', () => {
    render(<PainelShell version="0.1.0" />);

    expect(screen.getByText('Versão 0.1.0')).toBeVisible();
    expect(screen.getByText('vHUB · Plataforma operacional')).toBeVisible();
  });

  it('indica carregamento enquanto a versão não está disponível', () => {
    render(<PainelShell version={null} />);

    expect(screen.getByText('Versão carregando')).toBeVisible();
  });

  it('oferece atalho para o conteúdo principal', () => {
    render(<PainelShell version="0.1.0" />);

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo principal' })).toHaveAttribute(
      'href',
      '#conteudo-principal',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo-principal');
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('move o foco para o título ao trocar de seção', () => {
    render(<PainelShell version="0.1.0" />);

    fireEvent.click(screen.getByRole('button', { name: 'Atendimento' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Atendimento' })).toHaveFocus();
  });

  it('mostra o contexto operacional aprovado sem simular integrações', () => {
    render(<PainelShell version="0.1.0" />);

    expect(screen.getByRole('heading', { level: 2, name: 'Preparação operacional' })).toBeVisible();
    expect(
      screen.getByText('Somente uma loja pode operar por vez nesta instalação.'),
    ).toBeVisible();
    expect(screen.getByText('Contexto da loja')).toBeVisible();
    expect(screen.getByText('Não conectado')).toBeVisible();
  });
});

it('carrega a identidade operacional persistida ao iniciar', async () => {
  vi.spyOn(window.painel.loja, 'perfil').mockResolvedValueOnce({
    ok: true,
    valor: { perfil: criarPerfilLoja('Loja Real'), logoPreviewDataUrl: null },
  });

  render(<PainelShell version="0.1.0" />);

  await waitFor(() => {
    expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent(
      'Loja Real',
    );
  });
});

it('mantém rascunho local e aplica identidade ao salvar explicitamente', async () => {
  render(<PainelShell version="0.1.0" />);

  abrirConfiguracoes();
  fireEvent.click(await screen.findByRole('button', { name: 'Aparência' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Nome de exibição' }), {
    target: { value: 'Mercado Exemplo' },
  });

  expect(screen.getByText('Pré-visualização local')).toBeVisible();
  expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent('vHUB');
  expect(screen.getByRole('complementary', { name: 'Identidade da loja' })).toHaveTextContent(
    'vHUB',
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Configurações' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(screen.getByText(/Esta alteração não salva configurações\./)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() =>
    expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent(
      'Mercado Exemplo',
    ),
  );
});

it('não permite salvar identidade vazia', async () => {
  render(<PainelShell version="0.1.0" />);

  abrirConfiguracoes();
  fireEvent.click(await screen.findByRole('button', { name: 'Aparência' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Nome de exibição' }), {
    target: { value: '' },
  });

  expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent('vHUB');
  expect(screen.getByRole('complementary', { name: 'Identidade da loja' })).toHaveTextContent(
    'vHUB',
  );
  expect(screen.getByRole('button', { name: 'Salvar perfil e aparência' })).toBeDisabled();
});

it('altera localmente a paleta de destaque sem mudar os créditos vHUB', async () => {
  render(<PainelShell version="0.1.0" />);

  abrirConfiguracoes();
  fireEvent.click(await screen.findByRole('button', { name: 'Aparência' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Verde' }));

  expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();
  expect(screen.getByLabelText('Destaque Verde')).toHaveClass('bg-emerald-700');
  expect(screen.getByText('vHUB · Plataforma operacional')).toBeVisible();
});
it('não publica enquanto o perfil estiver pendente', () => {
  vi.spyOn(window.painel.loja, 'perfil').mockImplementationOnce(() => new Promise(() => undefined));
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  render(<PainelShell version="0.1.0" />);
  fireEvent.click(screen.getByRole('button', { name: 'Cardápio' }));
  expect(
    screen.queryByRole('button', { name: 'Publicar cardápio do dia' }),
  ).not.toBeInTheDocument();
  expect(salvar).not.toHaveBeenCalled();
});
it('não transfere nome não salvo de Atendimento para Cardápio', async () => {
  render(<PainelShell version="0.1.0" />);
  fireEvent.click(screen.getByRole('button', { name: 'Atendimento' }));
  fireEvent.click(screen.getByRole('button', { name: 'Menu e cardápio' }));
  fireEvent.change(await screen.findByLabelText('Nome operacional da loja'), {
    target: { value: 'Não salvar' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Cardápio' }));
  await screen.findByRole('button', { name: 'Publicar cardápio do dia' });
  fireEvent.change(screen.getByLabelText('Data do cardápio'), {
    target: { value: '2026-10-11' },
  });
  const salvar = vi.spyOn(window.painel.atendimento, 'salvarConfiguracao');
  fireEvent.click(screen.getByRole('button', { name: 'Publicar cardápio do dia' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ nomeLoja: 'vHUB' }));
  });
});
it('preserva nome salvo no menu ao editar contato no perfil', async () => {
  render(<PainelShell version="0.1.0" />);
  fireEvent.click(screen.getByRole('button', { name: 'Atendimento' }));
  fireEvent.click(screen.getByRole('button', { name: 'Menu e cardápio' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Salvar e habilitar menu' })).toBeEnabled(),
  );
  fireEvent.change(await screen.findByLabelText('Nome operacional da loja'), {
    target: { value: 'Nome novo' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar e habilitar menu' }));
  await waitFor(() =>
    expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent(
      'Nome novo',
    ),
  );
  abrirConfiguracoes();
  expect(await screen.findByLabelText('Nome da loja')).toHaveValue('Nome novo');
  fireEvent.change(screen.getByLabelText('Telefone da loja'), {
    target: { value: '11999999999' },
  });
  const salvar = vi.spyOn(window.painel.loja, 'salvarPerfil');
  fireEvent.click(screen.getByRole('button', { name: 'Salvar perfil e aparência' }));
  await waitFor(() => {
    expect(salvar).toHaveBeenCalledWith(
      expect.objectContaining({ nomeLoja: 'Nome novo', telefone: '11999999999' }),
    );
  });
});
