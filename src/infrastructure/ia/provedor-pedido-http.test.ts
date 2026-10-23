import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configuracaoIaPedidoInicial,
  type ContextoInterpretacaoPedido,
} from '@contracts/ia-pedido';
import { ProvedorPedidoHttp } from './provedor-pedido-http';
import type { ContextoRespostaAtendimento } from '@contracts/continuidade-atendimento';

const registro = vi.hoisted(() => ({ avisar: vi.fn(), informar: vi.fn() }));
vi.mock('pino', () => ({ default: () => ({ warn: registro.avisar, info: registro.informar }) }));

const config = { ...configuracaoIaPedidoInicial(), modelo: 'gemini-sintetico', timeoutMs: 1000 };
const contexto: ContextoInterpretacaoPedido = {
  mensagem: 'Quero duas quentinhas',
  contextoLoja: '',
  regrasDia: '',
  etapa: 'quantidade',
  itemAtual: null,
  pratos: [],
};
const escolhas = {
  exigeHumano: false,
  escolhas: [{ campo: 'quantidade', valor: '2', trecho: 'duas' }],
};
const contextoAtendimento: ContextoRespostaAtendimento = {
  contextoLoja: 'Loja sintética',
  pergunta: 'o que acompanha',
  aguardandoLoja: true,
  pedidoConfirmado: false,
  itemAtual: null,
  pratos: [],
};
function gemini(texto: unknown = escolhas, finishReason = 'STOP') {
  return new Response(
    JSON.stringify({
      candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(texto) }] } }],
    }),
  );
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
describe('HTTP da IA sem rede real', () => {
  it.each(['gemini', 'openai', 'local'] as const)(
    'resposta contextual %s usa schema fechado sem alterar o contrato dos pedidos',
    async (tipo) => {
      const resposta = { acao: 'orientar_menu', numeroPrato: null };
      const corpo =
        tipo === 'gemini'
          ? gemini(resposta)
          : tipo === 'openai'
            ? new Response(
                JSON.stringify({
                  status: 'completed',
                  output: [
                    {
                      type: 'message',
                      content: [{ type: 'output_text', text: JSON.stringify(resposta) }],
                    },
                  ],
                }),
              )
            : new Response(
                JSON.stringify({
                  choices: [
                    { finish_reason: 'stop', message: { content: JSON.stringify(resposta) } },
                  ],
                }),
              );
      const obter = vi.fn().mockResolvedValue('chave-sintetica');
      const requisitar = vi.fn<typeof fetch>().mockResolvedValue(corpo);
      const provedor = new ProvedorPedidoHttp({ obter }, requisitar);
      expect(
        await provedor.responderAtendimento(
          {
            ...config,
            provedor: tipo,
            modelo: tipo === 'gemini' ? 'gemini-sintetico' : 'modelo-sintetico',
          },
          contextoAtendimento,
        ),
      ).toEqual(resposta);
      const enviado = JSON.parse(requisitar.mock.calls[0]?.[1]?.body as string) as {
        generationConfig: { responseJsonSchema: object };
        response_format: { json_schema: { schema: object } };
        text: { format: { schema: object } };
      };
      const schema =
        tipo === 'gemini'
          ? enviado.generationConfig.responseJsonSchema
          : tipo === 'openai'
            ? enviado.text.format.schema
            : enviado.response_format.json_schema.schema;
      expect(schema).toMatchObject({
        additionalProperties: false,
        required: ['acao', 'numeroPrato', 'informacoes'],
        properties: { numeroPrato: { type: ['integer', 'null'] } },
      });
      if (tipo === 'local') expect(obter).not.toHaveBeenCalled();
    },
  );
  it.each([
    { acao: 'inventar', numeroPrato: null },
    { acao: 'acolher', numeroPrato: null, texto: 'valor inventado' },
    { acao: 'sugerir_prato', numeroPrato: 99 },
    { acao: 'acolher' },
  ])('recusa resposta contextual inválida %# sem liberar texto do modelo', async (resposta) => {
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(gemini(resposta));
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve('chave') }, requisitar);
    expect(await provedor.responderAtendimento(config, contextoAtendimento)).toBeUndefined();
    expect(requisitar).toHaveBeenCalledOnce();
  });
  it.each([
    [400, 'REQUISICAO_RECUSADA'],
    [401, 'AUTENTICACAO_RECUSADA'],
    [404, 'MODELO_NAO_ENCONTRADO'],
    [429, 'COTA_EXCEDIDA'],
    [503, 'SERVICO_INDISPONIVEL'],
  ] as const)('teste mostra causa HTTP %s sem corpo/chave nem retry', async (status, codigo) => {
    const requisitar = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('SEGREDO-BRUTO', { status }));
    const provedor = new ProvedorPedidoHttp(
      { obter: () => Promise.resolve('CHAVE-SINTETICA') },
      requisitar,
    );
    const resultado = await provedor.testar(config, contexto);
    expect(resultado).toMatchObject({ disponivel: false, diagnostico: { codigo } });
    expect(JSON.stringify([resultado, registro.avisar.mock.calls])).not.toMatch(
      /SEGREDO-BRUTO|CHAVE-SINTETICA/,
    );
    expect(requisitar).toHaveBeenCalledTimes(1);
  });
  it('classifica limite de saída e ignora partes de pensamento sem tratar como escolhas', async () => {
    const requisitar = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(gemini(escolhas, 'MAX_TOKENS'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: {
                  parts: [
                    { thought: true, text: 'pensamento não aplicar' },
                    { text: JSON.stringify(escolhas) },
                  ],
                },
              },
            ],
          }),
        ),
      );
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve('chave') }, requisitar);
    expect(await provedor.testar(config, contexto)).toMatchObject({
      disponivel: false,
      diagnostico: { codigo: 'SAIDA_INCOMPLETA' },
    });
    expect(
      await provedor.interpretar({ ...config, modelo: 'gemini-3.5-flash-lite' }, contexto),
    ).toEqual(escolhas);
    expect(JSON.parse(requisitar.mock.calls[1]?.[1]?.body as string)).toMatchObject({
      generationConfig: { thinkingConfig: { thinkingLevel: 'low' } },
    });
  });
  it('Flash 2.5 limita pensamento e chave no modelo não é enviada à rede', async () => {
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(gemini());
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve('chave') }, requisitar);
    expect(await provedor.interpretar({ ...config, modelo: 'gemini-2.5-flash' }, contexto)).toEqual(
      escolhas,
    );
    expect(JSON.parse(requisitar.mock.calls[0]?.[1]?.body as string)).toMatchObject({
      generationConfig: { thinkingConfig: { thinkingBudget: 0 } },
    });
    requisitar.mockClear();
    expect(
      await provedor.testar({ ...config, modelo: 'AQ.chave-sintetica' }, contexto),
    ).toMatchObject({ disponivel: false, diagnostico: { codigo: 'MODELO_INVALIDO' } });
    expect(requisitar).not.toHaveBeenCalled();
  });
  it('local compatível usa apenas loopback, não lê cofre nem envia chave', async () => {
    const obter = vi.fn().mockResolvedValue('nunca usar chave');
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(escolhas) } }],
        }),
      ),
    );
    const provedor = new ProvedorPedidoHttp({ obter }, requisitar);
    expect(
      await provedor.interpretar(
        {
          ...config,
          provedor: 'local',
          modelo: 'modelo:7b',
          endpointLocal: 'http://localhost:1234/v1',
        },
        contexto,
      ),
    ).toEqual(escolhas);
    expect(obter).not.toHaveBeenCalled();
    const [url, opcoes] = requisitar.mock.calls[0]!;
    expect(url).toBe('http://127.0.0.1:1234/v1/chat/completions');
    expect(opcoes?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(opcoes?.redirect).toBe('error');
    expect(JSON.parse(opcoes?.body as string)).toMatchObject({
      stream: false,
      response_format: { type: 'json_schema', json_schema: { strict: true } },
    });
  });
  it('local indisponível ou resposta com tools não muda para Gemini/nuvem', async () => {
    const obter = vi.fn();
    const requisitar = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('conexão recusada'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                finish_reason: 'stop',
                message: { tool_calls: [{ name: 'imprimir' }], content: JSON.stringify(escolhas) },
              },
            ],
          }),
        ),
      );
    const provedor = new ProvedorPedidoHttp({ obter }, requisitar);
    for (let i = 0; i < 2; i++)
      expect(
        await provedor.interpretar({ ...config, provedor: 'local' }, contexto),
      ).toBeUndefined();
    expect(obter).not.toHaveBeenCalled();
    expect(
      requisitar.mock.calls.every(
        ([url]) => typeof url === 'string' && url.startsWith('http://127.0.0.1:11434/'),
      ),
    ).toBe(true);
  });
  it('Gemini usa endpoint fixo, chave no header, schema e resposta completa', async () => {
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(gemini());
    const provedor = new ProvedorPedidoHttp(
      { obter: () => Promise.resolve('chave-sintetica') },
      requisitar,
    );
    expect(await provedor.interpretar(config, contexto)).toEqual(escolhas);
    const [url, opcoes] = requisitar.mock.calls[0]!;
    expect(url).not.toContain('chave-sintetica');
    expect(opcoes?.headers).toMatchObject({ 'x-goog-api-key': 'chave-sintetica' });
    expect(opcoes?.redirect).toBe('error');
    expect(JSON.parse(opcoes?.body as string)).toMatchObject({
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 1024 },
    });
  });
  it('falha ao encerrar leitor mantém resultado e registra somente diagnóstico sanitizado', async () => {
    const resposta = gemini();
    const leitor = resposta.body!.getReader();
    vi.spyOn(leitor, 'cancel').mockRejectedValue(new Error('segredo-bruto-do-servidor'));
    vi.spyOn(resposta.body!, 'getReader').mockReturnValue(leitor);
    const provedor = new ProvedorPedidoHttp(
      { obter: () => Promise.resolve('chave-sintetica') },
      vi.fn<typeof fetch>().mockResolvedValue(resposta),
    );
    expect(await provedor.interpretar(config, contexto)).toEqual(escolhas);
    expect(registro.avisar).toHaveBeenCalledWith(
      { codigo: 'IA_PEDIDO_LIMPEZA_LEITOR' },
      'Não foi possível confirmar encerramento do leitor de resposta.',
    );
    expect(JSON.stringify(registro.avisar.mock.calls)).not.toContain('segredo-bruto-do-servidor');
  });
  it('OpenAI desabilita armazenamento e valida completed/output_text', async () => {
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'completed',
          output: [
            {
              type: 'message',
              content: [{ type: 'output_text', text: JSON.stringify(escolhas) }],
            },
          ],
        }),
      ),
    );
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve('chave') }, requisitar);
    expect(await provedor.interpretar({ ...config, provedor: 'openai' }, contexto)).toEqual(
      escolhas,
    );
    expect(requisitar.mock.calls[0]?.[0]).toBe('https://api.openai.com/v1/responses');
    expect(JSON.parse(requisitar.mock.calls[0]?.[1]?.body as string)).toMatchObject({
      store: false,
      text: { format: { strict: true, type: 'json_schema' } },
    });
  });
  it.each(['MAX_TOKENS', 'SAFETY', 'RECITATION'])(
    'não aceita resposta parcial %s',
    async (motivo) => {
      const provedor = new ProvedorPedidoHttp(
        { obter: () => Promise.resolve('chave') },
        vi.fn<typeof fetch>().mockResolvedValue(gemini(escolhas, motivo)),
      );
      expect(await provedor.interpretar(config, contexto)).toBeUndefined();
    },
  );
  it.each([
    new Response('falha', { status: 429 }),
    gemini({ exigeHumano: 'sim', escolhas: [] }),
    new Response('x'.repeat(65537)),
  ])('falhas de rede/schema/tamanho retornam fallback local', async (resposta) => {
    const provedor = new ProvedorPedidoHttp(
      { obter: () => Promise.resolve('chave') },
      vi.fn<typeof fetch>().mockResolvedValue(resposta),
    );
    expect(await provedor.interpretar(config, contexto)).toBeUndefined();
  });
  it('sem chave ou contexto excessivo não chama o serviço', async () => {
    const requisitar = vi.fn<typeof fetch>();
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve(null) }, requisitar);
    expect(await provedor.interpretar(config, contexto)).toBeUndefined();
    expect(
      await provedor.interpretar(config, { ...contexto, mensagem: 'x'.repeat(16001) }),
    ).toBeUndefined();
    expect(requisitar).not.toHaveBeenCalled();
  });
  it('timeout interrompe a requisição e não repete chamada', async () => {
    const requisitar = vi.fn<typeof fetch>().mockImplementation(
      (_url, opcoes) =>
        new Promise((_resolve, reject) => {
          opcoes?.signal?.addEventListener('abort', () => {
            reject(new Error('segredo bruto não deve ser logado'));
          });
        }),
    );
    const provedor = new ProvedorPedidoHttp({ obter: () => Promise.resolve('chave') }, requisitar);
    const resultado = provedor.interpretar(config, contexto);
    await vi.waitFor(() => {
      expect(requisitar).toHaveBeenCalledTimes(1);
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 1050);
    });
    expect(await resultado).toBeUndefined();
  });
});
