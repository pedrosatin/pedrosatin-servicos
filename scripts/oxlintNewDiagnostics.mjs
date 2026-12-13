#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { changesSince, withWorktree } from './gitBase.mjs';

const METRIC_RULES = new Set([
  'eslint(complexity)',
  'eslint(max-depth)',
  'eslint(max-lines-per-function)',
  'eslint(max-nested-callbacks)',
  'eslint(max-params)',
]);
const MEASURE = /(?<![\w`'])\d+(?![\w`'])/;

const describe = ({ code, message }) => {
  if (!METRIC_RULES.has(code)) return { subject: message, value: 0 };
  const measured = message.replace(/\s*Maximum allowed is \d+\.?/, '');
  return {
    subject: measured.replace(MEASURE, 'N'),
    value: Number(MEASURE.exec(measured)?.[0] ?? 0),
  };
};

const group = (diagnostics, renames) => {
  const groups = new Map();
  for (const diagnostic of diagnostics) {
    const { subject, value } = describe(diagnostic);
    const file = renames.get(diagnostic.filename) ?? diagnostic.filename;
    const anchor = METRIC_RULES.has(diagnostic.code) ? (diagnostic.sourceLine ?? '') : '';
    const key = [diagnostic.code, file, subject, anchor].join(' | ');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ diagnostic, value });
  }
  return groups;
};

const unmatched = (before, after) => {
  const allowed = before.map(({ value }) => value).toSorted((a, b) => b - a);
  let used = 0;
  return after
    .toSorted((a, b) => b.value - a.value)
    .filter(({ value }) => {
      if (used >= allowed.length || value > allowed[used]) return true;
      used += 1;
      return false;
    })
    .map(({ diagnostic }) => diagnostic);
};

export const findNewDiagnostics = (base, head, renames = new Map()) => {
  const before = group(base, new Map());
  return [...group(head, renames)].flatMap(([key, after]) =>
    unmatched(before.get(key) ?? [], after),
  );
};

export const parseReport = (stdout) => {
  const report = JSON.parse(stdout);
  if (!report.number_of_files) throw new Error('O Oxlint não analisou nenhum arquivo.');
  return report.diagnostics;
};

const attachSourceLines = (diagnostics, cwd) => {
  const cache = new Map();
  return diagnostics.map((diagnostic) => {
    if (!METRIC_RULES.has(diagnostic.code)) return diagnostic;
    const line = diagnostic.labels?.[0]?.span?.line;
    if (!line) return diagnostic;
    if (!cache.has(diagnostic.filename)) {
      const fullPath = path.join(cwd, diagnostic.filename);
      cache.set(
        diagnostic.filename,
        existsSync(fullPath) ? readFileSync(fullPath, 'utf8').split('\n') : [],
      );
    }
    return { ...diagnostic, sourceLine: cache.get(diagnostic.filename)[line - 1]?.trim() ?? '' };
  });
};

const scan = (bin, cwd) => {
  try {
    return attachSourceLines(
      parseReport(
        execFileSync(bin, ['-f', 'json'], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
      ),
      cwd,
    );
  } catch (error) {
    if (error.status !== 1) throw error;
    return attachSourceLines(parseReport(error.stdout), cwd);
  }
};

const scanBase = (bin, ref, root) =>
  withWorktree(ref, root, (dir) => {
    cpSync(path.join(root, '.oxlintrc.json'), path.join(dir, '.oxlintrc.json'));
    for (const modules of ['node_modules', 'worker/node_modules']) {
      const source = path.join(root, modules);
      if (existsSync(source)) symlinkSync(source, path.join(dir, modules), 'dir');
    }
    return scan(bin, dir);
  });

const report = (title, diagnostics) => {
  console.error(title);
  for (const { code, filename, labels, message } of diagnostics) {
    console.error(`- ${filename}:${labels[0]?.span.line ?? 1} ${code}: ${message}`);
  }
  process.exitCode = 1;
};

const main = () => {
  const upstream = process.argv[2] ?? 'origin/master';
  const changes = changesSince(upstream);
  if (!changes) return;
  const { root, base, renames } = changes;
  const bin = path.join(root, 'node_modules/.bin/oxlint');
  const head = scan(bin, root);
  const errors = head.filter(({ severity }) => severity === 'error');
  if (errors.length > 0) report(`${errors.length} erro(s) do Oxlint:`, errors);

  const warnings = head.filter(({ severity }) => severity !== 'error');
  const added = findNewDiagnostics(scanBase(bin, base, root), warnings, renames);
  if (added.length > 0) {
    report(`${added.length} aviso(s) novo(s) ou piorado(s) em relação a ${upstream}:`, added);
  } else {
    console.log(`Nenhum aviso novo do Oxlint em relação a ${upstream}.`);
  }
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
