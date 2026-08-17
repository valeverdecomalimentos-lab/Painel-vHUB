import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * §17 SEGURANÇA + §58 ELECTRON BOUNDARY — teste de guarda.
 *
 * Este teste não valida comportamento de negócio. Ele impede que a postura de
 * segurança do Electron seja afrouxada silenciosamente — que é exatamente o tipo
 * de regressão que o §45 chama de "mudança de comportamento sem registro" e o
 * §99 proíbe.
 *
 * Se alguém precisar mudar qualquer uma destas flags, o teste quebra e força a
 * conversa: ADR primeiro (§30), código depois.
 */

const repoRoot = join(import.meta.dirname, '..');
const mainSource = readFileSync(join(repoRoot, 'src/main/index.ts'), 'utf8');
const preloadSource = readFileSync(join(repoRoot, 'src/preload/index.ts'), 'utf8');
const rendererHtml = readFileSync(join(repoRoot, 'src/renderer/index.html'), 'utf8');

describe('§17/§58 — baseline de segurança do Electron', () => {
  it.each([
    ['contextIsolation', /contextIsolation:\s*true/],
    ['sandbox', /sandbox:\s*true/],
    ['nodeIntegration desligado', /nodeIntegration:\s*false/],
    ['webSecurity', /webSecurity:\s*true/],
    ['allowRunningInsecureContent desligado', /allowRunningInsecureContent:\s*false/],
  ])('o processo main mantém %s', (_label, pattern) => {
    expect(mainSource).toMatch(pattern);
  });

  it('bloqueia navegação para fora do app', () => {
    expect(mainSource).toMatch(/will-navigate/);
    expect(mainSource).toMatch(/setWindowOpenHandler/);
  });

  it('bloqueia anexação de webview', () => {
    expect(mainSource).toMatch(/will-attach-webview/);
  });

  it('não reativa nodeIntegration em worker nem em subframes', () => {
    expect(mainSource).not.toMatch(/nodeIntegrationInWorker:\s*true/);
    expect(mainSource).not.toMatch(/nodeIntegrationInSubFrames:\s*true/);
  });

  it('carrega o preload como .cjs — sandbox não aceita ESM', () => {
    // Se isto virar .js/.mjs, o preload silenciosamente falha em runtime e a
    // ponte do contextBridge some. É um bug caro e mudo; por isso é teste.
    expect(mainSource).toMatch(/preload:\s*join\([^)]*['"]\.\.\/preload\/index\.cjs['"]\)/);
  });
});

describe('§58/§59 — o preload é ponte mínima', () => {
  it('expõe a API apenas via contextBridge', () => {
    expect(preloadSource).toMatch(/contextBridge\.exposeInMainWorld/);
  });

  it('nunca expõe ipcRenderer inteiro ao renderer', () => {
    // §59: proibido `ipcRenderer.invoke("anything", arbitraryObject)`.
    expect(preloadSource).not.toMatch(/exposeInMainWorld\([^)]*ipcRenderer\s*\)/);
    expect(preloadSource).not.toMatch(/exposeInMainWorld\(\s*['"`]\w+['"`]\s*,\s*ipcRenderer/);
  });
});

describe('§17 — CSP do renderer', () => {
  it('declara Content-Security-Policy', () => {
    expect(rendererHtml).toMatch(/http-equiv="Content-Security-Policy"/);
  });

  it.each([
    ["default-src 'self'", /default-src 'self'/],
    ["script-src 'self' sem unsafe-inline", /script-src 'self'[^;]*/],
    ["object-src 'none'", /object-src 'none'/],
    ["base-uri 'none'", /base-uri 'none'/],
  ])('a CSP contém %s', (_label, pattern) => {
    expect(rendererHtml).toMatch(pattern);
  });

  it('não permite script inline nem eval', () => {
    const scriptSrc = /script-src([^;]*);/.exec(rendererHtml)?.[1] ?? '';
    expect(scriptSrc).not.toMatch(/unsafe-inline/);
    expect(scriptSrc).not.toMatch(/unsafe-eval/);
  });
});
