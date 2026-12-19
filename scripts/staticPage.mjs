import { ROOT_MARKER } from './notFoundPage.mjs';

const escapeHtml = (value) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const REMOVIDOS = [
  /\s*<script\s+type="module"[^>]*><\/script>/g,
  /\s*<link\s+rel="modulepreload"[^>]*\/?>/g,
  /\s*<link[^>]*type="application\/json\+oembed"[^>]*\/?>/g,
  /\s*<noscript>[\s\S]*?<\/noscript>/g,
];

const removeAteEstabilizar = (html, pattern) => {
  let atual = html;
  for (let anterior = ''; anterior !== atual;) {
    anterior = atual;
    atual = atual.replace(pattern, '');
  }
  return atual;
};

const contentOf = (attribute, name) =>
  new RegExp(`(<meta\\s+${attribute}="${name}"\\s+content=")[^"]*("\\s*/?>)`);

const SWAPS = (meta) => [
  [/(<link\s+rel="canonical"\s+href=")[^"]*("\s*\/?>)/, meta.url],
  [contentOf('name', 'description'), meta.description],
  [contentOf('property', 'og:title'), meta.title],
  [contentOf('property', 'og:description'), meta.description],
  [contentOf('property', 'og:url'), meta.url],
  [contentOf('name', 'twitter:title'), meta.title],
  [contentOf('name', 'twitter:description'), meta.description],
];

function assertValid(html, { title, description, url }) {
  const checks = [
    [html.includes('type="module"'), 'Script do app vazou para a página estática.'],
    [html.includes('modulepreload'), 'Preload do bundle vazou para a página estática.'],
    [html.includes(ROOT_MARKER), 'Marcador root não foi substituído na página estática.'],
    [!html.includes(`<title>${escapeHtml(title)}</title>`), 'Title ausente na página estática.'],
    [!html.includes(`content="${escapeHtml(description)}"`), 'Description ausente na página estática.'],
    [!html.includes(`<link rel="canonical" href="${url}"`), 'Canonical ausente na página estática.'],
    [!html.includes(`property="og:url" content="${url}"`), 'og:url ausente na página estática.'],
  ];
  for (const [failed, message] of checks) {
    if (failed) throw new Error(message);
  }
}

export function buildStaticPageHtml(shellHtml, meta) {
  if (!shellHtml.includes(ROOT_MARKER)) {
    throw new Error(`Marcador ${ROOT_MARKER} não encontrado para gerar a página estática.`);
  }
  let html = shellHtml.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(meta.title)}</title>`);
  for (const [pattern, value] of SWAPS(meta)) {
    html = html.replace(pattern, (_, open, close) => `${open}${escapeHtml(value)}${close}`);
  }
  for (const pattern of REMOVIDOS) html = removeAteEstabilizar(html, pattern);
  html = html
    .replace(ROOT_MARKER, () => `<div id="root">${meta.body}</div>`);
  assertValid(html, meta);
  return html;
}
