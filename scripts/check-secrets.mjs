#!/usr/bin/env node
/**
 * §17 — rede de segurança contra credencial no commit.
 *
 * Escrito em Node de propósito: a versão em shell quebrava no Windows por
 * quoting, e um hook que quebra é um hook que vira `--no-verify`.
 *
 * Isto é a PRIMEIRA rede, não a única. A rede real é o push protection do
 * GitHub e o toolset `secret_protection` do GitHub MCP.
 */
import { execFileSync } from 'node:child_process';

const PATTERNS = [
  { name: 'chave de API OpenAI', re: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: 'token do GitHub', re: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { name: 'chave de API Google', re: /\bAIza[0-9A-Za-z_-]{30,}/ },
  { name: 'chave privada', re: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/ },
  { name: 'AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'token Slack', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  {
    name: 'segredo atribuído em código',
    re: /\b(?:api[_-]?key|secret[_-]?key|client[_-]?secret|password|passwd|auth[_-]?token)\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
  },
];

// Placeholders óbvios não são vazamento — e falso positivo mata a credibilidade do gate.
const ALLOW =
  /(?:example|placeholder|your[_-]?|xxx+|\.\.\.|<[^>]+>|\$\{|process\.env|changeme|dummy|fake|test)/i;

function stagedDiff() {
  try {
    return execFileSync('git', ['diff', '--cached', '--unified=0', '--no-color'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return '';
  }
}

const findings = [];
let currentFile = 'desconhecido';

for (const line of stagedDiff().split('\n')) {
  const fileHeader = /^\+\+\+ b\/(.+)$/.exec(line);
  if (fileHeader?.[1] !== undefined) {
    currentFile = fileHeader[1];
    continue;
  }
  if (!line.startsWith('+') || line.startsWith('+++')) continue;

  const added = line.slice(1);
  if (ALLOW.test(added)) continue;

  for (const { name, re } of PATTERNS) {
    if (re.test(added)) {
      findings.push({ file: currentFile, name, snippet: added.trim().slice(0, 120) });
      break;
    }
  }
}

if (findings.length > 0) {
  process.stderr.write('\nBLOQUEADO pelo Codice 17 - possivel credencial no diff:\n\n');
  for (const f of findings) {
    process.stderr.write(`  ${f.file}\n    ${f.name}: ${f.snippet}\n\n`);
  }
  process.stderr.write(
    'Use safeStorage do Electron ou variavel de ambiente.\n' +
      'Se for falso positivo, ajuste scripts/check-secrets.mjs - nao use --no-verify.\n\n',
  );
  process.exit(1);
}
