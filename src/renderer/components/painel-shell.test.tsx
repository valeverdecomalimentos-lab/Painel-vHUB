import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PainelShell } from './painel-shell';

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
    ['Campanhas', 'Campanhas serão organizadas por objetivo, com controle antes de cada envio.'],
    ['Cardápio', 'Produtos e cardápio serão consultados quando a fonte de dados estiver pronta.'],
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

describe('Identidade local do PainelShell', () => {
  it('carrega a identidade operacional persistida ao iniciar', async () => {
    vi.spyOn(window.painel.atendimento, 'configuracao').mockResolvedValueOnce({
      ok: true,
      valor: { configurada: true, nomeLoja: 'Loja Real' },
    });

    render(<PainelShell version="0.1.0" />);

    await waitFor(() => {
      expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent(
        'Loja Real',
      );
    });
  });

  it('altera apenas a pré-visualização local da identidade da loja', () => {
    render(<PainelShell version="0.1.0" />);

    abrirConfiguracoes();
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome de exibição' }), {
      target: { value: 'Mercado Exemplo' },
    });

    expect(screen.getByText('Pré-visualização local')).toBeVisible();
    expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent(
      'Mercado Exemplo',
    );
    expect(screen.getByRole('complementary', { name: 'Identidade da loja' })).toHaveTextContent(
      'Mercado Exemplo',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Configurações' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText(/Esta alteração não salva configurações\./)).toBeVisible();
  });

  it('usa a marca padrão vHUB quando a pré-visualização fica vazia', () => {
    render(<PainelShell version="0.1.0" />);

    abrirConfiguracoes();
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome de exibição' }), {
      target: { value: '' },
    });

    expect(screen.getByRole('banner', { name: 'Cabeçalho do painel' })).toHaveTextContent('vHUB');
    expect(screen.getByRole('complementary', { name: 'Identidade da loja' })).toHaveTextContent(
      'vHUB',
    );
  });

  it('altera localmente a paleta de destaque sem mudar os créditos vHUB', () => {
    render(<PainelShell version="0.1.0" />);

    abrirConfiguracoes();
    fireEvent.click(screen.getByRole('radio', { name: 'Verde' }));

    expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();
    expect(screen.getByLabelText('Destaque Verde')).toHaveClass('bg-emerald-700');
    expect(screen.getByText('vHUB · Plataforma operacional')).toBeVisible();
  });
});
