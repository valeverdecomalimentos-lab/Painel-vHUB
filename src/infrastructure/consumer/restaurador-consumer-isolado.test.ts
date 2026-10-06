import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { BackupConsumerLocal } from './snapshot-drive-local';
import {
  FalhaRestauracaoConsumer,
  RestauradorConsumerIsolado,
} from './restaurador-consumer-isolado';

async function comDiretorio(executar: (diretorio: string) => Promise<void>): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-restaurador-'));
  try {
    await executar(diretorio);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

async function criarBackup(
  diretorio: string,
  nomeArquivo = 'backup.fbk',
): Promise<BackupConsumerLocal> {
  const conteudo = 'backup-sintetico';
  const sha256 = createHash('sha256').update(conteudo).digest('hex');
  const caminhoArquivo = join(diretorio, `${sha256}.backup`);
  await writeFile(caminhoArquivo, conteudo);
  return { caminhoArquivo, nomeArquivo, sha256, tamanhoBytes: Buffer.byteLength(conteudo) };
}

describe('RestauradorConsumerIsolado', () => {
  it('restaura exclusivamente em diretório temporário e remove-o ao concluir', async () => {
    await comDiretorio(async (diretorio) => {
      const backup = await criarBackup(diretorio);
      const executar = vi.fn().mockResolvedValue(undefined);
      const restaurador = new RestauradorConsumerIsolado(
        executar,
        diretorio,
        () => new Date('2026-10-03T12:00:00.000Z'),
        () => ({ gbak: 'C:/Firebird/gbak.exe', isql: 'C:/Firebird/isql.exe' }),
      );

      await expect(restaurador.validar(backup, new AbortController().signal)).resolves.toEqual({
        formato: 'backup-firebird',
        restauradoEm: '2026-10-03T12:00:00.000Z',
      });
      expect(executar).toHaveBeenCalledExactlyOnceWith(
        'C:/Firebird/gbak.exe',
        [
          '-create_database',
          '-mode',
          'read_only',
          backup.caminhoArquivo,
          expect.stringContaining('consumer-somente-leitura.fdb'),
        ],
        expect.objectContaining({ tempoLimiteMs: 600_000 }),
      );
      expect((await readdir(diretorio)).sort()).toEqual([`${backup.sha256}.backup`]);
    });
  });

  it('usa cópia isolada somente para arquivo .fb quando gbak rejeita a restauração', async () => {
    await comDiretorio(async (diretorio) => {
      const backup = await criarBackup(diretorio, 'consumer.fb');
      const restaurador = new RestauradorConsumerIsolado(
        () => Promise.reject(new FalhaRestauracaoConsumer('RESTAURACAO_FALHOU', 'falha esperada')),
        diretorio,
        () => new Date('2026-10-03T12:00:00.000Z'),
        () => ({ gbak: 'C:/Firebird/gbak.exe', isql: 'C:/Firebird/isql.exe' }),
      );

      await expect(restaurador.validar(backup, new AbortController().signal)).rejects.toMatchObject(
        {
          codigo: 'RESTAURACAO_FALHOU',
        },
      );
    });
  });

  it('remove a cópia mesmo quando a leitura isolada falha', async () => {
    await comDiretorio(async (diretorio) => {
      const backup = await criarBackup(diretorio);
      const restaurador = new RestauradorConsumerIsolado(
        () => Promise.resolve(),
        diretorio,
        undefined,
        () => ({ gbak: 'C:/Firebird/gbak.exe', isql: 'C:/Firebird/isql.exe' }),
      );

      await expect(
        restaurador.comBancoRestaurado(backup, new AbortController().signal, () =>
          Promise.reject(new Error('consulta falhou')),
        ),
      ).rejects.toThrow('consulta falhou');
      expect((await readdir(diretorio)).sort()).toEqual([`${backup.sha256}.backup`]);
    });
  });

  it('tenta a credencial de fallback somente após a principal falhar', async () => {
    await comDiretorio(async (diretorio) => {
      const backup = await criarBackup(diretorio);
      const executar = vi
        .fn()
        .mockRejectedValueOnce(new FalhaRestauracaoConsumer('RESTAURACAO_FALHOU', 'falha'))
        .mockResolvedValueOnce(undefined);
      const restaurador = new RestauradorConsumerIsolado(executar, diretorio, undefined, () => ({
        gbak: 'C:/Firebird/gbak.exe',
        isql: 'C:/Firebird/isql.exe',
      }));

      await expect(
        restaurador.validar(backup, new AbortController().signal, [
          { senha: 'principal', usuario: 'SYSDBA' },
          { senha: 'fallback', usuario: 'SYSDBA' },
        ]),
      ).resolves.toMatchObject({ formato: 'backup-firebird' });
      expect(executar).toHaveBeenCalledTimes(2);
      expect(executar.mock.calls[0]?.[2]).toMatchObject({
        ambiente: { ISC_PASSWORD: 'principal', ISC_USER: 'SYSDBA' },
      });
      expect(executar.mock.calls[1]?.[2]).toMatchObject({
        ambiente: { ISC_PASSWORD: 'fallback', ISC_USER: 'SYSDBA' },
      });
    });
  });

  it('não inicia processo sem ferramentas locais ou se o sinal já foi cancelado', async () => {
    await comDiretorio(async (diretorio) => {
      const backup = await criarBackup(diretorio);
      const executar = vi.fn();
      const semFerramentas = new RestauradorConsumerIsolado(
        executar,
        diretorio,
        undefined,
        () => null,
      );
      await expect(
        semFerramentas.validar(backup, new AbortController().signal),
      ).rejects.toMatchObject({
        codigo: 'FIREBIRD_AUSENTE',
      });
      const cancelamento = new AbortController();
      cancelamento.abort();
      await expect(semFerramentas.validar(backup, cancelamento.signal)).rejects.toMatchObject({
        codigo: 'RESTAURACAO_CANCELADA',
      });
      expect(executar).not.toHaveBeenCalled();
    });
  });
});
