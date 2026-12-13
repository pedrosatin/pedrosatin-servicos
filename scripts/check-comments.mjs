#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE_PATH = path.join(ROOT, 'comments-baseline.json');
const SCOPE_DIRS = ['src', 'worker', 'shared', 'scripts'];
const CONFIG_FILES = [
  'vite.config.ts',
  'vitest.config.ts',
  'vitest.setup.ts',
  'worker/wrangler.toml',
];
const EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-ssr', 'graphify-out']);

const EXCEPTION_RE = [
  /^#!/,
  /^\/\/\s*@ts-/,
  /^\/\/\s*eslint-disable/,
  /^\/\/\s*oxlint-disable/,
  /^\/\/\s*prettier-ignore/,
  /^\/\/\/\s*<reference/,
  /^\/\/\s*@vitest-environment/,
  /^\/\*\s*eslint-disable/,
  /^\/\*\s*oxlint-disable/,
  /^\/\*\s*prettier-ignore/,
];

export function isException(ctext, startLine) {
  const trimmed = ctext.trim();
  if (trimmed.startsWith('#!')) return true;
  if (
    startLine <= 5 &&
    /(license|copyright|spdx)/i.test(trimmed) &&
    (trimmed.startsWith('/*') || trimmed.startsWith('//'))
  ) {
    return true;
  }
  if (EXCEPTION_RE.some((re) => re.test(trimmed))) return true;
  if (/^\/\*\s*(eslint|oxlint|prettier)/.test(trimmed)) return true;
  return (
    trimmed.startsWith('/**') &&
    /@(param|returns?|return|throws|deprecated|example|template|typedef|property)\b/.test(trimmed)
  );
}

function pushComment(comments, text, span) {
  const { start, end, kind } = span;
  let sLine = 1;
  for (let k = 0; k < start; k++) if (text[k] === '\n') sLine++;
  let eLine = sLine;
  for (let k = start; k < end; k++) if (text[k] === '\n') eLine++;
  comments.push({
    start: sLine,
    end: eLine,
    kind,
    text: text.slice(start, end),
    lines: eLine - sLine + 1,
  });
}

function canStartRegex(prev) {
  if (!prev) return true;
  if (/^[A-Za-z0-9_$]+$/.test(prev)) return false;
  return prev !== ')' && prev !== ']' && prev !== '}';
}

function skipRegex(text, from) {
  let i = from + 1;
  let inClass = false;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === ']' && inClass) inClass = false;
    else if (ch === '/' && !inClass) {
      i++;
      break;
    } else if (ch === '\n') {
      break;
    }
    i++;
  }
  while (i < text.length && /[a-z]/i.test(text[i])) i++;
  return i;
}

function skipQuoted(text, from, stopAtNewline) {
  const q = text[from];
  let i = from + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === q) return i + 1;
    if (stopAtNewline && text[i] === '\n') return i;
    i++;
  }
  return i;
}

function readBlockComment(text, from, comments) {
  let i = from + 2;
  while (i < text.length - 1 && !(text[i] === '*' && text[i + 1] === '/')) i++;
  const end = Math.min(text.length, i + 2);
  pushComment(comments, text, { start: from, end, kind: 'block' });
  return end;
}

function readLineComment(text, from, comments) {
  let i = from + 2;
  while (i < text.length && text[i] !== '\n') i++;
  pushComment(comments, text, { start: from, end: i, kind: 'line' });
  return i;
}

function skipTemplate(text, from, comments) {
  let i = from + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === '`') return i + 1;
    if (text[i] === '$' && text[i + 1] === '{') {
      i = scanJs(text, i + 2, true, comments);
      continue;
    }
    i++;
  }
  return i;
}

const isIdent = (c) => /[A-Za-z0-9_$]/.test(c);
const isWs = (c) => c === ' ' || c === '\t' || c === '\r' || c === '\n';

function readIdent(text, from) {
  let i = from;
  while (i < text.length && (isIdent(text[i]) || text[i] === '.')) i++;
  return { end: i, token: text.slice(from, i) };
}

function readJsToken(text, state, comments) {
  const c = text[state.i];
  const next = text[state.i + 1];
  if (isWs(c)) {
    state.i++;
  } else if (c === '/' && next === '/') {
    state.i = readLineComment(text, state.i, comments);
    state.prev = '';
  } else if (c === '/' && next === '*') {
    state.i = readBlockComment(text, state.i, comments);
    state.prev = '';
  } else if (c === "'" || c === '"') {
    state.i = skipQuoted(text, state.i, true);
    state.prev = 'str';
  } else if (c === '`') {
    state.i = skipTemplate(text, state.i, comments);
    state.prev = 'tmpl';
  } else if (c === '/' && canStartRegex(state.prev)) {
    state.i = skipRegex(text, state.i);
    state.prev = 're';
  } else if (isIdent(c) || c === '.') {
    const ident = readIdent(text, state.i);
    state.i = ident.end;
    state.prev = ident.token;
  } else {
    state.prev = c;
    state.i++;
  }
}

function scanJs(text, from, stopOnCloseBrace, comments) {
  const state = { i: from, prev: '' };
  let depth = stopOnCloseBrace ? 1 : 0;

  while (state.i < text.length) {
    const c = text[state.i];
    if (stopOnCloseBrace && (c === '{' || c === '}')) {
      depth += c === '{' ? 1 : -1;
      state.prev = c;
      state.i++;
      if (depth === 0) return state.i;
      continue;
    }
    readJsToken(text, state, comments);
  }
  return state.i;
}

