export const VALIDADE_BACKUP_CONSUMER_MS = 48 * 60 * 60 * 1_000;
export const INTERVALO_VERIFICACAO_CONSUMER_MS = 24 * 60 * 60 * 1_000;

export type ValidadeBackupConsumer = 'vigente' | 'vencido' | 'data_desconhecida' | 'data_futura';

export function avaliarValidadeBackupConsumer(
  backupEmMs: number | null | undefined,
  agoraEmMs: number,
): ValidadeBackupConsumer {
  if (
    !Number.isSafeInteger(agoraEmMs) ||
    agoraEmMs <= 0 ||
    !Number.isSafeInteger(backupEmMs) ||
    backupEmMs === null ||
    backupEmMs === undefined ||
    backupEmMs <= 0
  )
    return 'data_desconhecida';
  if (backupEmMs > agoraEmMs) return 'data_futura';
  return agoraEmMs - backupEmMs > VALIDADE_BACKUP_CONSUMER_MS ? 'vencido' : 'vigente';
}
