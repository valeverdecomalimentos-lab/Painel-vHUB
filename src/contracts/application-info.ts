export const APPLICATION_INFO_CHANNEL = 'application:info';

export type ApplicationInfo = Readonly<{
  version: string;
}>;

export function assertApplicationInfo(value: unknown): ApplicationInfo {
  if (isApplicationInfo(value)) return value;
  throw new Error('Resposta inválida no canal application:info');
}

function isApplicationInfo(value: unknown): value is ApplicationInfo {
  if (typeof value !== 'object' || value === null) return false;
  const version = (value as Record<string, unknown>)['version'];
  return typeof version === 'string' && version.trim().length > 0;
}
