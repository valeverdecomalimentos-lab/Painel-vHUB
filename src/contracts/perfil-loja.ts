import type { ResultadoOperacao } from './operacoes-integracoes';
import type { ImagemCardapio, ImagemCardapioImportada } from './configuracao-atendimento';

export const PERFIL_LOJA_OBTER = 'loja:perfil:obter';
export const PERFIL_LOJA_SALVAR = 'loja:perfil:salvar';
export const PERFIL_LOJA_IMPORTAR_LOGO = 'loja:perfil:importar-logo';
export const CARDAPIO_IMPRIMIR = 'loja:cardapio:imprimir';
export const IMPRESSORAS_LISTAR = 'loja:impressoras:listar';
export type ImpressoraDisponivel = Readonly<{ nome: string; nomeExibido: string }>;
export type PerfilLoja = Readonly<{
  nomeLoja: string;
  documento: string;
  telefone: string;
  whatsapp: string;
  email: string;
  endereco: string;
  horario: string;
  mensagemRodape: string;
  paleta: 'padrao' | 'verde' | 'azul';
  formatoImpressao: '80mm' | 'a4';
  impressoraNome: string | null;
  impressaoAutomaticaPedidos?: boolean;
  logo: ImagemCardapio | null;
}>;
export type EstadoPerfilLoja = Readonly<{ perfil: PerfilLoja; logoPreviewDataUrl: string | null }>;
export type ResultadoImpressaoCardapio = Readonly<{ estado: 'enviada_impressora' | 'cancelada' }>;
export interface ConfiguracaoPerfilLoja {
  obterPerfilLoja(lojaId: string): Promise<PerfilLoja>;
  salvarPerfilLoja(lojaId: string, perfil: PerfilLoja): Promise<void>;
}

export function criarPerfilLoja(nomeLoja = 'vHUB'): PerfilLoja {
  return {
    nomeLoja,
    documento: '',
    telefone: '',
    whatsapp: '',
    email: '',
    endereco: '',
    horario: '',
    mensagemRodape: '',
    paleta: 'padrao',
    formatoImpressao: '80mm',
    impressoraNome: null,
    logo: null,
  };
}
export function validarPerfilLoja(valor: unknown): PerfilLoja {
  if (!registro(valor)) throw new Error('Perfil da loja inválido.');
  const limites = {
    nomeLoja: 80,
    documento: 30,
    telefone: 32,
    whatsapp: 32,
    email: 120,
    endereco: 240,
    horario: 240,
    mensagemRodape: 240,
  };
  const chaves = [...Object.keys(limites), 'paleta', 'formatoImpressao', 'logo'];
  if (
    !chaves.every((c) => Object.hasOwn(valor, c)) ||
    Object.keys(valor).some(
      (c) => ![...chaves, 'impressoraNome', 'impressaoAutomaticaPedidos'].includes(c),
    )
  )
    throw new Error('Campos do perfil inválidos.');
  const campos = Object.fromEntries(
    Object.entries(limites).map(([c, limite]) => {
      const v = valor[c];
      if (
        typeof v !== 'string' ||
        v.trim().length > limite ||
        Array.from(v).some((c) => c.charCodeAt(0) < 32)
      )
        throw new Error('Revise os textos do perfil da loja.');
      return [c, v.trim()];
    }),
  ) as Pick<PerfilLoja, keyof typeof limites>;
  if (!campos.nomeLoja || (campos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email)))
    throw new Error('Informe nome da loja e um e-mail válido, se preenchido.');
  const paleta = valor['paleta'];
  const formatoImpressao = valor['formatoImpressao'];
  if (paleta !== 'padrao' && paleta !== 'verde' && paleta !== 'azul')
    throw new Error('Paleta inválida.');
  if (formatoImpressao !== '80mm' && formatoImpressao !== 'a4')
    throw new Error('Formato de impressão inválido.');
  return {
    ...campos,
    ...validarPoliticaImpressao(valor),
    paleta,
    formatoImpressao,
    logo: validarLogo(valor['logo']),
    impressoraNome: impressoraDoPerfil(valor),
  };
}

