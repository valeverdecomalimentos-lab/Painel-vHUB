import { describe, expect, it } from 'vitest';
import {
  criarPedidoAssistido,
  validarPedidoAssistido,
  type PedidoAssistido,
} from './pedido-assistido';
import { avancarPedidoAssistido } from './avancar-pedido';
import { aplicarPedidoRapido } from './pedido-rapido';
import { perguntarEtapaPedido } from './resumo-pedido';
import { resolverEscolha } from './escolhas-pedido';

const peixe = {
  id: 'peixe',
  nome: 'Filé de Peixe Frito',
  publicado: true,
  acompanhamentos: ['Arroz', 'Pirão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim', 'Purê de Batata'],
  opcoesSalada: ['Salada Verde', 'Salada Mista', 'Vinagrete'],
};
const pratos = [
  { ...peixe, id: 'bisteca', nome: 'Bisteca Suína' },
  { ...peixe, id: 'frango', nome: 'Frango Grelhado' },
  peixe,
];
function avancar(pedido: PedidoAssistido, texto: string) {
  return (
    aplicarPedidoRapido(pedido, pratos, texto, 2) ??
    avancarPedidoAssistido(pedido, pratos, texto, 2)
  );
}
function guarnicao() {
  return avancar(avancar(criarPedidoAssistido('p', '2026-10-12', 1), '3').pedido, '1 ex').pedido;
}
describe('navegação simples por número ou texto', () => {
  it.each<PedidoAssistido['etapa']>([
    'setor',
    'lista_hortifruti',
    'prato',
    'quantidade',
    'formato',
    'guarnicao',
    'salada',
    'observacao_item',
    'mais_itens',
    'modalidade',
    'endereco',
    'pagamento',
    'observacao_pedido',
    'confirmacao',
  ])('mensagem da etapa %s orienta cliente sem expor termos internos', (etapa) => {
    const texto = perguntarEtapaPedido({ ...guarnicao(), etapa });
    expect(texto).not.toMatch(/backend|\bIA\b|humano|humana|rascunho|backup|Consumer/i);
    expect(texto).toContain('*');
  });
  it.each(['quero Filé de Peixe Frito', 'quero peixe frito'])(
    'nome/preparo do prato não escolhe guarnição incidental: %s',
    (texto) => {
      const prato = { ...peixe, opcoesGuarnicao: ['Batata frita', 'Aipim Frito'] };
      const pedido = aplicarPedidoRapido(
        criarPedidoAssistido('p', '2026-10-12', 1),
        [prato],
        texto,
        2,
      )!.pedido;
      expect(pedido.itens[0]?.prato.nome).toBe(prato.nome);
      expect(pedido.itens[0]?.guarnicao).toBeNull();
    },
  );
  it('usa o mesmo critério de prefixo para prato e evidência, sem confundir batata e purê', () => {
    const cardapio = [
      { ...peixe, nome: 'Batata frita' },
      { ...peixe, id: 'pure', nome: 'Purê de Batata' },
    ];
    const resultado = aplicarPedidoRapido(
      criarPedidoAssistido('p', '2026-10-12', 1),
      cardapio,
      'quero batata',
      2,
    )!;
    expect(resultado.exigeHumano).toBe(false);
    expect(resultado.pedido.itens[0]?.prato.nome).toBe('Batata frita');
  });
  it.each(['batata', '1', 'quero batata', 'batata frita'])(
    'aceita %s sem handoff e mostra somente a salada seguinte',
    (texto) => {
      const resposta = avancar(guarnicao(), texto);
      expect(resposta).toMatchObject({ exigeHumano: false, pedido: { etapa: 'salada' } });
      expect(resposta.pedido.itens[0]?.guarnicao).toBe('Batata frita');
      expect(resposta.texto).toContain(
        '*Escolha a salada*\n\n*1 - Salada Verde*\n*2 - Salada Mista*\n*3 - Vinagrete*',
      );
      expect(resposta.texto).not.toContain('Guarnição:');
    },
  );
  it.each(['verde', '1', 'quero salada verde'])(
    'aceita salada %s pelo nome significativo ou número',
    (texto) => {
      const resposta = avancar(avancar(guarnicao(), 'batata').pedido, texto);
      expect(resposta).toMatchObject({ exigeHumano: false, pedido: { etapa: 'modalidade' } });
      expect(resposta.pedido.itens[0]?.salada).toBe('Salada Verde');
    },
  );
  it.each([
    { mensagens: ['3', '1 ex', 'batata', 'verde', '2', 'PIX', '1'] },
    {
      mensagens: [
        'quero peixe',
        '1 EX',
        'quero batata',
        'salada verde',
        'finalizar',
        'quero retirada',
        'quero PIX',
        'sem observações',
        'confirmar',
      ],
    },
  ])('completa o pedido sem perder informação: $mensagens', ({ mensagens }) => {
    let pedido = criarPedidoAssistido('p', '2026-10-12', 1);
    for (const mensagem of mensagens) pedido = avancar(pedido, mensagem).pedido;
    expect(pedido).toMatchObject({
      estado: 'aguardando_revisao',
      modalidade: 'retirada',
      formaPagamento: 'pix',
    });
    expect(pedido.itens[0]).toMatchObject({
      quantidade: 1,
      formato: 'EX',
      guarnicao: 'Batata frita',
      salada: 'Salada Verde',
    });
    expect(validarPedidoAssistido(pedido)).toEqual(pedido);
  });
  it('mostra uma etapa por vez mas mantém resposta combinada quando explicitamente informada', () => {
    const pergunta = perguntarEtapaPedido(guarnicao());
    expect(pergunta).toContain(
      '*Escolha a guarnição*\n\n*1 - Batata frita*\n*2 - Aipim*\n*3 - Purê de Batata*',
    );
    expect(pergunta).not.toContain('Salada Verde');
    expect(avancar(guarnicao(), 'batata e verde').pedido.etapa).toBe('modalidade');
    expect(avancar(guarnicao(), 'g1 s1').pedido.etapa).toBe('modalidade');
  });
  it('ambiguidade de duas batatas pergunta novamente sem pausar atendimento nem escolher por conta própria', () => {
    const atual = guarnicao();
    const prato = { ...peixe, opcoesGuarnicao: ['Batata frita', 'Batata cozida'] };
    const pedido = { ...atual, itens: [{ ...atual.itens[0]!, prato }] };
    const resposta =
      aplicarPedidoRapido(pedido, [prato], 'batata', 3) ??
      avancarPedidoAssistido(pedido, [prato], 'batata', 3);
    expect(resposta).toMatchObject({ exigeHumano: false, pedido: { etapa: 'guarnicao' } });
    expect(resposta.pedido.itens[0]?.guarnicao).toBeNull();
  });
  it.each(['Batata frita ou Aipim', 'Batata frita e Aipim', 'Batata frita, Aipim'])(
    'não infere alternativa dentro de %s',
    (nome) => {
      expect(resolverEscolha([nome], 'batata')).toBeUndefined();
      expect(resolverEscolha([nome], 'aipim')).toBeUndefined();
      expect(resolverEscolha([nome], '1')).toBe(nome);
    },
  );
  it('observação continua disponível no caminho numérico e exige confirmação separada', () => {
    let pedido = avancar(avancar(guarnicao(), 'batata').pedido, 'verde').pedido;
    for (const texto of ['feijão separado', '2', '3']) pedido = avancar(pedido, texto).pedido;
    expect(pedido).toMatchObject({
      etapa: 'confirmacao',
      estado: 'rascunho',
      formaPagamento: 'credito',
    });
    expect(pedido.itens[0]?.observacoes).toContain('feijão separado');
    expect(perguntarEtapaPedido(pedido)).toContain('*1 - Confirmar pedido · CONFIRMAR*');
    expect(avancar(pedido, '2').exigeHumano).toBe(true);
  });
  it.each(['SEM OBSERVAÇÕES', 'Não.', 'nada', 'nenhuma', 'vazia', 'sem nada', 'ok', '-'])(
    'observação legada %s segue direto à modalidade sem pergunta de mais itens',
    (mensagem) => {
      const atual = {
        ...avancar(avancar(guarnicao(), 'batata').pedido, 'verde').pedido,
        etapa: 'observacao_item' as const,
      };
      const proximo = avancar(atual, mensagem);
      expect(proximo.pedido).toMatchObject({ etapa: 'modalidade', estado: 'rascunho' });
      expect(proximo.pedido.itens[0]?.observacoes).toBe(atual.itens[0]?.observacoes);
      expect(proximo.texto).not.toContain('Quer adicionar outro prato');
    },
  );
  it.each(
    (['modalidade', 'confirmacao'] as const).flatMap((etapa) =>
      ['bem passado', 'com pouco sal', 'mais pirão'].map((texto) => ({ etapa, texto })),
    ),
  )('preserva observação livre $texto em $etapa sem escolher nem confirmar', ({ etapa, texto }) => {
    const atual = {
      ...avancar(avancar(guarnicao(), 'batata').pedido, 'verde').pedido,
      etapa,
    };
    const resposta = avancar(atual, texto);
    expect(resposta).toMatchObject({ exigeHumano: false, pedido: { etapa, estado: 'rascunho' } });
    expect(resposta.pedido.itens[0]?.observacoes).toBe(texto);
    expect(resposta.pedido.itens[0]?.quantidade).toBe(atual.itens[0]?.quantidade);
    expect(resposta.pedido.modalidade).toBe(atual.modalidade);
    expect(resposta.texto).toContain('Observação anotada.');
  });
  it.each(['9', 'sim', 'PIX', '1qt', 'finalizar', 'obrigada'])(
    'entrada %s não vira observação nem modalidade no caminho curto',
    (texto) => {
      const atual = avancar(avancar(guarnicao(), 'batata').pedido, 'verde').pedido;
      const resposta = avancar(atual, texto);
      expect(resposta.pedido).toMatchObject({ etapa: 'modalidade', estado: 'rascunho' });
      expect(resposta.pedido.itens[0]?.observacoes).toBe(atual.itens[0]?.observacoes);
      expect(resposta.pedido.modalidade).toBeNull();
    },
  );
  it('preserva nota de preparo, aceita MAIS antes de fechar e paga sem nova observação geral', () => {
    const atual = avancar(avancar(guarnicao(), 'batata').pedido, 'verde').pedido;
    expect(avancar(atual, 'MAIS').pedido.etapa).toBe('prato');
    const modalidade = avancar(atual, 'feijão separado').pedido;
    const pagamento = avancar(modalidade, 'retirada').pedido;
    const resumo = avancar(pagamento, 'PIX').pedido;
    expect(resumo).toMatchObject({ etapa: 'confirmacao', estado: 'rascunho' });
    expect(resumo.itens[0]?.observacoes).toContain('feijão separado');
    expect(avancar(resumo, 'CONFIRMAR').pedido.estado).toBe('aguardando_revisao');
  });
});
