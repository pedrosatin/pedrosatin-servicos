#!/usr/bin/env node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { run } from './gitBase.mjs';
import { parseReport } from './oxlintNewDiagnostics.mjs';

const THRESHOLD = 30;
const TOP = 20;
const TARGETS = ['src', 'shared', 'worker/src'];
const SKIPPED = /\.(?:test\.[cm]?[jt]sx?|d\.ts)$/;
const MEASURE_ALL = {
  plugins: [],
  categories: { correctness: 'off' },
  rules: { 'eslint/complexity': ['error', { max: 0 }] },
};

export const crapScore = (complexity, coverage) =>
  complexity ** 2 * (1 - coverage) ** 3 + complexity;

const emptyRecord = () => ({ lines: new Map(), declared: new Map(), calls: new Map() });

const addEntry = (record, tag, value) => {
  const [first, ...rest] = value.split(',');
  if (tag === 'DA') record.lines.set(Number(first), Number(rest[0]));
  if (tag === 'FN') record.declared.set(rest.at(-1), Number(first));
  if (tag === 'FNDA') record.calls.set(rest.join(','), Number(first));
};

export const parseLcov = (text) => {
  const files = new Map();
  let record = emptyRecord();
  for (const line of text.split(/\r?\n/)) {
    const separator = line.indexOf(':');
    const tag = line.slice(0, separator);
    const value = line.slice(separator + 1);
    if (tag === 'SF') {
      record = emptyRecord();
      files.set(value.replaceAll('\\', '/'), record);
    } else {
      addEntry(record, tag, value);
    }
  }
  return files;
};

const callsAt = (record, line) =>
  [...record.declared]
    .filter(([, declaredAt]) => declaredAt === line)
    .map(([name]) => record.calls.get(name) ?? 0);

const isInside = (inner, outer) =>
  inner !== outer && inner.start >= outer.start && inner.end <= outer.end;

export const coverageOf = (fn, siblings, record) => {
  if (!record) return 0;
  const calls = callsAt(record, fn.line);
  if (calls.length > 0 && calls.every((hits) => hits === 0)) return 0;
  const nested = siblings.filter((other) => isInside(other, fn));
  const own = [...record.lines].filter(
    ([line]) =>
      line >= fn.line &&
      line <= fn.endLine &&
      !nested.some((child) => line > child.line && line < child.endLine),
  );
  if (own.length === 0) return calls.length > 0 ? 1 : 0;
  return own.filter(([, hits]) => hits > 0).length / own.length;
};

const nameOf = (message, before) =>
  /`([^`]+)`/.exec(message)?.[1] ??
  /(?:const|let)\s+([\w$]+)\b[^=]*=\s*(?:async\s*)?$/.exec(before)?.[1] ??
  /([\w$]+)\s*[=:]\s*(?:async\s*)?$/.exec(before)?.[1] ??
  '(anônima)';

export const toFunction = ({ message, filename, labels }, source) => {
  const { offset, length, line } = labels[0].span;
  const body = source.subarray(offset, offset + length).toString('utf8');
  const lineStart = source.lastIndexOf('\n', offset) + 1;
  return {
    file: filename,
    name: nameOf(message, source.subarray(lineStart, offset).toString('utf8')),
    complexity: Number(/complexity of (\d+)/.exec(message)[1]),
    start: offset,
    end: offset + length,
    line,
    endLine: line + body.split('\n').length - 1,
  };
};

export const scoreFunctions = (functions, coverage) => {
  const byFile = Map.groupBy(functions, (fn) => fn.file);
  return functions
    .map((fn) => {
      const covered = coverageOf(fn, byFile.get(fn.file), coverage.get(fn.file));
      return { ...fn, coverage: covered, crap: crapScore(fn.complexity, covered) };
    })
    .toSorted((a, b) => b.crap - a.crap || a.file.localeCompare(b.file) || a.start - b.start);
};

export const lineCoverage = (coverage, files) => {
  const hits = files.flatMap((file) => [...(coverage.get(file)?.lines.values() ?? [])]);
  return hits.length === 0 ? 0 : hits.filter((count) => count > 0).length / hits.length;
};

const percent = (ratio) => `${(ratio * 100).toFixed(1)}%`;

const toRow = ({ file, line, name, complexity, coverage, crap }) =>
  `| ${crap > THRESHOLD ? '⚠️ ' : ''}${crap.toFixed(1)} | ${complexity} | ${percent(coverage)} | \`${name}\` | ${file}:${line} |`;

export const renderReport = (scored, totalCoverage) => {
  const hotspots = scored.filter(({ crap }) => crap > THRESHOLD);
  return [
    '## CRAP score',
    '',
    `Funções: ${scored.length}. Cobertura de linhas: ${percent(totalCoverage)}. CRAP > ${THRESHOLD}: ${hotspots.length}.`,
    '',
    '| CRAP | Complexidade | Cobertura | Função | Local |',
    '| ---: | ---: | ---: | --- | --- |',
    ...scored.slice(0, Math.max(TOP, hotspots.length)).map(toRow),
  ].join('\n');
};

const lint = (root, config, targets) => {
  const bin = path.join(root, 'node_modules/.bin/oxlint');
  try {
    return run(bin, ['-c', config, '-f', 'json', ...targets], root);
  } catch (error) {
    if (error.status !== 1) throw error;
    return error.stdout;
  }
};

const measureComplexity = (root, targets) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'crap-'));
  try {
    const config = path.join(dir, 'oxlintrc.json');
    writeFileSync(config, JSON.stringify(MEASURE_ALL));
    return parseReport(lint(root, config, targets)).filter(
      ({ code, filename }) => code === 'eslint(complexity)' && !SKIPPED.test(filename),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const main = () => {
  const root = process.cwd();
  const targets = process.argv.length > 2 ? process.argv.slice(2) : TARGETS;
  const coverage = parseLcov(readFileSync(path.join(root, 'coverage/lcov.info'), 'utf8'));
  const sources = new Map();
  const functions = measureComplexity(root, targets).map((diagnostic) => {
    const { filename } = diagnostic;
    if (!sources.has(filename)) sources.set(filename, readFileSync(path.join(root, filename)));
    return toFunction(diagnostic, sources.get(filename));
  });
  const scored = scoreFunctions(functions, coverage);
  console.log(renderReport(scored, lineCoverage(coverage, [...sources.keys()])));
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
