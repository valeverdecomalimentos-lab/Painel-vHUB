import { describe, expect, it } from 'vitest';
import {
  configuracaoIaPedidoInicial,
  validarConfiguracaoIaPedido,
  validarInterpretacaoIaPedido,
  validarTesteIaPedido,
  validarEndpointLocalIa,
} from './ia-pedido';
import { validarResultadoPedidoOperacao, validarEntradaRevisaoPedido } from './pedidos-atendimento';
import { diagnosticoIa } from './diagnostico-ia';
import { validarModelosGemini } from './modelos-ia';
describe('Contratos de IA e revisão do pedido', () => {
  it('recusa chave/URL no campo modelo e valida catálogo e diagnóstico sem texto bruto', () => {
    for (const modelo of ['AQ.chave-sintetica', 'AIzaChaveSintetica', 'https://example.com/modelo'])
      expect(() =>
        validarConfiguracaoIaPedido({ ...configuracaoIaPedidoInicial(), modelo }),
      ).toThrow();
    const diagnostico = diagnosticoIa('COTA_EXCEDIDA');
    expect(validarTesteIaPedido({ disponivel: false, diagnostico })).toEqual({
      disponivel: false,
      diagnostico,
    });
    expect(() =>
      validarTesteIaPedido({
        disponivel: false,
        diagnostico: { ...diagnostico, mensagem: 'erro bruto' },
      }),
    ).toThrow();
    expect(() =>
      validarModelosGemini([
        { id: 'gemini-sintetico', nome: 'Modelo' },
        { id: 'gemini-sintetico', nome: 'Duplicado' },
      ]),
    ).toThrow();
    expect(() => validarModelosGemini([{ id: 'AQ.chave-sintetica', nome: 'Modelo' }])).toThrow();
  });
  it('mantém configuração antiga e aceita modelo local colon/tag', () => {
    const anterior: Record<string, unknown> = { ...configuracaoIaPedidoInicial() };
    delete anterior['endpointLocal'];
    expect(validarConfiguracaoIaPedido(anterior).provedor).toBe('gemini');
    expect(
      validarConfiguracaoIaPedido({
        ...configuracaoIaPedidoInicial(),
        provedor: 'local',
        modelo: 'modelo:7b',
        habilitada: true,
      }).modelo,
    ).toBe('modelo:7b');
    expect(() =>
      validarConfiguracaoIaPedido({
        ...configuracaoIaPedidoInicial(),
        provedor: 'local',
        modelo: 'modelo:cloud',
      }),
    ).toThrow();
  });
  it.each([
    'https://example.com/v1',
    'http://192.168.1.10:11434/v1',
    'http://127.0.0.1.evil.test/v1',
    'http://usuario:senha@localhost/v1',
    'http://localhost/v1?key=segredo',
    'http://2130706433/v1',
    'http://127.0.0.1:99999/v1',
  ])('recusa endpoint não local ou adulterado %s', (url) => {
    expect(() => validarEndpointLocalIa(url)).toThrow();
  });
  it('normaliza localhost para literal loopback sem DNS', () => {
    expect(validarEndpointLocalIa('http://localhost:1234/v1/')).toBe('http://127.0.0.1:1234/v1');
    expect(validarEndpointLocalIa('http://[::1]:11434/v1')).toBe('http://[::1]:11434/v1');
  });
  it('começa desligado e exige modelo e limites válidos', () => {
    const config = configuracaoIaPedidoInicial();
    expect(config.habilitada).toBe(false);
    expect(() => validarConfiguracaoIaPedido({ ...config, habilitada: true })).toThrow();
    expect(() => validarConfiguracaoIaPedido({ ...config, maxConsultasDia: 0 })).toThrow();
    expect(() => validarConfiguracaoIaPedido({ ...config, modelo: '../modelo' })).toThrow();
  });
  it('teste aceita somente envelope e booleano, sem cast de dados desconhecidos', () => {
    expect(
      validarResultadoPedidoOperacao(
        { ok: true, valor: { disponivel: false } },
        validarTesteIaPedido,
      ),
    ).toEqual({ ok: true, valor: { disponivel: false } });
    for (const valor of [
      { ok: true, valor: { disponivel: 'sim' } },
      { ok: true, valor: { disponivel: true, chave: 'secreta' } },
      { ok: true, valor: { disponivel: true }, extra: 1 },
    ])
      expect(() => validarResultadoPedidoOperacao(valor, validarTesteIaPedido)).toThrow();
  });
  it('recusa revisão negativa, ação desconhecida e schema de IA adulterado', () => {
    expect(() => validarEntradaRevisaoPedido({ id: 'p', revisao: -1, acao: 'aprovar' })).toThrow();
    expect(() => validarEntradaRevisaoPedido({ id: 'p', revisao: 1, acao: 'imprimir' })).toThrow();
    expect(() =>
      validarInterpretacaoIaPedido({
        exigeHumano: false,
        escolhas: [{ campo: 'preco', valor: '1', trecho: '1' }],
      }),
    ).toThrow();
  });
});
