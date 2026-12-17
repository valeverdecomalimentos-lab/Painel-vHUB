import { describe, expect, it } from 'vitest';
import { criarPedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { criarContextoIaPedido } from './contexto-ia-pedido';
const prato = {
  id: 'interno',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: false,
  opcoesGuarnicao: [],
  opcoesSalada: ['Verde'],
};
const pedido = criarPedidoAssistido('id-privado', '2026-10-11', 1);
const pub = {
  data: pedido.dataCardapio,
  opcoesPedidos: 'Informação administrativa não deve sair',
  pratos: [prato],
};
describe('Minimização de contexto do pedido', () => {
  it('informa à IA a quentinha em montagem, preservando a separação entre linhas', () => {
    const primeira = {
      prato,
      quantidade: 1,
      formato: 'QT',
      salada: null,
      guarnicao: null,
      observacoes: '',
    };
    const segunda = {
      ...primeira,
      prato: { ...prato, id: 'peixe', nome: 'Peixe' },
      quantidade: 2,
      salada: 'Verde',
    };
    const contexto = criarContextoIaPedido(
      { ...pedido, etapa: 'salada', itemEmMontagem: 0, itens: [primeira, segunda] },
      { ...pub, pratos: [prato, segunda.prato] },
      'salada verde',
    );
    expect(contexto?.itemAtual).toMatchObject({
      nome: 'Bisteca Suína',
      quantidade: 1,
      salada: null,
    });
    expect(JSON.stringify(contexto)).not.toContain('id-privado');
  });

  it('preserva o exemplo de nhoque com erro simples e sem troco, sem dados do cliente', () => {
    const texto =
      'Nhoque...sem farofa....substitui bata fruta..salada mista...pagamento em dinheiro...sem troco....OBDA.';
    const contexto = criarContextoIaPedido(
      pedido,
      {
        ...pub,
        pratos: [
          {
            ...prato,
            nome: 'Nhoque',
            acompanhamentos: ['Arroz', 'Farofa'],
            incluiGuarnicao: true,
            opcoesGuarnicao: ['Batata frita', 'Aipim'],
            opcoesSalada: ['Verde', 'Mista'],
          },
        ],
      },
      texto,
    );
    expect(contexto?.mensagem).toBe(texto);
    expect(JSON.stringify(contexto)).not.toContain('id-privado');
  });
  it('mantém declaração de troco fora da IA, inclusive resposta apenas numérica', () => {
    const dinheiro = { ...pedido, somenteQuentinhas: true as const, troco: 'Troco para R$ 50,00' };
    expect(criarContextoIaPedido({ ...dinheiro, etapa: 'troco' }, pub, '50')).toBeUndefined();
    expect(criarContextoIaPedido(dinheiro, pub, 'dinheiro, troco para 50')).toBeUndefined();
    const contexto = criarContextoIaPedido(dinheiro, pub, 'Quero salada verde');
    expect(contexto?.somenteQuentinhas).toBe(true);
    expect(JSON.stringify(contexto)).not.toMatch(/50|troco/i);
  });
  it.each([
    'dinheiro, sem troco, para 50',
    '50 em dinheiro, sem troco',
    'dinheiro, sem troco; 50',
    'dinheiro sem troco para R$ 50',
    'dinheiro, sem troco?',
    'dinheiro, sem troco não',
    'talvez, sem troco',
  ])('não envia declaração conflitante ou incerta: %s', (mensagem) => {
    expect(criarContextoIaPedido(pedido, pub, mensagem)).toBeUndefined();
  });
  it('envia somente palavras de pedido e catálogo público, sem identificadores', () => {
    const contexto = criarContextoIaPedido(
      pedido,
      pub,
      'Quero duas quentinhas de Bisteca Suína com feijão separado',
    );
    expect(contexto?.mensagem).toContain('feijão separado');
    expect(JSON.stringify(contexto)).not.toContain('id-privado');
    expect(JSON.stringify(contexto)).not.toContain('interno');
    expect(contexto?.regrasDia).toBe('');
  });
  it.each([
    'Meu nome é Maria, quero Bisteca Suína',
    'Entregar na Rua Teste 99',
    'Travessa do Frango 10 PIX',
    'Alameda Teste 10 PIX',
    'Rodovia Teste 10 PIX',
    'Av. Teste 10 PIX',
    'CPF 12345678900',
    'Bisteca Suína para alergia a ingrediente desconhecido',
  ])('não envia texto pessoal ou restrição desconhecida: %s', (texto) => {
    expect(criarContextoIaPedido(pedido, pub, texto)).toBeUndefined();
  });
  it('aceita observação culinária conhecida sem depender de constar nos acompanhamentos', () => {
    expect(criarContextoIaPedido(pedido, pub, 'Bisteca Suína sem coentro')?.mensagem).toBe(
      'Bisteca Suína sem coentro',
    );
  });
  it('não envia endereço, observações prévias nem formato livre antigo', () => {
    const contexto = criarContextoIaPedido(
      {
        ...pedido,
        endereco: 'Rua privada 99',
        observacoes: 'Nome Maria',
        itens: [
          {
            prato,
            quantidade: 1,
            formato: 'Rua privada',
            salada: 'Verde',
            guarnicao: null,
            observacoes: 'CPF privado',
          },
        ],
      },
      pub,
      'Quero salada verde',
    );
    expect(contexto?.itemAtual?.formato).toBeNull();
    expect(JSON.stringify(contexto)).not.toMatch(/Rua privada|Nome Maria|CPF privado/);
  });
});
