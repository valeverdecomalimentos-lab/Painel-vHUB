import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const targetBranch = 'painel/consumer-v2';

export function getPushBlockReason({ branch, upstream, clean }) {
  if (branch !== targetBranch) return `A automação só publica na branch ${targetBranch}.`;
  if (upstream !== `origin/${targetBranch}`) {
    return `Configure o upstream origin/${targetBranch} antes de publicar.`;
  }
  if (!clean) return 'A árvore de trabalho contém alterações não commitadas.';

  return null;
}

function runGit(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  });

  if (result.error) throw result.error;

  return {
    status: result.status ?? 1,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() ?? '',
  };
}

function skip(reason) {
  console.log(`[auto-push] ${reason}`);
  process.exitCode = 1;
}

function getCurrentBranch() {
  const branchResult = runGit(['symbolic-ref', '--quiet', '--short', 'HEAD']);
  return branchResult.status === 0 ? branchResult.stdout : '';
}

function getUpstream() {
  const result = runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
  return result.status === 0 ? result.stdout : '';
}

function main() {
  const branch = getCurrentBranch();
  const upstream = getUpstream();
  const statusResult = runGit(['status', '--porcelain', '--untracked-files=all']);
  if (statusResult.status !== 0) {
    throw new Error(statusResult.stderr || 'Não foi possível ler o estado do Git.');
  }

  const reason = getPushBlockReason({
    branch,
    upstream,
    clean: statusResult.stdout === '',
  });
  if (reason) {
    skip(reason);
    return;
  }

  const headResult = runGit(['rev-parse', 'HEAD']);
  if (headResult.status !== 0) {
    throw new Error(headResult.stderr || 'Não foi possível ler o commit local.');
  }

  console.log(`[auto-push] Validando e publicando commits em ${targetBranch}.`);
  const pushResult = runGit(['push', 'origin', `${headResult.stdout}:refs/heads/${targetBranch}`], {
    stdio: 'inherit',
  });
  if (pushResult.status !== 0) {
    throw new Error(pushResult.stderr || 'O push falhou; o commit permanece local.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(`[auto-push] ${error.message}`);
    process.exitCode = 1;
  }
}
