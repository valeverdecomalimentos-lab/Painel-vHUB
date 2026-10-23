import type { ResultadoOperacao } from './operacoes-integracoes';
export { dataOperacionalAtendimento } from '../domains/atendimento/publicacao-cardapio';
export type { PublicacaoCardapio } from '../domains/atendimento/publicacao-cardapio';
import {
  validarPublicacaoCardapio,
  textoCardapioPublicado,
  type PublicacaoCardapio,
} from '../domains/atendimento/publicacao-cardapio';
import {
  criarMenuAtendimento,
  type ConfiguracaoMenuAtendimento,
} from '../domains/atendimento/menu-atendimento';
type PersonalizacaoMenu = Pick<ConfiguracaoMenuAtendimento, 'saudacao' | 'rotulos'>;
const CODIGOS_MENU = new Set(['cardapio', 'delivery', 'duvidas_atendente', 'outros']);

function extrairPersonalizacao(valor: Readonly<Record<string, unknown>>): PersonalizacaoMenu {
  const saudacao = valor['saudacao'];
  if (saudacao !== undefined && (typeof saudacao !== 'string' || saudacao.trim().length > 240)) {
    throw new Error('Saudação inválida.');
  }
  const rotulos = extrairRotulos(valor['rotulos']);
  return {
    ...(saudacao === undefined ? {} : { saudacao: saudacao.trim() }),
    ...(rotulos === undefined ? {} : { rotulos }),
  };
}

function extrairRotulos(valor: unknown): PersonalizacaoMenu['rotulos'] {
  if (valor === undefined) return undefined;
  if (!ehRegistro(valor)) throw new Error('Opções do menu inválidas.');
  return Object.fromEntries(
    Object.entries(valor).map(([codigo, rotulo]) => {
      if (
        !CODIGOS_MENU.has(codigo) ||
        typeof rotulo !== 'string' ||
        !rotulo.trim() ||
        rotulo.trim().length > 80 ||
        /[\r\n]/.test(rotulo)
      ) {
        throw new Error('Opções do menu inválidas.');
      }
      return [codigo, rotulo.trim()];
    }),
  );
}

export function obterPreviaMenuAtendimento(configuracao: EntradaConfiguracaoAtendimento): string {
  const resultado = criarMenuAtendimento(configuracao);
  if (!resultado.ok) throw new Error(resultado.error.mensagem);
  return resultado.value.texto;
}

export const ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL = 'atendimento:configuracao:obter';
export const ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL = 'atendimento:configuracao:salvar';
export const ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL = 'atendimento:cardapio:importar-imagem';

export type ImagemCardapio = Readonly<{
  arquivoId: string;
  nomeArquivo: string;
}>;

export type ImagemCardapioImportada = ImagemCardapio &
  Readonly<{
    previewDataUrl: string;
  }>;

export type EntradaConfiguracaoAtendimento = PersonalizacaoMenu &
  Readonly<{
    publicacaoCardapio?: PublicacaoCardapio | null;
    cardapioTexto?: string;
    cardapioImagem?: ImagemCardapio | null;
    nomeLoja: string;
  }>;

export type EstadoConfiguracaoAtendimento = PersonalizacaoMenu &
  Readonly<{
    publicacaoCardapio?: PublicacaoCardapio | null;
    cardapioTexto?: string;
    cardapioImagem?: ImagemCardapio | null;
    configurada: boolean;
    nomeLoja: string | null;
  }>;

