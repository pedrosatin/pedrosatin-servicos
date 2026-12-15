import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { setLastmod } from './sitemap.mjs';

const lerSitemap = () => readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8');

test('o sitemap lista a home e a página Publicar app do Lovable', async () => {
  const xml = await lerSitemap();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  expect(locs).toEqual([
    'https://servicos.pedrosatin.com/',
    'https://servicos.pedrosatin.com/publicar-app-lovable/',
  ]);
});

test('setLastmod reescreve o lastmod de todas as URLs', async () => {
  const xml = setLastmod(await lerSitemap(), '2030-05-06');
  const datas = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);

  expect(datas).toEqual(['2030-05-06', '2030-05-06']);
});
