import type { ResultadoOperacao } from './operacoes-integracoes';

export const ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL = 'atendimento:configuracao:obter';
export const ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL = 'atendimento:configuracao:salvar';

export type EntradaConfiguracaoAtendimento = Readonly<{ nomeLoja: string }>;

export type EstadoConfiguracaoAtendimento = Readonly<{
  configurada: boolean;
  nomeLoja: string | null;
}>;

export function validarEntradaConfiguracaoAtendimento(
  valor: unknown,
): EntradaConfiguracaoAtendimento {
  if (!ehRegistro(valor)) {
    throw new Error('Configuração de atendimento inválida.');
  }
  const chaves = Object.keys(valor);
  const nomeLoja = valor['nomeLoja'];
  if (chaves.length !== 1 || chaves[0] !== 'nomeLoja' || typeof nomeLoja !== 'string') {
    throw new Error('Configuração de atendimento inválida.');
  }
  const nomeNormalizado = nomeLoja.trim();
  if (nomeNormalizado.length === 0 || nomeNormalizado.length > 80 || /[\r\n]/.test(nomeLoja)) {
    throw new Error('Nome operacional da loja inválido.');
  }
  return { nomeLoja: nomeNormalizado };
}

export function validarEstadoConfiguracaoAtendimento(
  valor: unknown,
): EstadoConfiguracaoAtendimento {
  if (!ehRegistroExato(valor, ['configurada', 'nomeLoja'])) {
    throw new Error('Estado da configuração de atendimento inválido.');
  }

  const configurada = valor['configurada'];
  const nomeLoja = valor['nomeLoja'];
  if (typeof configurada !== 'boolean') {
    throw new Error('Estado da configuração de atendimento inválido.');
  }
  if (!configurada && nomeLoja === null) return { configurada, nomeLoja };
  if (configurada && typeof nomeLoja === 'string') {
    const nomeValidado = validarEntradaConfiguracaoAtendimento({ nomeLoja }).nomeLoja;
    if (nomeValidado === nomeLoja) return { configurada, nomeLoja };
  }
  throw new Error('Estado da configuração de atendimento inconsistente.');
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
