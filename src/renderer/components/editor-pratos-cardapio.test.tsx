import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useState } from 'react';
import type { PratoCardapio } from '@contracts/pratos-cardapio';
import { EditorPratosCardapio } from './editor-pratos-cardapio';
import { EditorAlternativasPrato } from './editor-alternativas-prato';

it('sincroniza opções recebidas após salvar sem exibir valor antigo', () => {
  const prato: PratoCardapio = {
    id: 'prato',
    nome: 'Prato',
    publicado: true,
    acompanhamentos: [],
    incluiGuarnicao: true,
    opcoesGuarnicao: ['Aipim'],
    opcoesSalada: ['Verde'],
  };
  const alterar = vi.fn();
  const { rerender } = render(
    <EditorPratosCardapio pratos={[prato]} onChange={alterar} ocupado={false} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Editar prato 1: Prato' }));
  fireEvent.change(screen.getByLabelText('Opções de guarnição do prato 1 — opção 1'), {
    target: { value: 'Purê' },
  });
  rerender(
    <EditorPratosCardapio
      pratos={[{ ...prato, opcoesGuarnicao: ['Pirão'] }]}
      onChange={alterar}
      ocupado={false}
    />,
  );
  expect(screen.getByLabelText('Opções de guarnição do prato 1 — opção 1')).toHaveValue('Pirão');
});
it('separa agrupamento só após ação explícita, e edita/adiciona/remove alternativas independentes', () => {
  function EditorTeste() {
    const [valor, alterar] = useState<readonly string[]>(['Batata frita ou Aipim Frito']);
    return <EditorAlternativasPrato titulo="Guarnição" valor={valor} alterar={alterar} />;
  }
  render(<EditorTeste />);
  expect(screen.getByLabelText('Guarnição — opção 1')).toHaveValue('Batata frita ou Aipim Frito');
  expect(screen.queryByLabelText('Guarnição — opção 2')).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole('button', { name: 'Separar alternativas agrupadas em Guarnição' }),
  );
  expect(screen.getByLabelText('Guarnição — opção 1')).toHaveValue('Batata frita');
  expect(screen.getByLabelText('Guarnição — opção 2')).toHaveValue('Aipim Frito');
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar alternativa em Guarnição' }));
  fireEvent.change(screen.getByLabelText('Guarnição — opção 3'), { target: { value: 'Purê' } });
  expect(screen.getByLabelText('Guarnição — opção 3')).toHaveValue('Purê');
  fireEvent.click(screen.getByRole('button', { name: 'Remover Guarnição — opção 2' }));
  expect(screen.getByLabelText('Guarnição — opção 2')).toHaveValue('Purê');
});
