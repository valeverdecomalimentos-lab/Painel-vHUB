import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cn } from './cn';

/**
 * Prova de que a cadeia de teste de componente está de pé: jsdom +
 * Testing Library + plugin do React + matchers do jest-dom.
 *
 * O ADR-0003 escolheu React justamente por "componentes testáveis
 * isoladamente". Sem esta infraestrutura, aquela justificativa seria vazia —
 * então ela precisa ter um teste que a comprove.
 */

describe('cn', () => {
  it('junta classes', () => {
    expect(cn('a', 'b')).toBe('a b');
  });

  it('resolve conflito do Tailwind mantendo a última', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
  });

  it('ignora valores falsy e aceita objeto condicional', () => {
    expect(cn('base', undefined, null, { on: true, off: false })).toBe('base on');
  });
});

describe('infraestrutura de teste de componente', () => {
  it('renderiza JSX no jsdom e consulta por papel acessível', () => {
    render(
      <button type="button" className={cn('px-2', 'px-4')}>
        Enviar cobrança
      </button>,
    );

    const button = screen.getByRole('button', { name: 'Enviar cobrança' });
    expect(button).toBeVisible();
    expect(button).toHaveClass('px-4');
    expect(button).not.toHaveClass('px-2');
  });
});