function validarPoliticaImpressao(
  valor: Record<string, unknown>,
): Pick<PerfilLoja, 'impressaoAutomaticaPedidos'> {
  const automatica = valor['impressaoAutomaticaPedidos'];
  if (automatica !== undefined && typeof automatica !== 'boolean')
    throw new Error('Política de impressão automática inválida.');
  if (automatica === true && impressoraDoPerfil(valor) === null)
    throw new Error('Selecione uma impressora para ativar a impressão automática.');
  return automatica === undefined ? {} : { impressaoAutomaticaPedidos: automatica };
}
function impressoraDoPerfil(valor: Record<string, unknown>): string | null {
  return validarNomeImpressora(
    Object.hasOwn(valor, 'impressoraNome') ? valor['impressoraNome'] : null,
  );
}
export function validarNomeImpressora(valor: unknown): string | null {
  if (valor === null) return null;
  if (
    typeof valor !== 'string' ||
    !valor.trim() ||
    valor.length > 256 ||
    Array.from(valor).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw new Error('Nome de impressora inválido.');
  return valor;
}
export function validarListaImpressoras(valor: unknown): readonly ImpressoraDisponivel[] {
  if (!Array.isArray(valor) || valor.length > 200)
    throw new Error('Lista de impressoras inválida.');
  const impressoras = valor.map((p: unknown) => {
    if (!registro(p) || Object.keys(p).length !== 2) throw new Error('Impressora inválida.');
    const nome = validarNomeImpressora(p['nome']);
    const nomeExibido = validarNomeImpressora(p['nomeExibido']);
    if (!nome || !nomeExibido) throw new Error('Impressora inválida.');
    return { nome, nomeExibido };
  });
  if (new Set(impressoras.map((p) => p.nome)).size !== impressoras.length)
    throw new Error('Lista de impressoras ambígua.');
  return impressoras;
}
export function validarResultadoImpressoras(
  valor: unknown,
): ResultadoOperacao<readonly ImpressoraDisponivel[]> {
  return validarResultado(valor, validarListaImpressoras);
}
function validarLogo(valor: unknown): ImagemCardapio | null {
  if (valor === null) return null;
  if (
    !registro(valor) ||
    Object.keys(valor).length !== 2 ||
    typeof valor['arquivoId'] !== 'string' ||
    !/^[a-f\d-]{36}\.(?:jpe?g|png|webp)$/.test(valor['arquivoId']) ||
    typeof valor['nomeArquivo'] !== 'string' ||
    !valor['nomeArquivo'].trim() ||
    valor['nomeArquivo'].length > 180 ||
    /[\\/\r\n]/.test(valor['nomeArquivo'])
  )
    throw new Error('Logo inválida.');
  return { arquivoId: valor['arquivoId'], nomeArquivo: valor['nomeArquivo'] };
}
function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
function dataUrl(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length <= 6_000_000 &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z\d+/]+={0,2}$/.test(valor)
  );
}
export function validarResultadoPerfilLoja(valor: unknown): ResultadoOperacao<EstadoPerfilLoja> {
  return validarResultado(valor, (v) => {
    if (
      !registro(v) ||
      Object.keys(v).length !== 2 ||
      !Object.hasOwn(v, 'perfil') ||
      !(v['logoPreviewDataUrl'] === null || dataUrl(v['logoPreviewDataUrl']))
    )
      throw new Error('Estado do perfil inválido.');
    return { perfil: validarPerfilLoja(v['perfil']), logoPreviewDataUrl: v['logoPreviewDataUrl'] };
  });
}
export function validarResultadoLogoLoja(
  valor: unknown,
): ResultadoOperacao<ImagemCardapioImportada | null> {
  return validarResultado(valor, (v) => {
    if (v === null) return null;
    if (!registro(v) || Object.keys(v).length !== 3 || !dataUrl(v['previewDataUrl']))
      throw new Error('Prévia da logo inválida.');
    const logo = validarLogo({ arquivoId: v['arquivoId'], nomeArquivo: v['nomeArquivo'] });
    if (logo === null) throw new Error('Logo ausente.');
    return { ...logo, previewDataUrl: v['previewDataUrl'] };
  });
}
export function validarResultadoImpressao(
  valor: unknown,
): ResultadoOperacao<ResultadoImpressaoCardapio> {
  return validarResultado(valor, (v) => {
    if (
      !registro(v) ||
      Object.keys(v).length !== 1 ||
      (v['estado'] !== 'enviada_impressora' && v['estado'] !== 'cancelada')
    )
      throw new Error('Resultado de impressão inválido.');
    return { estado: v['estado'] };
  });
}
function validarResultado<T>(valor: unknown, ler: (v: unknown) => T): ResultadoOperacao<T> {
  if (!registro(valor) || Object.keys(valor).length !== 2) throw new Error('Resposta inválida.');
  if (valor['ok'] === true && Object.hasOwn(valor, 'valor'))
    return { ok: true, valor: ler(valor['valor']) };
  if (valor['ok'] !== false) throw new Error('Falha inválida.');
  return { ok: false, erro: validarErro(valor['erro']) };
}
function validarErro(erro: unknown): Readonly<{ codigo: string; mensagem: string }> {
  if (
    !registro(erro) ||
    Object.keys(erro).length !== 2 ||
    typeof erro['codigo'] !== 'string' ||
    !erro['codigo'] ||
    erro['codigo'].length > 80 ||
    typeof erro['mensagem'] !== 'string' ||
    !erro['mensagem'] ||
    erro['mensagem'].length > 240
  )
    throw new Error('Falha inválida.');
  return { codigo: erro['codigo'], mensagem: erro['mensagem'] };
}
