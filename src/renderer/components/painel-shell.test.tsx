import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PainelShell } from './painel-shell';

describe('PainelShell', () => {
  it('altera a seção ativa pela navegação acessível', () => {
    render(<PainelShell version="0.1.0" />);

    fireEvent.click(screen.getByRole('button', { name: 'Atendimento' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Atendimento' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Atendimento' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('mostra a versão recebida pela ponte', () => {
    render(<PainelShell version="0.1.0" />);

    expect(screen.getByText('Versão 0.1.0')).toBeVisible();
  });
});
