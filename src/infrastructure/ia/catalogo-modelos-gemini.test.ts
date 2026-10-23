import { describe, expect, it, vi } from 'vitest';
import { CatalogoModelosGemini } from './catalogo-modelos-gemini';
const cofre = { obter: () => Promise.resolve('chave-sintetica') };
function modelo(id: string, metodos = ['generateContent']) {
  return { name: `models/${id}`, displayName: id, supportedGenerationMethods: metodos };
}
describe('Catálogo Gemini sem rede real', () => {
  it('lista opções de texto atuais, remove multimídia e usa chave somente no header', async () => {
    const requisitar = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [
            modelo('gemini-2.5-flash-lite'),
            modelo('gemini-3.5-flash-lite'),
            modelo('gemini-3.8-flash'),
            modelo('gemini-3.1-pro-preview'),
            modelo('gemini-3.8-flash-tts'),
            modelo('gemini-3-pro-image'),
            modelo('gemini-embedding', ['embedContent']),
            modelo('gemini-nano-banana-2.1'),
          ],
        }),
      ),
    );
    const resultado = await new CatalogoModelosGemini(cofre, requisitar).listar();
    expect(resultado.map((m) => m.id)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.1-pro-preview',
    ]);
    expect(requisitar.mock.calls[0]?.[0]).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    );
    expect(requisitar.mock.calls[0]?.[1]).toMatchObject({
      headers: { 'x-goog-api-key': 'chave-sintetica' },
      redirect: 'error',
    });
    expect(requisitar.mock.calls[0]?.[0]).not.toContain('chave-sintetica');
  });
  it('pagina sem duplicar IDs nem transformar token em endpoint', async () => {
    const requisitar = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ models: [modelo('gemini-3.8-flash')], nextPageToken: 'pagina+dois=' }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ models: [modelo('gemini-3.8-flash'), modelo('gemini-3.5-flash-lite')] }),
        ),
      );
    expect(await new CatalogoModelosGemini(cofre, requisitar).listar()).toHaveLength(2);
    const argumentoUrl = requisitar.mock.calls[1]?.[0];
    expect(typeof argumentoUrl).toBe('string');
    const url = new URL(typeof argumentoUrl === 'string' ? argumentoUrl : '');
    expect(url.hostname).toBe('generativelanguage.googleapis.com');
    expect(url.searchParams.get('pageToken')).toBe('pagina+dois=');
  });
  it.each([
    [401, 'AUTENTICACAO_RECUSADA'],
    [403, 'AUTENTICACAO_RECUSADA'],
    [429, 'COTA_EXCEDIDA'],
    [503, 'SERVICO_INDISPONIVEL'],
  ] as const)('classifica HTTP %s sem expor corpo nem retry', async (status, codigo) => {
    const requisitar = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('SEGREDO-BRUTO', { status }));
    await expect(new CatalogoModelosGemini(cofre, requisitar).listar()).rejects.toMatchObject({
      codigo,
    });
    expect(requisitar).toHaveBeenCalledTimes(1);
  });
  it('sem chave não acessa rede', async () => {
    const requisitar = vi.fn<typeof fetch>();
    await expect(
      new CatalogoModelosGemini({ obter: () => Promise.resolve(null) }, requisitar).listar(),
    ).rejects.toMatchObject({ codigo: 'CHAVE_AUSENTE' });
    expect(requisitar).not.toHaveBeenCalled();
  });
  it('recusa catálogo com controle no nome e limita paginação repetida', async () => {
    const requisitar = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ models: [], nextPageToken: 'repetido' }))),
      );
    await expect(new CatalogoModelosGemini(cofre, requisitar).listar()).rejects.toMatchObject({
      codigo: 'CATALOGO_INVALIDO',
    });
    expect(requisitar).toHaveBeenCalledTimes(3);
    const invalido = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [{ ...modelo('gemini-3.8-flash'), displayName: 'Nome\ninválido' }],
        }),
      ),
    );
    await expect(new CatalogoModelosGemini(cofre, invalido).listar()).rejects.toMatchObject({
      codigo: 'CATALOGO_INVALIDO',
    });
  });
});
