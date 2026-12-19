
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { collectFontPreloads } from './fontPreloads.mjs';
import { buildHomeMarkdown } from './homeMarkdown.mjs';
import { inlineStyles } from './inlineStyles.mjs';
import { faltasNoSsr, render, renderPublicarLovable } from '../dist-ssr/entry-server.js';
import { buildNotFoundHtml, ROOT_MARKER } from './notFoundPage.mjs';
import { updateSitemapDate } from './sitemap.mjs';
import { buildStaticPageHtml } from './staticPage.mjs';

const dist = new URL('../dist/', import.meta.url);
const page = new URL('index.html', dist);
const notFoundPage = new URL('404.html', dist);
const publicarLovableDir = new URL('publicar-app-lovable/', dist);
const sitemap = new URL('sitemap.xml', dist);
const ssrDir = new URL('../dist-ssr/', import.meta.url);
const markdownPage = new URL('index.md', dist);
const SITE_ORIGIN = 'https://servicos.pedrosatin.com';
const MARKDOWN_ALTERNATE = `<link rel="alternate" type="text/markdown" href="${SITE_ORIGIN}/index.md" />`;

function assertCompleteBody(body) {
  const faltas = faltasNoSsr(body);
  if (faltas.length > 0) {
    throw new Error(`SSR incompleto. Falta: ${faltas.join(', ')}.`);
  }
}

function countWords(html) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .trim()
    .split(/\s+/).length;
}

const template = await inlineStyles(dist);

if (!template.includes(ROOT_MARKER)) {
  throw new Error(`Marcador ${ROOT_MARKER} não encontrado em dist/index.html.`);
}

const { tags: preloads, count: fontCount } = await collectFontPreloads(dist);
const shellHtml = template.replace('</head>', () => `  ${preloads}\n  </head>`);

const body = render();
assertCompleteBody(body);
const indexHtml = shellHtml
  .replace(ROOT_MARKER, () => `<div id="root">${body}</div>`)
  .replace('</head>', () => `  ${MARKDOWN_ALTERNATE}\n  </head>`);
await writeFile(page, indexHtml);
await writeFile(markdownPage, buildHomeMarkdown(body, { url: `${SITE_ORIGIN}/` }));

const notFoundHtml = buildNotFoundHtml(shellHtml);
await writeFile(notFoundPage, notFoundHtml);

const publicarLovableHtml = buildStaticPageHtml(shellHtml, renderPublicarLovable());
await mkdir(publicarLovableDir, { recursive: true });
await writeFile(new URL('index.html', publicarLovableDir), publicarLovableHtml);

const today = new Date().toISOString().slice(0, 10);
await updateSitemapDate(sitemap, today);
await rm(ssrDir, { recursive: true, force: true });

console.log(
  `prerender: ${countWords(body)} palavras, ${fontCount} fonte(s) em preload, 404.html e publicar-app-lovable/ geradas, sitemap em ${today}`,
);