export function extractJsComments(text) {
  const comments = [];
  scanJs(text, 0, false, comments);
  return comments;
}

export function extractCssComments(text) {
  const comments = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === '/' && text[i + 1] === '*') {
      i = readBlockComment(text, i, comments);
      continue;
    }
    if (text[i] === "'" || text[i] === '"') {
      i = skipQuoted(text, i, false);
      continue;
    }
    i++;
  }
  return comments;
}

function findTomlCommentStart(line) {
  let inStr = false;
  let q = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === q) inStr = false;
      continue;
    }
    if (c === "'" || c === '"') {
      inStr = true;
      q = c;
    } else if (c === '#') {
      return i;
    }
  }
  return -1;
}

export function extractTomlComments(text) {
  const comments = [];
  const lines = text.split(/\n/);
  for (let li = 0; li < lines.length; li++) {
    const col = findTomlCommentStart(lines[li]);
    if (col !== -1) {
      comments.push({
        start: li + 1,
        end: li + 1,
        kind: 'line',
        text: lines[li].slice(col),
        lines: 1,
      });
    }
  }
  return comments;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) walk(p, out);
    } else if (EXTS.has(path.extname(ent.name))) {
      out.push(p);
    }
  }
  return out;
}

function listScopedFiles() {
  const files = [];
  for (const r of SCOPE_DIRS) walk(path.join(ROOT, r), files);
  for (const c of CONFIG_FILES) {
    const abs = path.join(ROOT, c);
    if (fs.existsSync(abs) && !files.includes(abs)) files.push(abs);
  }
  return files.toSorted();
}

function countFile(absPath) {
  const text = fs.readFileSync(absPath, 'utf8');
  const ext = path.extname(absPath);
  let found;
  if (ext === '.css') found = extractCssComments(text);
  else if (ext === '.toml') found = extractTomlComments(text);
  else found = extractJsComments(text);

  let actionable = 0;
  let actionableLines = 0;
  let exceptions = 0;
  for (const c of found) {
    if (isException(c.text, c.start)) {
      exceptions++;
      continue;
    }
    actionable++;
    actionableLines += c.lines;
  }
  return { actionable, actionableLines, exceptions };
}

function relative(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join('/');
}

function scan() {
  const counts = {};
  let total = 0;
  let totalLines = 0;
  let totalExceptions = 0;
  for (const abs of listScopedFiles()) {
    const rel = relative(abs);
    const { actionable, actionableLines, exceptions } = countFile(abs);
    totalExceptions += exceptions;
    if (actionable > 0) {
      counts[rel] = actionable;
      total += actionable;
      totalLines += actionableLines;
    }
  }
  return { counts, total, totalLines, totalExceptions };
}

function readBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) {
    return { files: {}, generatedAt: null };
  }
  return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
}

function writeBaseline(counts) {
  const payload = {
    generatedAt: new Date().toISOString(),
    total: Object.values(counts).reduce((a, n) => a + n, 0),
    files: Object.fromEntries(
      Object.entries(counts).toSorted(([a], [b]) => a.localeCompare(b)),
    ),
  };
  fs.writeFileSync(BASELINE_PATH, `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

function updateBaseline(counts, totalLines, totalExceptions) {
  const previous = readBaseline();
  const next = { ...counts };
  const raised = [];
  for (const [file, prev] of Object.entries(previous.files || {})) {
    const now = next[file] ?? 0;
    if (now > prev) {
      raised.push({ file, prev, now });
      next[file] = prev;
    }
    if (now === 0) delete next[file];
  }
  if (raised.length) {
    console.error('check-comments --update: recusou subir o baseline:');
    for (const r of raised) {
      console.error(`  ${r.file}: ${r.prev} → ${r.now}`);
    }
    process.exit(1);
  }
  const written = writeBaseline(next);
  console.log(
    `comments baseline updated: ${written.total} comentários acionáveis em ${Object.keys(written.files).length} arquivos (${totalLines} linhas neste scan; ${totalExceptions} exceções ignoradas)`,
  );
}

function main() {
  const update = process.argv.includes('--update');
  const { counts, total, totalLines, totalExceptions } = scan();

  if (update) {
    updateBaseline(counts, totalLines, totalExceptions);
    process.exit(0);
  }

  const baseline = readBaseline();
  const baselineFiles = baseline.files || {};
  const failures = [];

  for (const [file, count] of Object.entries(counts)) {
    if (!(file in baselineFiles)) {
      failures.push(`${file}: arquivo novo com ${count} comentário(s) (baseline ausente)`);
      continue;
    }
    if (count > baselineFiles[file]) {
      failures.push(
        `${file}: ${count} comentário(s), acima do baseline ${baselineFiles[file]}`,
      );
    }
  }

  if (failures.length) {
    console.error('check-comments: falhou o ratchet de comentários');
    for (const f of failures) console.error(`  ${f}`);
    console.error(
      'Apague os comentários novos ou rode `node scripts/check-comments.mjs --update` só depois de reduzir contagens.',
    );
    process.exit(1);
  }

  const baselineTotal = Object.values(baselineFiles).reduce((a, n) => a + n, 0);
  console.log(
    `check-comments: ok (${total}/${baselineTotal} comentários acionáveis; ${totalExceptions} exceções; ${totalLines} linhas acionáveis no scan)`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
