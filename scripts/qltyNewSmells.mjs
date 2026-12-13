#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const QLTY = process.env.QLTY_BIN ?? 'qlty';

const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const uriOf = (result) => result.locations[0].physicalLocation.artifactLocation.uri;

const keyOf = (result, renames) => {
  const uri = uriOf(result);
  const subject =
    result.ruleId.endsWith('-code') ? '' : result.message.text.replace(/\s*\(.*?\)/g, '');
  return [result.ruleId, renames.get(uri) ?? uri, subject].join(' | ');
};

export const findNewSmells = (base, head, renames = new Map()) => {
  const allowance = new Map();
  for (const result of base) {
    const key = keyOf(result, new Map());
    allowance.set(key, (allowance.get(key) ?? 0) + 1);
  }
  return head.filter((result) => {
    const key = keyOf(result, renames);
    const left = allowance.get(key) ?? 0;
    allowance.set(key, left - 1);
    return left <= 0;
  });
};

export const parseRenames = (nameStatus) =>
  new Map(
    nameStatus
      .split('\n')
      .filter((line) => line.startsWith('R'))
      .map((line) => line.split('\t'))
      .map(([, from, to]) => [to, from]),
  );

const scan = (cwd) =>
  JSON.parse(run(QLTY, ['smells', '--all', '--sarif', '--quiet'], cwd)).runs[0].results;

const scanRef = (ref, root) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'qlty-base-'));
  try {
    run('git', ['worktree', 'add', '--detach', '--force', dir, ref], root);
    cpSync(path.join(root, '.qlty/qlty.toml'), path.join(dir, '.qlty/qlty.toml'));
    return scan(dir);
  } finally {
    run('git', ['worktree', 'remove', '--force', dir], root);
    rmSync(dir, { recursive: true, force: true });
  }
};

const main = () => {
  const upstream = process.argv[2] ?? 'origin/master';
  const root = run('git', ['rev-parse', '--show-toplevel']).trim();
  const base = run('git', ['merge-base', upstream, 'HEAD'], root).trim();
  const renames = parseRenames(run('git', ['diff', '--name-status', '-M', base], root));
  const added = findNewSmells(scanRef(base, root), scan(root), renames);

  if (added.length === 0) {
    console.log(`Nenhum smell novo em relação a ${upstream}.`);
    return;
  }
  console.error(`${added.length} smell(s) novo(s) em relação a ${upstream}:`);
  for (const result of added) {
    const { startLine } = result.locations[0].physicalLocation.region;
    console.error(`- ${uriOf(result)}:${startLine} ${result.message.text}`);
  }
  process.exitCode = 1;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
