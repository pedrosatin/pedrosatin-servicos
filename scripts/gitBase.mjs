import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

export const parseRenames = (nameStatusZ) => {
  const tokens = nameStatusZ.split('\0').filter(Boolean);
  const renames = new Map();
  for (let i = 0; i < tokens.length; ) {
    const status = tokens[i];
    if (status.startsWith('R') || status.startsWith('C')) {
      const from = tokens[i + 1];
      const to = tokens[i + 2];
      if (status.startsWith('R') && from && to) renames.set(to, from);
      i += 3;
    } else {
      i += 2;
    }
  }
  return renames;
};

export const withWorktree = (ref, root, callback) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lint-base-'));
  try {
    run('git', ['worktree', 'add', '--detach', '--force', dir, ref], root);
    return callback(dir);
  } finally {
    run('git', ['worktree', 'remove', '--force', dir], root);
    rmSync(dir, { recursive: true, force: true });
  }
};

const resolveMergeBase = (upstream, root) => {
  try {
    return run('git', ['merge-base', upstream, 'HEAD'], root).trim();
  } catch (error) {
    console.error(
      `Não foi possível calcular o merge-base com "${upstream}". ` +
        `Garanta que a ref existe e que o clone tem histórico suficiente (ex.: git fetch --unshallow ou fetch-depth: 0).`,
    );
    if (error?.stderr) console.error(String(error.stderr).trim());
    process.exitCode = 2;
    return null;
  }
};

export const changesSince = (upstream) => {
  const root = run('git', ['rev-parse', '--show-toplevel']).trim();
  const base = resolveMergeBase(upstream, root);
  if (!base) return null;
  const renames = parseRenames(run('git', ['diff', '--name-status', '-M', '-z', base], root));
  return { root, base, renames };
};
