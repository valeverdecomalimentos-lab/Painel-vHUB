#!/usr/bin/env node
/**
 * §0 — "o caminho incorreto = difícil de implementar, FÁCIL DE DETECTAR
 *       e impossível de passar despercebido."
 *
 * Hook PostToolUse: roda o ESLint no arquivo que acabou de ser editado e, se
 * houver violação de fronteira, devolve o erro ao agente NA HORA (exit 2).
 *
 * Por que importa: sem o hook, uma violação do §57 só aparece no pre-push ou
 * no CI — depois de o agente já ter construído código em cima da premissa
 * errada. Corrigir na hora custa uma edição; corrigir no CI custa refatoração.
 *
 * Escopo estreito de propósito: só `src/**` e só `.ts`/`.tsx`.
 * Hook lento em todo arquivo vira hook desligado.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const PROJECT_ROOT = resolve(import.meta.dirname, '..', '..');

function readStdin() {
  return new Promise((res) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => res(data));
    setTimeout(() => res(data), 2000);
  });
}

// O hook jamais derruba a sessão por falha própria: em qualquer dúvida, sai 0.
let filePath;
try {
  const payload = JSON.parse((await readStdin()).trim() || '{}');
  filePath = payload?.tool_input?.file_path;
} catch {
  process.exit(0);
}

if (typeof filePath !== 'string') process.exit(0);

const rel = relative(PROJECT_ROOT, filePath).replace(/\\/g, '/');
const inScope =
  rel.startsWith('src/') && /\.tsx?$/.test(rel) && !rel.startsWith('src/renderer/components/ui/');
if (!inScope) process.exit(0);

/*
 * Chama o binário do ESLint pelo caminho absoluto, com o `node` atual.
 *
 * Nem `npx` nem `npx.cmd` servem: `npx` com `shell: true` dispara DEP0190 e é
 * vetor de injeção; `npx.cmd` sem shell não resolve quando o hook é lançado a
 * partir do Git Bash. Nos dois casos o execFileSync estoura ENOENT, `stdout` e
 * `stderr` vêm nulos, e o hook sai 0 — ou seja, FALHA ABERTO: parece que está
 * protegendo e não está. Esse era o comportamento antes desta correção.
 *
 * Sem `--format`: o formatter `compact` saiu do core no ESLint 9, e passar um
 * formatter inexistente faz o eslint sair 2 com uma mensagem que parece violação.
 */
const ESLINT_BIN = resolve(PROJECT_ROOT, 'node_modules/eslint/bin/eslint.js');

if (!existsSync(ESLINT_BIN)) {
  process.stderr.write(
    'arch-guard: eslint nao encontrado em node_modules. Rode `npm ci`.\n' +
      'A barreira arquitetural NAO foi verificada nesta edicao.\n',
  );
  process.exit(2); // Falha fechado: melhor incomodar do que fingir que protegeu.
}

try {
  execFileSync(process.execPath, [ESLINT_BIN, '--max-warnings', '0', rel], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
  });
} catch (error) {
  const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim();

  process.stderr.write(
    `Barreira arquitetural acusou em ${rel} (Codice secoes 10 e 57):\n\n` +
      `${output === '' ? `eslint falhou sem saida (${String(error.message)})` : output}\n\n` +
      'Corrija antes de seguir. Se a violacao for legitima, a resposta e um ADR\n' +
      'em docs/decisions/ - nao um eslint-disable.\n',
  );
  process.exit(2); // 2 = bloqueia e devolve o stderr ao agente.
}
