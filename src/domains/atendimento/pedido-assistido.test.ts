import { describe, expect, it } from 'vitest';
import { editarPedidoHumano } from './editar-pedido-humano';
import {
  criarPedidoAssistido,
  validarPedidoAssistido,
  pedidoEstaCompleto,
} from './pedido-assistido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { resumirPedidoAssistido } from './resumo-pedido';
import type { PratoCardapio } from './pratos-cardapio';

const pratoTeste: PratoCardapio = {
  id: 'bisteca',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim frito'],
  opcoesSalada: ['Verde', 'Mista'],
};
describe('Pedido assistido por etapas', () => {
  it('liberação manual não autoriza pedido vazio nem confirmação automática incompleta', () => {
    const vazio = criarPedidoAssistido('p', '2026-10-17', 1);
    expect(() =>
      validarPedidoAssistido({ ...vazio, estado: 'aprovado', liberadoManualmente: true }),
    ).toThrow();
    const parcial = avancarPedidoAssistido(vazio, [pratoTeste], '1', 2).pedido;
    expect(() =>
      validarPedidoAssistido({
        ...parcial,
        estado: 'aguardando_revisao',
        liberadoManualmente: true,
      }),
    ).toThrow();
    expect(
      validarPedidoAssistido({ ...parcial, estado: 'aprovado', liberadoManualmente: true }),
    ).toMatchObject({ liberadoManualmente: true });
  });
  it('o segundo 1 escolhe prato, depois quantidade, sem reenviar cardápio', () => {
    let pedido = criarPedidoAssistido('pedido-1', '2026-10-11', 100);
    for (const mensagem of [
      '1',
      '1',
      'QT',
      '2',
      '1',
      'feijão separado',
      'finalizar',
      'retirada',
      'PIX',
      'sem observações',
    ])
      pedido = avancarPedidoAssistido(pedido, [pratoTeste], mensagem, 200).pedido;
    expect(pedido.etapa).toBe('confirmacao');
    expect(pedido.itens[0]).toMatchObject({
      quantidade: 1,
      formato: 'QT',
      guarnicao: 'Aipim frito',
      salada: 'Verde',
      observacoes: 'feijão separado',
    });
    expect(resumirPedidoAssistido(pedido)).toContain('ATENÇÃO / OBSERVAÇÕES: feijão separado');
    pedido = avancarPedidoAssistido(pedido, [pratoTeste], 'confirmar', 300).pedido;
    expect(pedido.estado).toBe('aguardando_revisao');
    expect(validarPedidoAssistido(pedido)).toEqual(pedido);
  });
  it('prato sem guarnição passa diretamente para salada, sem oferecer fritas', () => {
    let pedido = criarPedidoAssistido('p2', '2026-10-11', 100);
    const prato = { ...pratoTeste, incluiGuarnicao: false };
    for (const mensagem of ['1', '2', 'EX'])
      pedido = avancarPedidoAssistido(pedido, [prato], mensagem, 200).pedido;
    expect(pedido.etapa).toBe('salada');
    expect(pedido.itens[0]?.guarnicao).toBeNull();
  });
  it('não aceita opção inexistente nem confirmação incompleta', () => {
    const pedido = criarPedidoAssistido('p3', '2026-10-11', 100);
    expect(avancarPedidoAssistido(pedido, [pratoTeste], '9', 200).pedido.itens).toEqual([]);
    expect(avancarPedidoAssistido(pedido, [pratoTeste], 'confirmar', 200).pedido.estado).toBe(
      'rascunho',
    );
  });
});
describe('forma de pagamento é escolha, não recebimento', () => {
  function pronto() {
    let pedido = criarPedidoAssistido('novo', '2026-10-12', 100);
    for (const mensagem of ['1', '1', 'QT', '1', '1', 'sem observações', 'finalizar', 'retirada'])
      pedido = avancarPedidoAssistido(pedido, [pratoTeste], mensagem, 200).pedido;
    return pedido;
  }
  it.each(['Rua Antiga, 10', 'Rua Nova, 99'])(
    'edição humana do endereço %s mantém pendência só quando o endereço anterior não foi substituído',
    (endereco) => {
      const anterior = {
        ...pronto(),
        modalidade: 'entrega' as const,
        endereco: 'Rua Antiga, 10',
        enderecoPendente: 'Rua Nova',
        formaPagamento: 'pix' as const,
      };
      const editado = editarPedidoHumano(
        anterior,
        { itens: anterior.itens, modalidade: 'entrega', endereco, observacoes: '' },
        [pratoTeste],
        500,
      );
      expect(editado.enderecoPendente).toBe(
        endereco === anterior.endereco ? 'Rua Nova' : undefined,
      );
      expect(editado.estado).toBe(
        endereco === anterior.endereco ? 'rascunho' : 'aguardando_revisao',
      );
    },
  );
  it.each([
    ['1', 'pix'],
    ['PIX', 'pix'],
    ['2', 'debito'],
    ['DÉBITO', 'debito'],
    ['3', 'credito'],
    ['CRÉDITO', 'credito'],
    ['4', 'dinheiro'],
    ['dinheiro', 'dinheiro'],
  ])('registra %s sem aprovar ou cobrar', (mensagem, forma) => {
    const pendente = pronto();
    expect(pendente.etapa).toBe('pagamento');
    expect(pedidoEstaCompleto(pendente)).toBe(false);
    const avanco = avancarPedidoAssistido(pendente, [pratoTeste], mensagem, 300);
    expect(avanco.pedido).toMatchObject({
      formaPagamento: forma,
      etapa: 'confirmacao',
      estado: 'rascunho',
    });
    expect(resumirPedidoAssistido(avanco.pedido)).toContain('pagamento a conferir');
  });
  it.each(['5', 'pix ou dinheiro', 'constructor', '__proto__', 'pago'])(
    'não inventa escolha para %s',
    (mensagem) => {
      expect(avancarPedidoAssistido(pronto(), [pratoTeste], mensagem, 300).pedido).toMatchObject({
        formaPagamento: null,
        etapa: 'pagamento',
      });
    },
  );
  it('endereço informado precede pagamento e nenhuma confirmação nova ignora a escolha', () => {
    const entrega = avancarPedidoAssistido(
      { ...pronto(), etapa: 'modalidade' },
      [pratoTeste],
      'entrega',
      300,
    ).pedido;
    expect(entrega.etapa).toBe('endereco');
    const comEndereco = avancarPedidoAssistido(entrega, [pratoTeste], 'Rua Teste, 10', 400).pedido;
    expect(comEndereco.etapa).toBe('pagamento');
    expect(() => validarPedidoAssistido({ ...comEndereco, estado: 'aguardando_revisao' })).toThrow(
      'incompleto',
    );
    const { formaPagamento: _forma, ...anterior } = comEndereco;
    expect(
      validarPedidoAssistido({ ...anterior, estado: 'aprovado' }).formaPagamento,
    ).toBeUndefined();
    expect(
      avancarPedidoAssistido({ ...anterior, etapa: 'confirmacao' }, [pratoTeste], 'confirmar', 500)
        .pedido,
    ).toMatchObject({ estado: 'rascunho', etapa: 'pagamento' });
  });
});
