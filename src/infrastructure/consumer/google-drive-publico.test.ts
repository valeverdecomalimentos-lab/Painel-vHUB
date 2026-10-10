import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  analisarHtmlPastaPublica,
  analisarLinkDrive,
  baixarBackupDrivePublico,
  consultarBackupDrivePublico,
  FalhaDrivePublico,
  selecionarBackupRecente,
  validarDownloadBackupDrivePublico,
  horarioDoNome,
} from './google-drive-publico';

const PASTA_ID = 'pasta-exemplo-teste-123';

describe('Google Drive público', () => {
  it('recusa datas de nome normalizadas indevidamente pelo calendário', () => {
    expect(horarioDoNome('Bkp20260230090000.fbconsumer')).toBeNull();
    expect(horarioDoNome('Bkp20261010090000.fbconsumer')?.iso).toBe('2026-10-10T09:00:00-03:00');
  });
  it('preserva data e nome verificáveis ao baixar o arquivo direto confirmado', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-drive-nome-'));
    const resposta = new Response('backup-consumer', {
      headers: {
        'content-length': '15',
        'content-type': 'application/octet-stream',
        'content-disposition': "attachment; filename*=UTF-8''BkpLoja20261010090000.fbconsumer",
      },
    });
    Object.defineProperty(resposta, 'url', {
      value: 'https://drive.usercontent.google.com/download?id=arquivo-novo-1234',
    });
    try {
      const baixado = await baixarBackupDrivePublico(
        'https://drive.google.com/file/d/arquivo-novo-1234/view',
        diretorio,
        { fetch: () => Promise.resolve(resposta) },
      );
      expect(baixado).toMatchObject({
        nomeArquivo: 'BkpLoja20261010090000.fbconsumer',
        backupEm: '2026-10-10T09:00:00-03:00',
      });
    } finally {
      await rm(diretorio, { recursive: true, force: true });
    }
  });
  it('aceita somente links HTTPS do host exato e distingue pasta de arquivo', () => {
    expect(
      analisarLinkDrive(`https://drive.google.com/drive/folders/${PASTA_ID}?usp=drive_link`),
    ).toEqual({ tipo: 'pasta', id: PASTA_ID });
    expect(analisarLinkDrive(`https://drive.google.com/file/d/${PASTA_ID}/view`)).toEqual({
      tipo: 'arquivo',
      id: PASTA_ID,
    });
    expect(() => analisarLinkDrive(`http://drive.google.com/drive/folders/${PASTA_ID}`)).toThrow(
      FalhaDrivePublico,
    );
    expect(() =>
      analisarLinkDrive(`https://drive.google.com.evil.test/folders/${PASTA_ID}`),
    ).toThrow(FalhaDrivePublico);
  });

  it('interpreta os metadados reais do payload público e filtra itens sem backup', () => {
    const antigo = criarItem('arquivo-antigo-123', 'BkpLoja20260925120000.fbconsumer', 100, 10);
    const novo = criarItem('arquivo-novo-1234', 'BkpLoja20260926120000.fbk', 200, 20);
    const texto = criarItem('arquivo-texto-123', 'leia-me.txt', 300, 30);
    const pasta = criarItem('subpasta-backup1', 'Bkp20260927120000.fbk', 400, 40);
    pasta[3] = 'application/vnd.google-apps.folder';

    const arquivos = analisarHtmlPastaPublica(criarHtml([[antigo, novo, texto, pasta], null]));
    const selecionado = selecionarBackupRecente(arquivos);

    expect(arquivos).toHaveLength(2);
    expect(selecionado).toMatchObject({
      id: 'arquivo-novo-1234',
      nomeArquivo: 'BkpLoja20260926120000.fbk',
      tamanhoBytes: 20,
      horarioBackup: '2026-09-26T12:00:00-03:00',
    });
  });

  it('recusa listagem pública incompleta', () => {
    const payload = [[criarItem('arquivo-novo-1234', 'Bkp20260926120000.fbk', 200, 20)], null];
    payload[4] = [[null, 1, null, 'cursor']];

    try {
      analisarHtmlPastaPublica(criarHtml(payload));
      throw new Error('A listagem incompleta deveria falhar.');
    } catch (erro) {
      expect(erro).toBeInstanceOf(FalhaDrivePublico);
      expect((erro as FalhaDrivePublico).codigo).toBe('DRIVE_LISTA_INCOMPLETA');
    }
  });

  it('resolve arquivo direto sem consultar a rede', async () => {
    const buscar = vi.fn<typeof fetch>();

    const resultado = await consultarBackupDrivePublico(
      `https://drive.google.com/file/d/${PASTA_ID}/view?usp=sharing`,
      { fetch: buscar },
    );

    expect(buscar).not.toHaveBeenCalled();
    expect(resultado).toEqual({
      origem: 'arquivo',
      nomeArquivo: null,
      alteradoEm: null,
      tamanhoBytes: null,
      horarioBackup: null,
      urlArquivo: `https://drive.google.com/file/d/${PASTA_ID}/view`,
    });
  });

  it('valida o download em streaming e remove o arquivo temporário', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-drive-'));
    const resposta = new Response('backup-consumer', {
      headers: { 'content-length': '15', 'content-type': 'application/octet-stream' },
    });
    Object.defineProperty(resposta, 'url', {
      value: 'https://drive.usercontent.google.com/download?id=arquivo-novo-1234',
    });
    try {
      const resultado = await validarDownloadBackupDrivePublico(
        `https://drive.google.com/file/d/${PASTA_ID}/view`,
        diretorio,
        { fetch: () => Promise.resolve(resposta) },
      );

      expect(resultado).toEqual({
        tamanhoBytes: 15,
        sha256: '4e96479f812d386ec2298bd01607779858e24cd4f7fe7203940533a74fb89fde',
      });
      expect(await readdir(diretorio)).toEqual([]);
    } finally {
      await rm(diretorio, { recursive: true, force: true });
    }
  });

  it('guarda o download real pelo hash e preserva o nome apenas como metadado', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-drive-'));
    const resposta = new Response('backup-consumer', {
      headers: { 'content-length': '15', 'content-type': 'application/octet-stream' },
    });
    Object.defineProperty(resposta, 'url', {
      value: 'https://drive.usercontent.google.com/download?id=arquivo-novo-1234',
    });
    try {
      const resultado = await baixarBackupDrivePublico(
        `https://drive.google.com/file/d/${PASTA_ID}/view`,
        diretorio,
        { fetch: () => Promise.resolve(resposta) },
      );

      expect(resultado.nomeArquivo).toBe('backup.backup');
      expect(resultado.caminhoArquivo).toBe(join(diretorio, `${resultado.sha256}.backup`));
      expect(await readFile(resultado.caminhoArquivo, 'utf8')).toBe('backup-consumer');
      expect(await readdir(diretorio)).toEqual([`${resultado.sha256}.backup`]);
    } finally {
      await rm(diretorio, { recursive: true, force: true });
    }
  });

  it('cancela o fluxo interrompido e remove o arquivo parcial', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'vhub-drive-'));
    const cancelamento = new AbortController();
    let fluxo: ReadableStreamDefaultController<Uint8Array> | undefined;
    const corpo = new ReadableStream<Uint8Array>({
      start(controle) {
        fluxo = controle;
        controle.enqueue(new TextEncoder().encode('parte do backup'));
      },
    });
    const resposta = new Response(corpo, {
      headers: { 'content-type': 'application/octet-stream' },
    });
    Object.defineProperty(resposta, 'url', {
      value: 'https://drive.usercontent.google.com/download?id=arquivo-novo-1234',
    });
    const buscar = vi.fn<typeof fetch>((_url, opcoes) => {
      opcoes?.signal?.addEventListener('abort', () => {
        fluxo?.error(new DOMException('Cancelado', 'AbortError'));
      });
      return Promise.resolve(resposta);
    });
    try {
      const download = baixarBackupDrivePublico(
        `https://drive.google.com/file/d/${PASTA_ID}/view`,
        diretorio,
        { fetch: buscar, sinal: cancelamento.signal },
      );
      await vi.waitFor(async () => {
        expect((await readdir(diretorio)).some((nome) => nome.endsWith('.part'))).toBe(true);
      });
      cancelamento.abort();

      await expect(download).rejects.toMatchObject({ codigo: 'DRIVE_CANCELADO' });
      expect(await readdir(diretorio)).toEqual([]);
    } finally {
      await rm(diretorio, { recursive: true, force: true });
    }
  });
});

function criarItem(id: string, nome: string, alteradoEm: number, tamanho: number): unknown[] {
  const item = Array.from<unknown>({ length: 14 }).fill(null);
  item[0] = id;
  item[2] = nome;
  item[3] = 'application/octet-stream';
  item[10] = alteradoEm;
  item[13] = tamanho;
  return item;
}

function criarHtml(payload: unknown): string {
  const codificado = JSON.stringify(payload).replaceAll('\\', '\\\\').replaceAll("'", "\\'");
  return `<script>window['_DRIVE_ivd'] = '${codificado}';</script>`;
}
