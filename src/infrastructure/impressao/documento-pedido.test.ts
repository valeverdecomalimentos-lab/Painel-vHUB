import { describe, expect, it } from 'vitest';
import { criarPerfilLoja } from '@contracts/perfil-loja';
import { criarPedidoAssistido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { criarDocumentoPedido } from './documento-pedido';
const pedido: PedidoAssistido = {
  ...criarPedidoAssistido(
    'false_987654321@lid_CODIGO_INTERNO',
    '2026-10-12',
    Date.UTC(2026, 9, 12, 12),
  ),
  estado: 'aprovado',
  etapa: 'confirmacao',
  modalidade: 'entrega',
  endereco: 'Rua Sintética, 10',
  formaPagamento: 'pix',
  observacoes: 'Separar embalagens',
  itens: [
    {
      prato: {
        id: 'b',
        nome: 'Bisteca',
        publicado: true,
        acompanhamentos: ['Arroz', 'Feijão'],
        incluiGuarnicao: true,
        opcoesGuarnicao: ['Batata frita', 'Aipim'],
        opcoesSalada: ['Verde', 'Mista'],
      },
      quantidade: 2,
      formato: 'QT',
      guarnicao: 'Aipim',
      salada: 'Verde',
      observacoes: 'Feijão separado; adicionar purê',
    },
  ],
};
const identidade = { nome: 'Cliente Sintético', telefone: '5511999999999' };
describe('comanda estruturada da cozinha', () => {
  it('rascunho com novo endereço parcial destaca a pendência e não imprime endereço antigo', () => {
    const html = criarDocumentoPedido(
      criarPerfilLoja(),
      { ...pedido, estado: 'rascunho', endereco: 'Rua Antiga, 10', enderecoPendente: 'Rua Nova' },
      identidade,
      null,
    );
    expect(html).toContain('Rua Nova · parcial, faltam número/bairro');
    expect(html).not.toContain('Rua Antiga, 10');
  });
  it('imprime declaração de troco ou pendência, sem calcular diferença e sem vazar ao trocar pagamento', () => {
    const dinheiro: PedidoAssistido = {
      ...pedido,
      somenteQuentinhas: true,
      formaPagamento: 'dinheiro',
      troco: 'Troco para R$ 50,00',
    };
    const html = criarDocumentoPedido(criarPerfilLoja(), dinheiro, identidade, null);
    expect(html).toContain('TROCO · CONFERIR');
    expect(html).toContain('Troco para R$ 50,00');
    const { troco: _troco, ...semTroco } = dinheiro;
    const parcial = criarDocumentoPedido(
      criarPerfilLoja(),
      { ...semTroco, liberadoManualmente: true },
      identidade,
      null,
    );
    expect(parcial).toContain('Não informado');
    expect(parcial).toContain('LIBERADO MANUALMENTE');
    const maquina = criarDocumentoPedido(
      criarPerfilLoja(),
      { ...dinheiro, formaPagamento: 'maquininha' },
      identidade,
      null,
    );
    expect(maquina).not.toContain('Troco para R$ 50,00');
  });
  it('identifica liberação humana e dados faltantes sem presumir entrega ou quantidade', () => {
    const parcial: PedidoAssistido = {
      ...pedido,
      liberadoManualmente: true,
      modalidade: null,
      formaPagamento: null,
      endereco: '',
      itens: pedido.itens.map((i) => ({
        ...i,
        quantidade: null,
        formato: null,
        guarnicao: null,
        salada: null,
      })),
    };
    const html = criarDocumentoPedido(criarPerfilLoja(), parcial, identidade, null);
    expect(html).toContain('LIBERADO MANUALMENTE PELA LOJA');
    expect(html).toContain('Sem confirmação final do cliente');
    expect(html).toContain('Quantidade não informada');
    expect(html).toContain('Formato não informado');
    expect(html).toContain('Não informada');
    expect(html).not.toContain('null un.');
    expect(html).not.toContain('>Entrega<');
    const { liberadoManualmente: _liberacao, ...semLiberacao } = parcial;
    expect(() => criarDocumentoPedido(criarPerfilLoja(), semLiberacao, identidade, null)).toThrow();
  });
  it('identifica rascunho impresso e aceita conteúdo parcial sem aprová-lo', () => {
    const rascunho: PedidoAssistido = {
      ...pedido,
      estado: 'rascunho',
      modalidade: null,
      formaPagamento: null,
    };
    const html = criarDocumentoPedido(criarPerfilLoja(), rascunho, identidade, null);
    expect(html).toContain('RASCUNHO · CONFERIR ANTES DO PREPARO');
    expect(html).toContain('RASCUNHO IMPRESSO PELA LOJA');
    expect(html).toContain('Não informada');
    const { solicitacaoInicial: _solicitacaoInicial, ...semConteudo } = rascunho;
    expect(() =>
      criarDocumentoPedido(criarPerfilLoja(), { ...semConteudo, itens: [] }, identidade, null),
    ).toThrow();
  });
  it('hortifruti imprime produtos/quantidades em linhas preservadas sem alternativas de refeições', () => {
    const html = criarDocumentoPedido(
      criarPerfilLoja(),
      {
        ...pedido,
        setor: 'hortifruti',
        solicitacaoInicial: 'Banana: 2 kg\nAbacaxi: 1 un',
        listaHortifruti: 'Banana: 2 kg\nAbacaxi: 1 un',
        itens: [],
      },
      identidade,
      null,
    );
    expect(html).toContain('PEDIDO · HORTIFRUTI');
    expect(html).toContain('Banana: 2 kg\nAbacaxi: 1 un');
    expect(html.split('Banana: 2 kg\nAbacaxi: 1 un')).toHaveLength(2);
    expect(html).toContain('white-space:pre-line');
    expect(html).not.toContain('Guarnição');
    expect(html).toContain('PIX · recebimento não confirmado');
  });
  it('reduz cabeçalho e identifica cliente, sem IDs internos nem alternativas não escolhidas', () => {
    const html = criarDocumentoPedido(
      { ...criarPerfilLoja('Loja Teste'), whatsapp: '5511888888888', email: 'loja@example.test' },
      pedido,
      identidade,
      'data:image/png;base64,AA==',
    );
    expect(html).toContain('max-width:24mm;max-height:11mm');
    expect(html).toContain('header h1{font-size:13px');
    expect(html).toContain('<strong>Cliente</strong>Cliente Sintético');
    expect(html).toContain('<strong>WhatsApp</strong>5511999999999');
    expect(html).toContain('width:72mm');
    for (const valor of [
      pedido.id,
      '@lid',
      'Conversa:',
      'Batata frita',
      'Mista',
      'loja@example.test',
    ])
      expect(html).not.toContain(valor);
    for (const rotulo of [
      'Prato',
      'Acompanhamento',
      'Guarnição',
      'Salada',
      'Modalidade',
      'Endereço de entrega',
      'Forma de pagamento',
    ])
      expect(html).toContain(`<strong>${rotulo}</strong>`);
    expect(html).toContain('PIX · recebimento não confirmado');
  });
  it('separa observações de cada prato e do pedido em caixas destacadas para impressão térmica', () => {
    const html = criarDocumentoPedido(criarPerfilLoja(), pedido, identidade, null);
    expect(html).toContain(
      '<p class="atencao"><strong>ATENÇÃO · ESTE PRATO</strong>Feijão separado; adicionar purê</p>',
    );
    expect(html).toContain(
      '<p class="atencao"><strong>ATENÇÃO · PEDIDO</strong>Separar embalagens</p>',
    );
    expect(html).toContain('border:2px solid black');
    expect(html).toContain('section p{margin:0 0 2mm');
    expect(html).not.toContain('<pre>');
  });
  it('escapa nome, itens e observações sem aceitar HTML, logo remota ou pedido não aprovado', () => {
    const html = criarDocumentoPedido(
      criarPerfilLoja(),
      { ...pedido, observacoes: '<script>texto</script>' },
      { ...identidade, nome: '<img onerror="x">' },
      null,
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img onerror=');
    expect(() =>
      criarDocumentoPedido(criarPerfilLoja(), pedido, identidade, 'https://example.test/logo.png'),
    ).toThrow();
    expect(() =>
      criarDocumentoPedido(
        criarPerfilLoja(),
        { ...pedido, estado: 'aguardando_revisao' },
        identidade,
        null,
      ),
    ).toThrow();
  });
  it('mantém pedidos anteriores sem pagamento legíveis e informa identidade ausente honestamente', () => {
    const { formaPagamento: _forma, ...anterior } = pedido;
    const html = criarDocumentoPedido(
      { ...criarPerfilLoja(), formatoImpressao: 'a4' },
      anterior,
      { nome: null, telefone: null },
      null,
    );
    expect(html).toContain('width:180mm');
    expect(html).toContain('Não informada · recebimento não confirmado');
    expect(html).toContain('Sem telefone verificado');
    expect(html).not.toContain('987654321');
    expect(
      criarDocumentoPedido(
        criarPerfilLoja(),
        anterior,
        { nome: null, telefone: identidade.telefone },
        null,
      ),
    ).toContain(`<strong>Cliente</strong>${identidade.telefone}`);
  });
});
