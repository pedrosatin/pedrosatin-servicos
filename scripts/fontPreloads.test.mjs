
// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';
import { collectFontPreloads, isCriticalFontPreload } from './fontPreloads.mjs';

let directory;

afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

describe('isCriticalFontPreload', () => {
  test('aceita só Inter no caminho crítico', () => {
    expect(isCriticalFontPreload('inter-latin-abc123.woff2')).toBe(true);
    expect(isCriticalFontPreload('Inter-latin.woff2')).toBe(true);
    expect(isCriticalFontPreload('jetbrains-mono-latin-xyz.woff2')).toBe(false);
    expect(isCriticalFontPreload('jetbrains-mono-latin.woff2')).toBe(false);
    expect(isCriticalFontPreload('roboto-mono.woff2')).toBe(false);
  });
});

describe('collectFontPreloads', () => {
  test('precarrega Inter e ignora JetBrains Mono mesmo se o arquivo estiver em assets', async () => {
    directory = await mkdtemp(`${tmpdir()}/font-preloads-`);
    const dist = pathToFileURL(`${directory}/`);
    await mkdir(new URL('assets/', dist));
    await writeFile(new URL('assets/inter-latin-aaa.woff2', dist), 'inter');
    await writeFile(new URL('assets/jetbrains-mono-latin-bbb.woff2', dist), 'jb');

    const result = await collectFontPreloads(dist);

    expect(result.count).toBe(1);
    expect(result.critical).toEqual(['inter-latin-aaa.woff2']);
    expect(result.tags).toContain('/assets/inter-latin-aaa.woff2');
    expect(result.tags).not.toMatch(/jetbrains/i);
    expect(result.fonts).toEqual(
      expect.arrayContaining([
        'inter-latin-aaa.woff2',
        'jetbrains-mono-latin-bbb.woff2',
      ]),
    );
  });

  test('falha se Inter sumiu do bundle', async () => {
    directory = await mkdtemp(`${tmpdir()}/font-preloads-`);
    const dist = pathToFileURL(`${directory}/`);
    await mkdir(new URL('assets/', dist));
    await writeFile(new URL('assets/jetbrains-mono-latin-bbb.woff2', dist), 'jb');

    await expect(collectFontPreloads(dist)).rejects.toThrow(/Inter/);
  });
});

describe('fontes e stack mono da home', () => {
  test('não declara @font-face de JetBrains Mono', async () => {
    const cssPath = fileURLToPath(new URL('../src/fontes/fontes.css', import.meta.url));
    const css = await readFile(cssPath, 'utf8');
    expect(css).toMatch(/font-family:\s*'Inter'/);
    expect(css).not.toMatch(/JetBrains/i);
    expect(css).not.toMatch(/jetbrains-mono/i);
  });

  test('LandingPage usa stack monoespaçada de sistema em --mono', async () => {
    const cssPath = fileURLToPath(new URL('../src/site/LandingPage.css', import.meta.url));
    const css = await readFile(cssPath, 'utf8');
    expect(css).toMatch(/--mono:\s*ui-monospace/);
    expect(css).not.toMatch(/--mono:[^;]*JetBrains/i);
  });
});
