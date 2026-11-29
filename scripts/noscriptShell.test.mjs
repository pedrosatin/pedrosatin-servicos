// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

const indexHtml = new URL('../index.html', import.meta.url);

test('noscript avisa sobre JavaScript sem prometer preços', async () => {
  const html = await readFile(indexHtml, 'utf8');
  const bloco = html.match(/<noscript\b[\s\S]*?<\/noscript>/i);
  expect(bloco).not.toBeNull();

  const aviso = bloco[0];
  expect(aviso).toMatch(/análise automática/i);
  expect(aviso).toMatch(/JavaScript/);
  expect(aviso).toMatch(/condições/i);
  expect(aviso).toMatch(/contato/i);
  expect(aviso).not.toMatch(/pre[cç]os/i);
  expect(aviso).not.toMatch(/faixa/i);
  expect(aviso).not.toMatch(/R\s*\$/);
});
