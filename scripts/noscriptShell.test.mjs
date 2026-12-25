// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { render } from '../src/entry-server.tsx';
import { NOTA_DOS_PRECOS, SERVICES, textoDoPreco } from '../src/lib/services.ts';

const indexHtml = new URL('../index.html', import.meta.url);

test('noscript avisa sobre JavaScript e cita os preços iniciais sem copiar valores', async () => {
  const html = await readFile(indexHtml, 'utf8');
  const bloco = html.match(/<noscript\b[\s\S]*?<\/noscript>/i);
  expect(bloco).not.toBeNull();

  const aviso = bloco[0];
  expect(aviso).toMatch(/análise automática/i);
  expect(aviso).toMatch(/JavaScript/);
  expect(aviso).toMatch(/preços iniciais/i);
  expect(aviso).toMatch(/condições/i);
  expect(aviso).toMatch(/contato/i);
  expect(aviso).not.toMatch(/faixa/i);
  expect(aviso).not.toMatch(/R\s*\$/);
});

test('o que o noscript promete sai no HTML pré-renderizado', () => {
  const html = render();
  const cards = html.match(/<article class="lp-service">[\s\S]*?<\/article>/g) ?? [];

  expect(cards).toHaveLength(SERVICES.length);
  SERVICES.forEach((service, indice) => {
    expect(cards[indice]).toContain(`a partir de <strong>${textoDoPreco(service.precoInicial)}</strong>`);
  });
  expect(html).toContain(NOTA_DOS_PRECOS);
  expect(html).toContain('>Como o trabalho funciona<');
  expect(html).toContain('https://wa.me/');
});

test('title e description cabem no snippet e o espelho pages.dev sai do índice', async () => {
  const html = await readFile(indexHtml, 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/<meta\s+name="description"\s+content="([^"]+)"/)[1];
  expect(title.length).toBeLessThanOrEqual(60);
  expect(description.length).toBeLessThanOrEqual(155);

  const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  expect(headers).toMatch(/^https:\/\/:projeto\.pages\.dev\/\*\n\s+X-Robots-Tag: noindex$/m);
});
