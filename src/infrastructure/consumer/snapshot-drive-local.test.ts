import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SnapshotDriveLocal, type BaixadorBackupDrive } from './snapshot-drive-local';

const LOJA = 'loja-teste';

async function comDiretorio(executar: (diretorio: string) => Promise<void>): Promise<void> {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-snapshot-'));
  try {
    await executar(diretorio);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

function criarBaixador(conteudos: readonly string[]): BaixadorBackupDrive {
  let indice = 0;
  return async (_link, diretorio) => {
    const conteudo = conteudos[indice] ?? conteudos[conteudos.length - 1];
    indice += 1;
    if (conteudo === undefined) throw new Error('Conteúdo de teste ausente.');
    const sha256 = sha256Do(conteudo);
    const caminhoArquivo = join(diretorio, `${sha256}.backup`);
    await writeFile(caminhoArquivo, conteudo);
    return {
      caminhoArquivo,
      nomeArquivo: 'backup.fbk',
      sha256,
      tamanhoBytes: Buffer.byteLength(conteudo),
    };
  };
}

describe('SnapshotDriveLocal', () => {
  it('usa a origem interna de backup manual e preserva a data após download repetido e reinício', async () => {
    await comDiretorio(async (diretorio) => {
      const data = 'Fri Oct 16 00:50:00 2026';
      const bytes = Buffer.concat([
        Buffer.from([0, 2, 4, 11, 0, 0, 0, 8, 4, 1, 0, 0, 0, 7, 4]),
        Buffer.from('base'),
        Buffer.from([1, data.length]),
        Buffer.from(data),
        Buffer.from([0]),
      ]);
      const baixar: BaixadorBackupDrive = async (_link, destino) => {
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        const caminhoArquivo = join(destino, `${sha256}.backup`);
        await writeFile(caminhoArquivo, bytes);
        return {
          caminhoArquivo,
          sha256,
          tamanhoBytes: bytes.length,
          nomeArquivo: 'BkpManual.fbconsumer',
          backupEm: '2026-10-17T12:00:00Z',
        };
      };
      const primeiro = new SnapshotDriveLocal(diretorio, baixar);
      const salvo = await primeiro.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      expect(salvo.backupEm).toBe('2026-10-16T03:50:00.000Z');
      await primeiro.encerrar();
      const novo = new SnapshotDriveLocal(diretorio, baixar);
      try {
        expect(await novo.sincronizar(LOJA, 'https://drive.google.com/arquivo')).toMatchObject({
          situacao: 'duplicado',
          backupEm: salvo.backupEm,
          armazenadoEm: salvo.armazenadoEm,
        });
        expect((await novo.obterMaisRecente(LOJA)).backupEm).toBe(salvo.backupEm);
      } finally {
        await novo.encerrar();
      }
    });
  });
  it('não renova data desconhecida ao baixar novamente bytes idênticos com nome novo', async () => {
    await comDiretorio(async (diretorio) => {
      const baixar = criarBaixador(['backup-1']);
      const antigo = new SnapshotDriveLocal(diretorio, baixar, () => 1000);
      await antigo.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      const novo = new SnapshotDriveLocal(
        diretorio,
        async (...args) => ({
          ...(await baixar(...args)),
          backupEm: '2026-10-10T12:00:00Z',
          nomeArquivo: 'Bkp20261010090000.fbconsumer',
        }),
        () => 2000,
      );
      expect(await novo.sincronizar(LOJA, 'https://drive.google.com/arquivo')).toMatchObject({
        situacao: 'duplicado',
        backupEm: null,
        armazenadoEm: new Date(1000).toISOString(),
        nomeArquivo: 'backup.fbk',
      });
      expect((await novo.obterMaisRecente(LOJA)).backupEm).toBeNull();
      await novo.encerrar();
    });
  });
  it('persiste backup validado e reconhece a mesma assinatura após reinício', async () => {
    await comDiretorio(async (diretorio) => {
      const hash = sha256Do('backup-1');
      const primeiro = new SnapshotDriveLocal(diretorio, criarBaixador(['backup-1']), () => 1_000);
      await expect(
        primeiro.sincronizar(LOJA, 'https://drive.google.com/arquivo'),
      ).resolves.toMatchObject({
        sha256: hash,
        situacao: 'novo',
      });

      const reaberto = new SnapshotDriveLocal(diretorio, criarBaixador(['backup-1']), () => 2_000);
      await expect(
        reaberto.sincronizar(LOJA, 'https://drive.google.com/arquivo'),
      ).resolves.toMatchObject({
        sha256: hash,
        situacao: 'duplicado',
      });
      await expect(reaberto.obterMaisRecente(LOJA)).resolves.toMatchObject({
        caminhoArquivo: join(diretorio, sha256Do(LOJA), `${hash}.backup`),
        sha256: hash,
      });
    });
  });

  it('mantém o último backup e o anterior dentro da janela de retenção', async () => {
    await comDiretorio(async (diretorio) => {
      const agora = { valor: 1_000 };
      const snapshots = new SnapshotDriveLocal(
        diretorio,
        criarBaixador(['backup-1', 'backup-2', 'backup-3']),
        () => agora.valor,
      );
      await snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      agora.valor += 1_000;
      await snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      agora.valor += 1_000;
      await snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');

      const arquivos = await localizarManifesto(diretorio);
      expect(arquivos.snapshots.map((snapshot) => snapshot.sha256)).toEqual([
        sha256Do('backup-3'),
        sha256Do('backup-2'),
      ]);
      const pasta = (await readdir(diretorio))[0];
      if (pasta === undefined) throw new Error('Staging ausente.');
      expect((await readdir(join(diretorio, pasta))).sort()).toEqual(
        [
          `${sha256Do('backup-2')}.backup`,
          `${sha256Do('backup-3')}.backup`,
          'manifesto.v1.json',
        ].sort(),
      );
    });
  });

  it('isola lojas e expira a cópia anterior após sete dias', async () => {
    await comDiretorio(async (diretorio) => {
      const agora = { valor: 1_000 };
      const snapshots = new SnapshotDriveLocal(
        diretorio,
        criarBaixador(['backup-a', 'backup-b', 'backup-c']),
        () => agora.valor,
      );
      await snapshots.sincronizar('loja-a', 'https://drive.google.com/arquivo');
      await snapshots.sincronizar('loja-b', 'https://drive.google.com/arquivo');
      agora.valor += 8 * 24 * 60 * 60 * 1_000;
      await snapshots.sincronizar('loja-a', 'https://drive.google.com/arquivo');

      const pastas = await readdir(diretorio);
      expect(pastas).toHaveLength(2);
      const manifestos = await Promise.all(
        pastas.map((pasta) => readFile(join(diretorio, pasta, 'manifesto.v1.json'), 'utf8')),
      );
      expect(manifestos.map((texto) => JSON.parse(texto) as { snapshots: unknown[] })).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            snapshots: [expect.objectContaining({ sha256: sha256Do('backup-b') })],
          }),
          expect.objectContaining({
            snapshots: [expect.objectContaining({ sha256: sha256Do('backup-c') })],
          }),
        ]),
      );
    });
  });

  it('retoma exclusão pendente após falha de limpeza e reinício', async () => {
    await comDiretorio(async (diretorio) => {
      const antigo = sha256Do('backup-1');
      let falhar = true;
      const snapshots = new SnapshotDriveLocal(
        diretorio,
        criarBaixador(['backup-1', 'backup-2', 'backup-3']),
        Date.now,
        async (caminho) => {
          if (falhar && caminho.endsWith(`${antigo}.backup`)) {
            falhar = false;
            throw new Error('arquivo bloqueado');
          }
          await rm(caminho, { force: true });
        },
      );
      await snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      await snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      await expect(snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo')).rejects.toThrow(
        'arquivo bloqueado',
      );
      const pendente = await localizarManifesto(diretorio);
      expect(pendente.pendentesExclusao).toContain(antigo);

      const reaberto = new SnapshotDriveLocal(diretorio);
      await reaberto.recuperar();

      expect((await localizarManifesto(diretorio)).pendentesExclusao).toEqual([]);
      const pasta = (await readdir(diretorio))[0];
      if (pasta === undefined) throw new Error('Staging ausente.');
      expect(await readdir(join(diretorio, pasta))).not.toContain(`${antigo}.backup`);
    });
  });

  it('remove arquivo parcial órfão na recuperação do perfil', async () => {
    await comDiretorio(async (diretorio) => {
      const pasta = join(diretorio, sha256Do(LOJA));
      await mkdir(pasta, { recursive: true });
      const parcial = '12345678-1234-1234-1234-123456789abc.part';
      await writeFile(join(pasta, parcial), 'dados interrompidos');

      await new SnapshotDriveLocal(diretorio).recuperar();

      expect(await readdir(pasta)).toEqual([]);
    });
  });

  it('cancela download em andamento e aguarda encerramento', async () => {
    await comDiretorio(async (diretorio) => {
      let avisarInicio: (() => void) | undefined;
      const inicio = new Promise<void>((resolver) => {
        avisarInicio = resolver;
      });
      const snapshots = new SnapshotDriveLocal(diretorio, (_link, _staging, sinal) => {
        avisarInicio?.();
        return new Promise((_, rejeitar) => {
          sinal.addEventListener(
            'abort',
            () => {
              rejeitar(new Error('cancelado'));
            },
            { once: true },
          );
        });
      });

      const sincronizacao = snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo');
      await inicio;
      const encerramento = snapshots.encerrar();

      await expect(sincronizacao).rejects.toThrow('cancelado');
      await expect(encerramento).resolves.toBeUndefined();
      await expect(snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo')).rejects.toThrow(
        'encerramento',
      );
    });
  });

  it('recusa resultado de download fora do staging isolado', async () => {
    await comDiretorio(async (diretorio) => {
      const hash = 'd'.repeat(64);
      const fora = join(diretorio, 'fora.fbk');
      await writeFile(fora, 'backup');
      const snapshots = new SnapshotDriveLocal(diretorio, () =>
        Promise.resolve({
          caminhoArquivo: fora,
          nomeArquivo: 'backup.fbk',
          sha256: hash,
          tamanhoBytes: 6,
        }),
      );

      await expect(snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo')).rejects.toThrow(
        'staging autorizado',
      );
    });
  });

  it('recusa arquivo cujo conteúdo não corresponde ao SHA-256 declarado', async () => {
    await comDiretorio(async (diretorio) => {
      const snapshots = new SnapshotDriveLocal(diretorio, async (_link, staging) => {
        const sha256 = 'e'.repeat(64);
        const caminhoArquivo = join(staging, `${sha256}.backup`);
        await writeFile(caminhoArquivo, 'backup alterado');
        return { caminhoArquivo, nomeArquivo: 'backup.fbk', sha256, tamanhoBytes: 15 };
      });

      await expect(snapshots.sincronizar(LOJA, 'https://drive.google.com/arquivo')).rejects.toThrow(
        'SHA-256',
      );
    });
  });
});

function sha256Do(conteudo: string): string {
  return createHash('sha256').update(conteudo).digest('hex');
}

async function localizarManifesto(
  diretorio: string,
): Promise<{ pendentesExclusao: string[]; snapshots: { sha256: string }[] }> {
  const pastas = await readdir(diretorio);
  const pasta = pastas[0];
  if (pasta === undefined) throw new Error('Manifesto ausente.');
  return JSON.parse(await readFile(join(diretorio, pasta, 'manifesto.v1.json'), 'utf8')) as {
    pendentesExclusao: string[];
    snapshots: { sha256: string }[];
  };
}
