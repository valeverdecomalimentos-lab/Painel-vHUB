import { describe, expect, it } from 'vitest';
import { criarPedidoAssistido } from './pedido-assistido';
import { aplicarEscolhasIa } from './aplicar-escolhas-ia';
import { avancarPedidoAssistido } from './avancar-pedido';
import { resolverOpcaoAproximada } from './opcao-aproximada-pedido';

const prato = {
  id: 'p',
  nome: 'Bisteca Suína',
  publicado: true,
  acompanhamentos: ['Arroz', 'Feijão'],
  incluiGuarnicao: true,
  opcoesGuarnicao: ['Batata frita', 'Aipim frito'],
  opcoesSalada: ['Verde', 'Mista'],
};
const pedido = criarPedidoAssistido('p', '2026-10-11', 1);
const mensagem = 'Quero duas quentinhas de Bisteca Suína com aipim e salada verde, feijão separado';
const escolhas = [
  { campo: 'prato', valor: '1', trecho: 'Bisteca Suína' },
  { campo: 'quantidade', valor: '2', trecho: 'duas' },
  { campo: 'formato', valor: 'QT', trecho: 'quentinhas' },
  { campo: 'guarnicao', valor: 'Aipim frito', trecho: 'aipim' },
  { campo: 'salada', valor: 'Verde', trecho: 'verde' },
  { campo: 'observacao', valor: 'feijão separado', trecho: 'feijão separado' },
];
function aplicar(selecoes = escolhas, texto = mensagem) {
  return aplicarEscolhasIa({
    pedido,
    pratos: [prato],
    mensagem: texto,
    escolhas: selecoes,
    agora: 2,
  });
}
describe('Escolhas da IA verificadas no domínio', () => {
  it('aceita erro próximo de uma opção única, rejeita empate e produto inexistente', () => {
    expect(resolverOpcaoAproximada(['Batata frita', 'Aipim frito'], 'bata fruta')).toBe(
      'Batata frita',
    );
    expect(
      resolverOpcaoAproximada(['Batata frita', 'Batata frito'], 'batata fritu'),
    ).toBeUndefined();
    expect(resolverOpcaoAproximada(['Batata frita', 'Aipim frito'], 'Macarrão')).toBeUndefined();
  });
  it.each(['não tenho pix', 'pix não tenho', 'pix, não tenho', 'pix. não tenho', 'talvez pix'])(
    'recusa negação/incerteza dentro do trecho inteiro retornado pela IA: %s',
    (frase) => {
      expect(
        aplicar(
          [...escolhas, { campo: 'pagamento', valor: 'pix', trecho: frase }],
          `${mensagem}, ${frase}`,
        ),
      ).toBeUndefined();
    },
  );
  it.each(['não tenho pix', 'talvez pix', 'se aceitar pix'])(
    'recusa preferência sugerida pela IA a partir de negação/incerteza: %s',
    (frase) => {
      expect(
        aplicar(
          [...escolhas, { campo: 'pagamento', valor: 'pix', trecho: 'pix' }],
          `${mensagem}, ${frase}`,
        ),
      ).toBeUndefined();
    },
  );
  it('valida modalidade e pagamento literais fora da ordem das perguntas sem confirmar', () => {
    const texto = `${mensagem}, vou buscar, PIX`;
    const resultado = aplicar(
      [
        { campo: 'modalidade', valor: 'retirada', trecho: 'buscar' },
        ...escolhas,
        { campo: 'pagamento', valor: 'pix', trecho: 'PIX' },
      ],
      texto,
    );
    expect(resultado).toMatchObject({
      estado: 'rascunho',
      etapa: 'confirmacao',
      modalidade: 'retirada',
      formaPagamento: 'pix',
    });
    expect(resultado?.liberadoManualmente).toBeUndefined();
    expect(
      aplicar([...escolhas, { campo: 'pagamento', valor: 'dinheiro', trecho: 'PIX' }], texto),
    ).toBeUndefined();
  });
  it('preenche opções publicadas, mantém observações e não confirma produção', () => {
    const resultado = aplicar();
    expect(resultado).toMatchObject({ estado: 'rascunho', etapa: 'modalidade', revisao: 1 });
    expect(resultado?.itens[0]).toMatchObject({
      quantidade: 2,
      formato: 'QT',
      guarnicao: 'Aipim frito',
      salada: 'Verde',
    });
    expect(resultado?.itens[0]?.observacoes).toContain('feijão separado');
  });
  it('recusa campos duplicados e escolha negada mesmo com evidência literal', () => {
    expect(aplicar([escolhas[0]!, escolhas[0]!])).toBeUndefined();
    expect(aplicar([escolhas[0]!], 'Quero sem Bisteca Suína')).toBeUndefined();
    expect(aplicar([escolhas[0]!], 'não quero Bisteca Suína')).toBeUndefined();
  });
  it('recusa alternativas ambíguas e observação reescrita sem negação', () => {
    expect(aplicar([escolhas[0]!], 'Bisteca Suína ou outro prato')).toBeUndefined();
    expect(
      aplicar([
        ...escolhas.slice(0, 5),
        { campo: 'observacao', valor: 'com feijão', trecho: 'feijão separado' },
      ]),
    ).toBeUndefined();
  });
  it('recusa prato inventado, opção inexistente e quantidade sem evidência', () => {
    expect(aplicar([{ ...escolhas[0]!, valor: '2' }])).toBeUndefined();
    expect(aplicar([escolhas[0]!, { ...escolhas[1]!, valor: '10' }])).toBeUndefined();
    expect(
      aplicar([...escolhas.slice(0, 3), { campo: 'salada', valor: 'Tomate', trecho: 'verde' }]),
    ).toBeUndefined();
  });
  it.each([
    ['EX', 'texto'],
    ['QT', 'pacote'],
    ['RF', 'perfeito'],
    ['Gigante', 'Gigante'],
  ])('não inventa formato %s a partir de %s', (valor, trecho) => {
    expect(
      aplicar([escolhas[0]!, { campo: 'formato', valor, trecho }], `Bisteca Suína ${trecho}`),
    ).toBeUndefined();
  });
  it.each(['Tenho alergia a leite', 'Sou intolerante à lactose', 'Preciso sem glúten'])(
    'restrição %s preservada exige revisão humana',
    (texto) => {
      const resultado = avancarPedidoAssistido(pedido, [prato], texto, 2);
      expect(resultado.exigeHumano).toBe(true);
      expect(resultado.pedido.observacoes).toBe(texto);
      expect(resultado.pedido.estado).toBe('rascunho');
    },
  );
  it('resumo não é aceito como formato e dúvida de preço chama humano', () => {
    const selecionado = avancarPedidoAssistido(pedido, [prato], '1', 2).pedido;
    expect(avancarPedidoAssistido(selecionado, [prato], 'resumo', 3).pedido.etapa).toBe(
      'quantidade',
    );
    expect(avancarPedidoAssistido(selecionado, [prato], 'Quanto custa?', 3).exigeHumano).toBe(true);
  });
});
