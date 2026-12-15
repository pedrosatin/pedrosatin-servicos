import { readFile, writeFile } from 'node:fs/promises';

export const setLastmod = (xml, today) =>
  xml.replace(/<lastmod>[^<]*<\/lastmod>/g, () => `<lastmod>${today}</lastmod>`);

export async function updateSitemapDate(sitemapPath, today) {
  const xml = await readFile(sitemapPath, 'utf8');
  await writeFile(sitemapPath, setLastmod(xml, today));
}
