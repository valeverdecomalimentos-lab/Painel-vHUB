import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PainelCampanhas as DadosPainel, ResumoCampanha } from '@contracts/campanhas';
import { PainelCampanhas } from './painel-campanhas';
const publico: DadosPainel = {
  operadorAtual: 'Operador sintético',
  fonte: 'Snapshot sintético',
  fonteVigente: true,
  whatsappPronto: true,
  campanhas: [],
  destinatarios: [
    { clienteId: 1, nome: 'Cliente Sintético', telefoneMascarado: '•••• 9901', bloqueio: null },
    {
      clienteId: 2,
      nome: 'Cliente com recusa',
      telefoneMascarado: '•••• 9902',
      bloqueio: 'Opt-out',
    },
  ],
};
const previa: ResumoCampanha = {
  id: '84bb1190-8cc8-4b03-a97a-d8277862d33c',
  versao: 2,
  titulo: 'Divulgação de teste',
  estado: 'rascunho',
  total: 1,
  pendentes: 1,
  aceitos: 0,
  falhas: 0,
  indeterminados: 0,
  bloqueados: 0,
  cancelados: 0,
  testeEstado: 'pendente',
  telefoneTesteMascarado: '•••• 9903',
  previa: 'Olá, Cliente! Novidades. Envie SAIR.',
  intervaloSegundos: 10,
  expiraEmMs: null,
  aviso: null,
  resultados: [],
};
describe('Preparação e liberação de campanha', () => {
  it('seleciona apenas disponíveis e só libera o lote após teste conferido', async () => {
    let campanhas: ResumoCampanha[] = [];
    vi.spyOn(window.painel.campanhas, 'consultar').mockImplementation(() =>
      Promise.resolve({ ok: true, valor: { ...publico, campanhas } }),
    );
    const preparar = vi.spyOn(window.painel.campanhas, 'preparar').mockImplementation(() => {
      campanhas = [previa];
      return Promise.resolve({ ok: true, valor: previa });
    });
    vi.spyOn(window.painel.campanhas, 'testar').mockImplementation(() => {
      const pronta: ResumoCampanha = {
        ...previa,
        estado: 'pronta',
        testeEstado: 'aceito',
        versao: 4,
      };
      campanhas = [pronta];
      return Promise.resolve({ ok: true, valor: pronta });
    });
    const comandar = vi
      .spyOn(window.painel.campanhas, 'comandar')
      .mockResolvedValue({ ok: true, valor: { ...previa, estado: 'em_execucao', versao: 5 } });
    render(<PainelCampanhas />);
    fireEvent.click(await screen.findByRole('button', { name: 'Selecionar disponíveis (1)' }));
    expect(screen.getByRole('checkbox', { name: /Cliente com recusa/ })).toBeDisabled();
    preencherDivulgacao();
    fireEvent.click(screen.getByRole('button', { name: 'Preparar prévia para 1 clientes' }));
    await screen.findByRole('button', { name: 'Enviar somente o teste' });
    expect(preparar).toHaveBeenCalledWith(expect.objectContaining({ clienteIds: [1] }));
    expect(comandar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar somente o teste' }));
    const iniciar = await screen.findByRole('button', { name: 'Iniciar envio para 1 clientes' });
    expect(iniciar).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Recebi e conferi o teste/ }));
    fireEvent.click(iniciar);
    await waitFor(() => {
      expect(comandar).toHaveBeenCalledWith(inicioEsperado);
    });
  });
  it('editar conteúdo após preparar remove a autorização da tela de revisão', async () => {
    vi.spyOn(window.painel.campanhas, 'consultar').mockResolvedValue({
      ok: true,
      valor: { ...publico, campanhas: [{ ...previa, estado: 'pronta', testeEstado: 'aceito' }] },
    });
    render(<PainelCampanhas />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Conferir prévia de Divulgação de teste' }),
    );
    expect(screen.getByRole('button', { name: 'Iniciar envio para 1 clientes' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Outro conteúdo' } });
    expect(
      screen.queryByRole('button', { name: 'Iniciar envio para 1 clientes' }),
    ).not.toBeInTheDocument();
  });
});
const inicioEsperado = { id: previa.id, versao: 4, acao: 'iniciar', confirmado: true };
function preencherDivulgacao(): void {
  fireEvent.change(screen.getByLabelText('Nome da campanha'), {
    target: { value: 'Divulgação de teste' },
  });
  fireEvent.change(screen.getByLabelText('Mensagem'), {
    target: { value: 'Olá, {{primeiro_nome}}! Novidades.' },
  });
  fireEvent.change(screen.getByLabelText('Seu celular para teste'), {
    target: { value: '11999999903' },
  });
}
