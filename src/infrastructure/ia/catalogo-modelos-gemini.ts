import { validarModelosGemini, modeloGeminiValido, type ModeloGemini } from '@contracts/modelos-ia';
import { FalhaConsultaIa, falhaHttpIa } from './falhas-consulta-ia';
import { descartarRespostaIa, lerRespostaIa } from './resposta-http-ia';

export class CatalogoModelosGemini {
  constructor(
    private readonly cofre: Readonly<{ obter: (provedor: 'gemini') => Promise<string | null> }>,
    private readonly requisitar: typeof fetch = fetch,
  ) {}
  async listar(): Promise<readonly ModeloGemini[]> {
    let chave: string | null;
    try {
      chave = await this.cofre.obter('gemini');
    } catch {
      throw new FalhaConsultaIa('COFRE_INDISPONIVEL');
    }
    if (!chave) throw new FalhaConsultaIa('CHAVE_AUSENTE');
    const sinal = AbortSignal.timeout(8000);
    const modelos = new Map<string, ModeloGemini>();
    let token = '';
    for (let pagina = 0; pagina < 3; pagina++) {
      const url = new URL('https://generativelanguage.googleapis.com/v1beta/models');
      url.searchParams.set('pageSize', '1000');
      if (token) url.searchParams.set('pageToken', token);
      const json = await this.pagina(url, chave, sinal);
      for (const modelo of json.modelos) modelos.set(modelo.id, modelo);
      token = json.token;
      if (!token) return conferirCatalogo([...modelos.values()].sort(ordenarModelos));
    }
    throw new FalhaConsultaIa('CATALOGO_INVALIDO');
  }
  private async pagina(url: URL, chave: string, signal: AbortSignal) {
    try {
      const resposta = await this.requisitar(url.toString(), {
        headers: { 'x-goog-api-key': chave },
        signal,
        redirect: 'error',
      });
      if (!resposta.ok) {
        await descartarRespostaIa(resposta);
        throw falhaHttpIa(resposta.status);
      }
      const json = JSON.parse(await lerRespostaIa(resposta, 262144)) as Record<string, unknown>;
      if (!Array.isArray(json['models']) || json['models'].length > 1000)
        throw new FalhaConsultaIa('CATALOGO_INVALIDO');
      const token = json['nextPageToken'] ?? '';
      if (
        typeof token !== 'string' ||
        token.length > 1024 ||
        Array.from(token).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
      )
        throw new FalhaConsultaIa('CATALOGO_INVALIDO');
      const modelos = json['models']
        .map(extrairModeloTexto)
        .filter((m): m is ModeloGemini => m !== undefined);
      return { modelos, token };
    } catch (erro) {
      if (signal.aborted) throw new FalhaConsultaIa('TEMPO_EXCEDIDO');
      if (erro instanceof FalhaConsultaIa) throw erro;
      if (erro instanceof SyntaxError) throw new FalhaConsultaIa('CATALOGO_INVALIDO');
      throw new FalhaConsultaIa('REDE_INDISPONIVEL');
    }
  }
}
function extrairModeloTexto(valor: unknown): ModeloGemini | undefined {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return;
  const m = valor as Record<string, unknown>;
  const id = typeof m['name'] === 'string' ? m['name'].replace(/^models\//, '') : '';
  const metodos = m['supportedGenerationMethods'];
  if (
    !modeloGeminiValido(id) ||
    !Array.isArray(metodos) ||
    !metodos.includes('generateContent') ||
    !/^gemini-(?:\d+(?:\.\d+)?-)?(?:flash(?:-lite)?|pro)(?:-[a-z\d-]+)?$/i.test(id) ||
    /(?:image|tts|audio|live|customtools|computer|research|robotics|transcribe|banana)/i.test(id)
  )
    return;
  const nome =
    typeof m['displayName'] === 'string' && m['displayName'].trim() ? m['displayName'] : id;
  return conferirCatalogo([{ id, nome }])[0];
}
function conferirCatalogo(valor: unknown): readonly ModeloGemini[] {
  try {
    return validarModelosGemini(valor);
  } catch {
    throw new FalhaConsultaIa('CATALOGO_INVALIDO');
  }
}
function ordenarModelos(a: ModeloGemini, b: ModeloGemini): number {
  const peso = (id: string) =>
    (/preview|exp/i.test(id) ? 10 : 0) +
    (id.includes('flash-lite') ? 0 : id.includes('flash') ? 1 : 2);
  const diferenca = peso(a.id) - peso(b.id);
  if (diferenca !== 0) return diferenca;
  const serie = (id: string) => Number(/^gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);
  const versao = serie(b.id) - serie(a.id);
  return versao !== 0 ? versao : a.id.localeCompare(b.id);
}
