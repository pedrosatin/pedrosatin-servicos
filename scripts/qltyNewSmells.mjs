#!/usr/bin/env node
import { cpSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { changesSince, run, withWorktree } from './gitBase.mjs';

const QLTY = process.env.QLTY_BIN ?? 'qlty';

const uriOf = (result) =>
  decodeURIComponent(result.locations[0].physicalLocation.artifactLocation.uri);

const keyOf = (result, renames) => {
  const uri = uriOf(result);
  const subject = result.ruleId.endsWith('-code')
    ? (result.properties?.structural_hash ?? '')
    : result.message.text.replace(/\s*\(.*?\)/g, '');
  return [result.ruleId, renames.get(uri) ?? uri, subject].join(' | ');
};

const COUNT_RE = /\(\s*count\s*=\s*(\d+(?:\.\d+)?)\s*\)/i;

const metricOf = (result) => {
  if (result.ruleId.endsWith('-code')) return null;
  if (typeof result.properties?.actual === 'number') return result.properties.actual;
  const match = COUNT_RE.exec(result.message.text);
  return match ? Number(match[1]) : null;
};

export const findNewSmells = (base, head, renames = new Map()) => {
  const buckets = new Map();
  for (const result of base) {
    const key = keyOf(result, new Map());
    const list = buckets.get(key) ?? [];
    list.push(metricOf(result));
    buckets.set(key, list);
  }
  for (const list of buckets.values()) {
    list.sort((a, b) => (a ?? -Infinity) - (b ?? -Infinity));
  }
  return head.filter((result) => {
    const key = keyOf(result, renames);
    const list = buckets.get(key);
    if (!list || list.length === 0) return true;
    const value = metricOf(result);
    if (value === null) {
      list.shift();
      return false;
    }
    const idx = list.findIndex((baseVal) => baseVal === null || value <= baseVal);
    if (idx !== -1) {
      list.splice(idx, 1);
      return false;
    }
    return true;
  });
};

const scan = (cwd) =>
  JSON.parse(run(QLTY, ['smells', '--all', '--sarif', '--quiet'], cwd)).runs[0].results;

const scanRef = (ref, root) =>
  withWorktree(ref, root, (dir) => {
    cpSync(path.join(root, '.qlty/qlty.toml'), path.join(dir, '.qlty/qlty.toml'));
    return scan(dir);
  });

const main = () => {
  const upstream = process.argv[2] ?? 'origin/master';
  const changes = changesSince(upstream);
  if (!changes) return;
  const { root, base, renames } = changes;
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
