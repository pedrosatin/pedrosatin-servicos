// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { SERVICES, textoDoPreco } from '../src/lib/services.ts';

test.each(['llms.txt', 'llms-full.txt'])('%s publica os mesmos valores iniciais dos cards, na ordem', async (arquivo) => {
  const texto = await readFile(new URL(`../public/${arquivo}`, import.meta.url), 'utf8');
  const publicados = [...texto.matchAll(/A partir de (R\$ [\d.]*\d)\./g)].map((m) => m[1]);

  expect(publicados).toEqual(SERVICES.map((service) => textoDoPreco(service.precoInicial)));
});
