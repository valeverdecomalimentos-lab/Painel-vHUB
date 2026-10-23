import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ResumoCozinha } from './resumo-cozinha';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';

const pedido: PedidoAtendimentoOperacional['pedido'] = {
  id: 'p',
  revisao: 1,
  dataCardapio: '2026-10-22',
  atualizadoEmMs: 1,
  estado: 'aguardando_revisao',
  etapa: 'confirmacao',
  modalidade: 'retirada',
  recebidoNaPrevia: true,
  somenteQuentinhas: true,
  pagamentoNaRetirada: true,
  formaPagamento: null,
  endereco: '',
  observacoes: '',
  itens: [],
};
it('retirada com pagamento a combinar mostra a regra sem inventar forma de pagamento', () => {
  render(<ResumoCozinha pedido={pedido} />);
  expect(screen.getByText('Na retirada · forma a combinar na loja · a conferir')).toBeVisible();
  expect(screen.getByText('Retirada na loja')).toBeVisible();
});
it('rascunho mostra endereço parcial novo e não apresenta o endereço cadastrado antigo', () => {
  render(
    <ResumoCozinha
      pedido={{
        ...pedido,
        estado: 'rascunho',
        modalidade: 'entrega',
        endereco: 'Rua Antiga, 10',
        enderecoPendente: 'Rua Nova',
      }}
    />,
  );
  expect(screen.getByText('Rua Nova · parcial, faltam número/bairro')).toBeVisible();
  expect(screen.queryByText('Rua Antiga, 10')).not.toBeInTheDocument();
});
