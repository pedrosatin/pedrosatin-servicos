
import { readdir } from 'node:fs/promises';

export function isCriticalFontPreload(name) {
  return /^inter.*\.woff2$/i.test(name);
}

export async function collectFontPreloads(distDir) {
  const assets = await readdir(new URL('assets/', distDir));
  const fonts = assets.filter((name) => name.endsWith('.woff2'));
  const critical = fonts.filter(isCriticalFontPreload);

  if (critical.length === 0) {
    throw new Error(
      'Nenhuma fonte Inter .woff2 em dist/assets/. O import em index.css saiu?',
    );
  }

  const tags = critical
    .map(
      (name) =>
        `<link rel="preload" href="/assets/${name}" as="font" type="font/woff2" crossorigin />`,
    )
    .join('\n    ');

  return { tags, count: critical.length, fonts, critical };
}
