import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

const css = await readFile(new URL('../src/site/LandingPage.css', import.meta.url), 'utf8');

test('o reset de parágrafo não vence a margem das classes', () => {
  expect(css).toMatch(/^:where\(\.lp\) p \{\n {2}margin: 0;/m);
  expect(css).not.toMatch(/^\.lp p \{/m);
});

test('nenhum texto vai em caixa alta e nenhuma caixa tem lateral colorida', () => {
  expect(css).not.toMatch(/text-transform:\s*uppercase/);
  expect(css).not.toMatch(/border-(left|inline-start)(-width|-color)?:/);
});