export function validarEntradaConfiguracaoAtendimento(
  valor: unknown,
): EntradaConfiguracaoAtendimento {
  if (!ehRegistro(valor)) {
    throw new Error('Configuração de atendimento inválida.');
  }
  const { cardapioImagem, cardapioTexto, nomeLoja } = extrairEntrada(valor);
  const personalizacao = extrairPersonalizacao(valor);
  const nomeNormalizado = nomeLoja.trim();
  if (nomeNormalizado.length === 0 || nomeNormalizado.length > 80 || /[\r\n]/.test(nomeLoja)) {
    throw new Error('Nome operacional da loja inválido.');
  }
  const cardapioNormalizado = cardapioTexto?.trim();
  if (cardapioNormalizado !== undefined && cardapioNormalizado.length > 1_024)
    throw new Error('Cardápio diário inválido.');
  obterPreviaMenuAtendimento({ ...personalizacao, nomeLoja: nomeNormalizado });
  const publicacao = extrairPublicacao(valor);
  if (publicacao.publicacaoCardapio)
    textoCardapioPublicado(
      publicacao.publicacaoCardapio,
      cardapioNormalizado ?? '',
      !!cardapioImagem,
    );
  return {
    ...personalizacao,
    ...publicacao,
    ...(cardapioNormalizado === undefined ? {} : { cardapioTexto: cardapioNormalizado }),
    ...(cardapioImagem === undefined ? {} : { cardapioImagem }),
    nomeLoja: nomeNormalizado,
  };
}

export function validarEstadoConfiguracaoAtendimento(
  valor: unknown,
): EstadoConfiguracaoAtendimento {
  if (!ehEstadoBase(valor)) {
    throw new Error('Estado da configuração de atendimento inválido.');
  }

  const estado = extrairEstado(valor);
  return estado.configurada
    ? validarEstadoConfigurado(estado)
    : validarEstadoNaoConfigurado(estado);
}

