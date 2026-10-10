import type { ValidadeBackupConsumer } from '../domains/consumer/validade-backup-consumer';
import { validarLinkDrive, type ResultadoOperacao } from './operacoes-integracoes';

export { avaliarValidadeBackupConsumer } from '../domains/consumer/validade-backup-consumer';

export const MONITOR_CONSUMER_OBTER = 'consumer:monitor:obter';
export const MONITOR_CONSUMER_SALVAR = 'consumer:monitor:salvar';
export const MONITOR_CONSUMER_VERIFICAR = 'consumer:monitor:verificar';

export type ConfiguracaoMonitorConsumer = Readonly<{
  link: string | null;
  consultaFinanceiraHabilitada: boolean;
}>;
export type EstadoMonitorConsumer = ConfiguracaoMonitorConsumer &
  Readonly<{
    verificadoEmMs: number | null;
    backupRemotoEmMs: number | null;
    backupImportadoEmMs: number | null;
    validade: ValidadeBackupConsumer;
    erro: string | null;
  }>;

export function validarConfiguracaoMonitorConsumer(valor: unknown): ConfiguracaoMonitorConsumer {
  if (
    !registro(valor) ||
    Object.keys(valor).some((k) => !['link', 'consultaFinanceiraHabilitada'].includes(k)) ||
    typeof valor['consultaFinanceiraHabilitada'] !== 'boolean'
  )
    throw new Error('Configuração da fonte inválida.');
  const link = valor['link'];
  if (link !== null && typeof link !== 'string') throw new Error('Configuração da fonte inválida.');
  return {
    link: !link?.trim() ? null : validarPastaDrive(link),
    consultaFinanceiraHabilitada: valor['consultaFinanceiraHabilitada'],
  };
}

function validarEstadoMonitorConsumer(valor: unknown): EstadoMonitorConsumer {
  if (
    !registroExato(valor, [
      'link',
      'consultaFinanceiraHabilitada',
      'verificadoEmMs',
      'backupRemotoEmMs',
      'backupImportadoEmMs',
      'validade',
      'erro',
    ])
  )
    throw new Error('Estado da fonte inválido.');
  const configuracao = validarConfiguracaoMonitorConsumer({
    link: valor['link'],
    consultaFinanceiraHabilitada: valor['consultaFinanceiraHabilitada'],
  });
  const validade = valor['validade'];
  const erro = valor['erro'];
  if (
    typeof validade !== 'string' ||
    !['vigente', 'vencido', 'data_desconhecida', 'data_futura'].includes(validade) ||
    (erro !== null && (typeof erro !== 'string' || erro.length > 240))
  )
    throw new Error('Estado da fonte inválido.');
  return {
    ...configuracao,
    validade: validade as ValidadeBackupConsumer,
    erro,
    verificadoEmMs: instante(valor['verificadoEmMs']),
    backupRemotoEmMs: instante(valor['backupRemotoEmMs']),
    backupImportadoEmMs: instante(valor['backupImportadoEmMs']),
  };
}

export function validarResultadoMonitorConsumer(
  valor: unknown,
): ResultadoOperacao<EstadoMonitorConsumer> {
  if (!registro(valor)) throw new Error('Resposta da fonte inválida.');
  if (valor['ok'] === true && registroExato(valor, ['ok', 'valor']))
    return { ok: true, valor: validarEstadoMonitorConsumer(valor['valor']) };
  if (
    valor['ok'] !== false ||
    !registroExato(valor, ['ok', 'erro']) ||
    !registroExato(valor['erro'], ['codigo', 'mensagem'])
  )
    throw new Error('Resposta da fonte inválida.');
  const { codigo, mensagem } = valor['erro'];
  if (!textoValido(codigo, 80) || !textoValido(mensagem, 1024))
    throw new Error('Resposta da fonte inválida.');
  return { ok: false, erro: { codigo, mensagem } };
}

function instante(valor: unknown): number | null {
  if (valor === null) return null;
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0)
    throw new Error('Data da fonte inválida.');
  return valor;
}
function textoValido(valor: unknown, limite: number): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0 && valor.length <= limite;
}
function validarPastaDrive(link: string): string {
  const normalizado = validarLinkDrive(link);
  const url = new URL(normalizado);
  if (
    url.protocol !== 'https:' ||
    url.host !== 'drive.google.com' ||
    url.username ||
    url.password ||
    !/^\/drive\/folders\/[\w-]{10,200}\/?$/.test(url.pathname)
  )
    throw new Error('Use o link HTTPS da pasta do Drive para verificar atualizações diariamente.');
  return normalizado;
}
function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
function registroExato(
  valor: unknown,
  chaves: readonly string[],
): valor is Record<string, unknown> {
  return (
    registro(valor) &&
    Object.keys(valor).length === chaves.length &&
    chaves.every((chave) => Object.hasOwn(valor, chave))
  );
}
