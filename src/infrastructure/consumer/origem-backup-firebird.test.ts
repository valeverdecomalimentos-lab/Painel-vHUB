import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerDataOrigemBackupFirebird } from './origem-backup-firebird';

function atributo(id: number, valor: Buffer | string): Buffer {
  const bytes = typeof valor === 'string' ? Buffer.from(valor) : valor;
  return Buffer.concat([Buffer.from([id, bytes.length]), bytes]);
}

function cabecalho(data = 'Fri Oct 16 00:50:00 2026', formato = 11): Buffer {
  return Buffer.concat([
    Buffer.from([0]),
    atributo(2, Buffer.from([formato, 0, 0, 0])),
    atributo(8, Buffer.from([1, 0, 0, 0])),
    atributo(7, 'C:\\Consumer\\banco.fdb'),
    atributo(1, data),
    Buffer.from([0]),
  ]);
}

async function ler(bytes: Buffer): Promise<string | null> {
  const diretorio = await mkdtemp(join(tmpdir(), 'vhub-origem-backup-'));
  try {
    const arquivo = join(diretorio, 'BkpManual.fbconsumer');
    await writeFile(arquivo, bytes);
    return await lerDataOrigemBackupFirebird(arquivo);
  } finally {
    await rm(diretorio, { recursive: true, force: true });
  }
}

describe('origem nativa do backup Firebird', () => {
  it.each([10, 11])(
    'lê a criação do formato %s no fuso operacional, independente do nome e download',
    async (formato) => {
      expect(await ler(cabecalho(undefined, formato))).toBe('2026-10-16T03:50:00.000Z');
    },
  );
  it('aceita dia de um dígito e mantém a origem antiga sem renová-la', async () => {
    expect(await ler(cabecalho('Mon Oct  5 10:04:58 2026'))).toBe('2026-10-05T13:04:58.000Z');
  });
  it('aceita atributos opcionais de compressão, transporte e tamanho de bloco', async () => {
    const bytes = cabecalho();
    const completo = Buffer.concat([
      bytes.subarray(0, 7),
      atributo(4, Buffer.from([1, 0, 0, 0])),
      atributo(5, Buffer.from([1, 0, 0, 0])),
      atributo(6, Buffer.from([0, 64, 0, 0])),
      atributo(10, Buffer.from([1, 0, 0, 0])),
      bytes.subarray(7),
    ]);
    expect(await ler(completo)).toBe('2026-10-16T03:50:00.000Z');
  });
  it.each([
    'Mon Feb 30 10:04:58 2026',
    'Thu Oct 16 00:50:00 2026',
    'Fri Oct 16 24:00:00 2026',
    'Fri Oct 16 00:60:00 2026',
    'Fri Foo 16 00:50:00 2026',
    'Fri Oct 16 00:50:00 2015',
  ])('recusa calendário ou formato de data inválido: %s', async (data) => {
    expect(await ler(cabecalho(data))).toBeNull();
  });
  it('não procura datas fora do atributo de origem nem dentro dos dados do banco', async () => {
    const semData = Buffer.concat([
      Buffer.from([0]),
      atributo(2, Buffer.from([11, 0, 0, 0])),
      atributo(8, Buffer.from([1, 0, 0, 0])),
      atributo(7, 'Fri Oct 16 00:50:00 2026'),
      Buffer.from([0]),
      atributo(1, 'Fri Oct 16 00:50:00 2026'),
    ]);
    expect(await ler(semData)).toBeNull();
    expect(await ler(Buffer.from('Fri Oct 16 00:50:00 2026'))).toBeNull();
  });
  it('recusa truncamento, atributos duplicados, volume adicional e formato desconhecido', async () => {
    const valido = cabecalho();
    const outroVolume = Buffer.from(valido);
    outroVolume[9] = 2;
    for (const bytes of [
      valido.subarray(0, valido.length - 1),
      Buffer.concat([
        valido.subarray(0, -1),
        atributo(1, 'Fri Oct 16 00:50:00 2026'),
        Buffer.from([0]),
      ]),
      outroVolume,
      cabecalho(undefined, 12),
      Buffer.from([0, 13, 1, 1, 0]),
      Buffer.from([0, 1, 255]),
      Buffer.alloc(0),
    ])
      expect(await ler(bytes)).toBeNull();
  });
  it('propaga falha de leitura, sem substituir pela data atual', async () => {
    await expect(
      lerDataOrigemBackupFirebird(join(tmpdir(), 'vhub-origem-inexistente.backup')),
    ).rejects.toThrow();
  });
});
