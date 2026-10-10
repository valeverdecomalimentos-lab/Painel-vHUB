import { describe, expect, it } from 'vitest';
import {
  avaliarValidadeBackupConsumer,
  VALIDADE_BACKUP_CONSUMER_MS,
} from './validade-backup-consumer';

describe('validade de 48 horas do backup Consumer', () => {
  const agora = Date.UTC(2026, 9, 10, 12);
  it('aceita o limite exato e bloqueia um milissegundo depois', () => {
    expect(avaliarValidadeBackupConsumer(agora - VALIDADE_BACKUP_CONSUMER_MS, agora)).toBe(
      'vigente',
    );
    expect(avaliarValidadeBackupConsumer(agora - VALIDADE_BACKUP_CONSUMER_MS - 1, agora)).toBe(
      'vencido',
    );
  });
  it.each([null, undefined, NaN, Infinity, 0, -1])(
    'recusa data desconhecida ou inválida: %s',
    (data) => {
      expect(avaliarValidadeBackupConsumer(data, agora)).toBe('data_desconhecida');
    },
  );
  it('não aceita relógio futuro nem usa a data de importação como substituta', () => {
    expect(avaliarValidadeBackupConsumer(agora + 1, agora)).toBe('data_futura');
    expect(avaliarValidadeBackupConsumer(agora, NaN)).toBe('data_desconhecida');
  });
});