export function validarResultadoConfiguracaoAtendimento(
  valor: unknown,
): ResultadoOperacao<EstadoConfiguracaoAtendimento> {
  if (!ehRegistro(valor) || typeof valor['ok'] !== 'boolean') {
    throw new Error('Resposta inválida no canal de configuração do atendimento.');
  }
  if (valor['ok']) {
    if (!ehRegistroExato(valor, ['ok', 'valor'])) {
      throw new Error('Resposta inválida no canal de configuração do atendimento.');
    }
    return { ok: true, valor: validarEstadoConfiguracaoAtendimento(valor['valor']) };
  }
  if (
    !ehRegistroExato(valor, ['erro', 'ok']) ||
    !ehRegistroExato(valor['erro'], ['codigo', 'mensagem'])
  ) {
    throw new Error('Resposta inválida no canal de configuração do atendimento.');
  }
  const codigo = valor['erro']['codigo'];
  const mensagem = valor['erro']['mensagem'];
  if (!ehTextoPreenchido(codigo) || !ehTextoPreenchido(mensagem)) {
    throw new Error('Resposta inválida no canal de configuração do atendimento.');
  }
  return { ok: false, erro: { codigo, mensagem } };
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function chavesEntradaValidas(chaves: readonly string[]): boolean {
  return chaves.includes('nomeLoja') && chaves.every((chave) => CHAVES_ENTRADA.has(chave));
}

const CHAVES_ENTRADA = new Set([
  'publicacaoCardapio',
  'cardapioImagem',
  'cardapioTexto',
  'nomeLoja',
  'saudacao',
  'rotulos',
]);

function extrairEntrada(valor: Readonly<Record<string, unknown>>): EntradaConfiguracaoAtendimento {
  const chaves = Object.keys(valor).sort();
  const nomeLoja = valor['nomeLoja'];
  const cardapioTexto = valor['cardapioTexto'];
  const cardapioImagem = valor['cardapioImagem'];
  if (!chavesEntradaValidas(chaves)) throw new Error('Configuração de atendimento inválida.');
  if (typeof nomeLoja !== 'string') throw new Error('Configuração de atendimento inválida.');
  if (!ehCardapio(cardapioTexto)) throw new Error('Configuração de atendimento inválida.');
  if (!ehImagemCardapioOuNula(cardapioImagem)) {
    throw new Error('Configuração de atendimento inválida.');
  }
  return {
    ...(cardapioImagem === undefined ? {} : { cardapioImagem }),
    ...(cardapioTexto === undefined ? {} : { cardapioTexto }),
    nomeLoja,
  };
}

function chavesEstadoValidas(chaves: readonly string[]): boolean {
  return (
    chaves.includes('configurada') &&
    chaves.includes('nomeLoja') &&
    chaves.every((chave) => CHAVES_ESTADO.has(chave))
  );
}

const CHAVES_ESTADO = new Set([
  'publicacaoCardapio',
  'cardapioImagem',
  'cardapioTexto',
  'configurada',
  'nomeLoja',
  'saudacao',
  'rotulos',
]);

function extrairEstado(valor: Readonly<Record<string, unknown>>): EstadoConfiguracaoAtendimento {
  const configurada = valor['configurada'];
  const cardapioTexto = valor['cardapioTexto'];
  const cardapioImagem = valor['cardapioImagem'];
  const nomeLoja = valor['nomeLoja'];
  const invalido =
    !chavesEstadoValidas(Object.keys(valor)) ||
    typeof configurada !== 'boolean' ||
    (nomeLoja !== null && typeof nomeLoja !== 'string') ||
    !ehCardapio(cardapioTexto) ||
    !ehImagemCardapioOuNula(cardapioImagem);
  if (invalido) throw new Error('Estado da configuração de atendimento inválido.');
  return {
    ...extrairPersonalizacao(valor),
    ...extrairPublicacao(valor),
    ...(cardapioImagem === undefined ? {} : { cardapioImagem }),
    ...(cardapioTexto === undefined ? {} : { cardapioTexto }),
    configurada,
    nomeLoja: typeof nomeLoja === 'string' ? nomeLoja : null,
  };
}

function validarEstadoNaoConfigurado(
  estado: EstadoConfiguracaoAtendimento,
): EstadoConfiguracaoAtendimento {
  if (estado.nomeLoja !== null)
    throw new Error('Estado da configuração de atendimento inconsistente.');
  return estado;
}

function validarEstadoConfigurado(
  estado: EstadoConfiguracaoAtendimento,
): EstadoConfiguracaoAtendimento {
  if (estado.nomeLoja === null)
    throw new Error('Estado da configuração de atendimento inconsistente.');
  const entrada = validarEntradaConfiguracaoAtendimento({
    ...(estado.publicacaoCardapio === undefined
      ? {}
      : { publicacaoCardapio: estado.publicacaoCardapio }),
    ...(estado.saudacao === undefined ? {} : { saudacao: estado.saudacao }),
    ...(estado.rotulos === undefined ? {} : { rotulos: estado.rotulos }),
    ...(estado.cardapioImagem === undefined ? {} : { cardapioImagem: estado.cardapioImagem }),
    ...(estado.cardapioTexto === undefined ? {} : { cardapioTexto: estado.cardapioTexto }),
    nomeLoja: estado.nomeLoja,
  });
  if (entrada.nomeLoja !== estado.nomeLoja) {
    throw new Error('Estado da configuração de atendimento inconsistente.');
  }
  return estado;
}

function ehCardapio(valor: unknown): valor is string | undefined {
  return valor === undefined || typeof valor === 'string';
}
function extrairPublicacao(valor: Readonly<Record<string, unknown>>) {
  const publicacao = validarPublicacaoCardapio(valor['publicacaoCardapio']);
  return publicacao === undefined ? {} : { publicacaoCardapio: publicacao };
}

function ehImagemCardapioOuNula(valor: unknown): valor is ImagemCardapio | null | undefined {
  if (valor === undefined || valor === null) return true;
  if (!ehRegistroExato(valor, ['arquivoId', 'nomeArquivo'])) return false;
  return (
    typeof valor['arquivoId'] === 'string' &&
    /^[a-f\d-]{36}\.(?:jpe?g|png|webp)$/.test(valor['arquivoId']) &&
    typeof valor['nomeArquivo'] === 'string' &&
    valor['nomeArquivo'].trim().length > 0 &&
    valor['nomeArquivo'].length <= 180 &&
    !/[\\/\r\n]/.test(valor['nomeArquivo'])
  );
}

function ehEstadoBase(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return (
    ehRegistro(valor) && Object.hasOwn(valor, 'configurada') && Object.hasOwn(valor, 'nomeLoja')
  );
}

function ehRegistroExato(
  valor: unknown,
  chavesEsperadas: readonly string[],
): valor is Readonly<Record<string, unknown>> {
  if (!ehRegistro(valor)) return false;
  const chaves = Object.keys(valor);
  return (
    chaves.length === chavesEsperadas.length &&
    chavesEsperadas.every((chave) => Object.hasOwn(valor, chave))
  );
}

function ehTextoPreenchido(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}
