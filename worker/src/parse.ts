import type { HtmlReport, ImageStats, ScriptStats, RobotsReport } from '../../shared/report-types.ts';
import { isRecord, jsonLdChildren, jsonLdTypesOf } from './guards.ts';

export type { HtmlReport, RobotsReport } from '../../shared/report-types.ts';

const ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#039;': "'",
  '&#x27;': "'",
  '&#X27;': "'",
};
const ENTITIES_REGEX = /&(?:nbsp|amp|lt|gt|quot|#0?39|#[xX]27);/g;

const decodeEntities = (value: string): string => {
  if (!value.includes('&')) return value;
  return value.replace(ENTITIES_REGEX, (match) => ENTITY_MAP[match] ?? match);
};

const stringEncoder = new TextEncoder();
const stringDecoder = new TextDecoder();

const detach = (value: string): string =>
  value.length === 0 ? '' : stringDecoder.decode(stringEncoder.encode(value));

const clean = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const text = decodeEntities(value).replace(/\s+/g, ' ').trim();
  return text.length > 0 ? detach(text) : null;
};

const escapeRegExp = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const attrRegexCache = new Map<string, RegExp>();

const attr = (tag: string, name: string): string | null => {
  let regex = attrRegexCache.get(name);
  if (!regex) {
    regex = new RegExp(`\\b${escapeRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s">]+))`, 'i');
    attrRegexCache.set(name, regex);
  }
  const match = regex.exec(tag);
  if (match) {
    return match[1] ?? match[2] ?? match[3] ?? null;
  }
  return null;
};

export interface ParseWork {
  scans: number;
  chars: number;
}

let activeWork: ParseWork | null = null;

const recordWork = (chars: number): void => {
  if (!activeWork) return;
  activeWork.scans++;
  activeWork.chars += chars;
};

type SyncFn<T> = () => T extends PromiseLike<unknown> ? never : T;

export const measureParseWork = <T>(run: SyncFn<T>): { result: T; work: ParseWork } => {
  const work: ParseWork = { scans: 0, chars: 0 };
  const previous = activeWork;
  activeWork = work;
  try {
    return { result: run(), work };
  } finally {
    activeWork = previous;
  }
};

const searchFrom = (text: string, pattern: RegExp, from: number): RegExpExecArray | null => {
  pattern.lastIndex = from;
  const match = pattern.exec(text);
  if (activeWork) recordWork((match ? match.index + match[0].length : text.length) - from);
  return match;
};

const findFrom = (text: string, needle: string, from: number): number => {
  const index = text.indexOf(needle, from);
  if (activeWork) recordWork((index === -1 ? text.length : index + needle.length) - from);
  return index;
};

interface RawElement {
  start: number;
  end: number;
  openTag: string;
  content: string;
}

function* rawElements(
  html: string,
  open: RegExp,
  close: RegExp,
  accept?: (openTag: string) => boolean,
): Generator<RawElement, void> {
  let match = searchFrom(html, open, 0);
  while (match) {
    const start = match.index;
    const gt = findFrom(html, '>', start);
    if (gt === -1) return;
    const openTag = html.slice(start, gt + 1);
    if (accept && !accept(openTag)) {
      match = searchFrom(html, open, gt + 1);
      continue;
    }
    const closing = searchFrom(html, close, gt + 1);
    if (!closing) return;
    const end = closing.index + closing[0].length;
    yield { start, end, openTag, content: html.slice(gt + 1, closing.index) };
    match = searchFrom(html, open, end);
  }
}

const removeElements = (html: string, open: RegExp, close: RegExp): string => {
  const parts: string[] = [];
  let last = 0;
  for (const element of rawElements(html, open, close)) {
    parts.push(html.slice(last, element.start), ' ');
    last = element.end;
  }
  if (last === 0) return html;
  parts.push(html.slice(last));
  return parts.join('');
};

const replaceTags = (text: string): string => {
  const parts: string[] = [];
  let last = 0;
  let lt = findFrom(text, '<', 0);
  while (lt !== -1) {
    const gt = findFrom(text, '>', lt + 1);
    if (gt === -1) break;
    if (gt === lt + 1) {
      lt = findFrom(text, '<', lt + 1);
      continue;
    }
    parts.push(text.slice(last, lt), ' ');
    last = gt + 1;
    lt = findFrom(text, '<', last);
  }
  if (last === 0) return text;
  parts.push(text.slice(last));
  return parts.join('');
};

const SCRIPT_OPEN = /<script\b/gi;
const STYLE_OPEN = /<style\b/gi;
const NOSCRIPT_OPEN = /<noscript\b/gi;
const TITLE_OPEN = /<title\b/gi;
const H1_OPEN = /<h1\b/gi;
const META_OPEN = /<meta\b/gi;
const SCRIPT_CLOSE = /<\/script>/gi;
const STYLE_CLOSE = /<\/style>/gi;
const NOSCRIPT_CLOSE = /<\/noscript>/gi;
const TITLE_CLOSE = /<\/title>/gi;
const H1_CLOSE = /<\/h1>/gi;

const TAG_OPEN = /<(meta|img|script|link|html)\b/gi;

type TagName = 'meta' | 'img' | 'script' | 'link' | 'html';

const TAG_BY_NAME: Record<string, TagName> = {
  meta: 'meta',
  img: 'img',
  script: 'script',
  link: 'link',
  html: 'html',
};

const groupTags = (html: string): Record<TagName, string[]> => {
  const groups: Record<TagName, string[]> = { meta: [], img: [], script: [], link: [], html: [] };
  let match = searchFrom(html, TAG_OPEN, 0);
  while (match) {
    const gt = findFrom(html, '>', match.index);
    if (gt === -1) break;
    const tag = match[1] ? TAG_BY_NAME[match[1].toLowerCase()] : undefined;
    if (tag) groups[tag].push(html.slice(match.index, gt + 1));
    match = searchFrom(html, TAG_OPEN, gt + 1);
  }
  return groups;
};

const storeMetaAttr = (
  dict: Map<string, string>,
  tag: string,
  attrName: 'name' | 'property',
  content: string,
): void => {
  const raw = attr(tag, attrName);
  if (!raw) return;
  const key = `${attrName}:${raw.toLowerCase()}`;
  if (!dict.has(key)) dict.set(key, content);
};

const parseMetaTags = (tags: string[]): Map<string, string> => {
  const dict = new Map<string, string>();
  for (const tag of tags) {
    const contentAttr = attr(tag, 'content');
    const content = contentAttr === null ? null : clean(contentAttr);
    if (content === null) continue;
    storeMetaAttr(dict, tag, 'name', content);
    storeMetaAttr(dict, tag, 'property', content);
  }
  return dict;
};

const RAW_TEXT_OR_COMMENT_OPEN = /<(script|style)\b|<!--/gi;
const SCRIPT_END = /<\/script\s*>/gi;
const STYLE_END = /<\/style\s*>/gi;

interface RawSkipState {
  noGt: boolean;
  noClose: Record<string, boolean>;
}

const advancePastRawTag = (html: string, start: number, rawName: string, state: RawSkipState): number => {
  if (state.noGt || state.noClose[rawName]) return start + 1;
  const gt = findFrom(html, '>', start);
  if (gt === -1) {
    state.noGt = true;
    return start + 1;
  }
  const closing = searchFrom(html, rawName === 'script' ? SCRIPT_END : STYLE_END, gt + 1);
  if (!closing) {
    state.noClose[rawName] = true;
    return start + 1;
  }
  return closing.index + closing[0].length;
};

const stripComments = (html: string): string => {
  const parts: string[] = [];
  let last = 0;
  const state: RawSkipState = { noGt: false, noClose: {} };
  let match = searchFrom(html, RAW_TEXT_OR_COMMENT_OPEN, 0);

  while (match) {
    const start = match.index;
    const rawName = match[1]?.toLowerCase();
    if (rawName) {
      match = searchFrom(html, RAW_TEXT_OR_COMMENT_OPEN, advancePastRawTag(html, start, rawName, state));
      continue;
    }

    const commentEnd = findFrom(html, '-->', start + 4);
    parts.push(html.slice(last, start), ' ');
    if (commentEnd === -1) {
      last = html.length;
      break;
    }
    last = commentEnd + 3;
    match = searchFrom(html, RAW_TEXT_OR_COMMENT_OPEN, last);
  }

  if (last === 0) return html;
  parts.push(html.slice(last));
  return parts.join('');
};

const stripNonContent = (html: string): string => {
  let text = removeElements(html, SCRIPT_OPEN, SCRIPT_CLOSE);
  text = removeElements(text, STYLE_OPEN, STYLE_CLOSE);
  text = removeElements(text, NOSCRIPT_OPEN, NOSCRIPT_CLOSE);
  const parts: string[] = [];
  let last = 0;
  for (let start = findFrom(text, '<!--', 0); start !== -1; start = findFrom(text, '<!--', last)) {
    const end = findFrom(text, '-->', start + 4);
    if (end === -1) break;
    parts.push(text.slice(last, start), ' ');
    last = end + 3;
  }
  if (last === 0) return text;
  parts.push(text.slice(last));
  return parts.join('');
};

const GENERATOR_PLATFORMS: readonly (readonly [string, string])[] = [
  ['wordpress', 'WordPress'],
  ['wix', 'Wix'],
  ['joomla', 'Joomla'],
  ['drupal', 'Drupal'],
  ['astro', 'Astro'],
  ['hugo', 'Hugo'],
  ['gatsby', 'Gatsby'],
];

const CONTENT_PLATFORMS: readonly (readonly [RegExp, string])[] = [
  [/\/wp-content\/|\/wp-includes\//i, 'WordPress'],
  [/static\.parastorage\.com|wix\.com/i, 'Wix'],
  [/cdn\.shopify\.com/i, 'Shopify'],
  [/squarespace\.com/i, 'Squarespace'],
  [/webflow\.com/i, 'Webflow'],
  [/_next\/static/i, 'Next.js'],
  [/\/_astro\//i, 'Astro'],
  [/lojaintegrada/i, 'Loja Integrada'],
  [/rdstation/i, 'RD Station'],
];

const platformFromGenerator = (generator: string | null): string | null => {
  if (!generator) return null;
  const lower = generator.toLowerCase();
  return GENERATOR_PLATFORMS.find(([needle]) => lower.includes(needle))?.[1] ?? null;
};

const platformFromContent = (html: string): string | null =>
  CONTENT_PLATFORMS.find(([pattern]) => pattern.test(html))?.[1] ?? null;

const detectPlatform = (html: string, generator: string | null): string | null =>
  platformFromGenerator(generator) ?? platformFromContent(html);

const CHARSET_AT_RE = /<meta\b[^>]*charset\s*=\s*["']?([^"'\s>]+)/iy;
const findCharset = (html: string): string | null => {
  let match = searchFrom(html, META_OPEN, 0);
  while (match) {
    CHARSET_AT_RE.lastIndex = match.index;
    const charset = CHARSET_AT_RE.exec(html);
    if (charset) return charset[1] ?? null;
    const gt = findFrom(html, '>', match.index);
    if (gt === -1) return null;
    match = searchFrom(html, META_OPEN, gt + 1);
  }
  return null;
};

const JSON_LD_TYPE_RE = /type\s*=\s*["']application\/ld\+json["']/i;

const MAX_JSON_LD_DEPTH = 32;

const MAX_JSON_NESTING = 256;

const OPEN_BRACKETS = new Set([0x5b, 0x7b]);
const CLOSE_BRACKETS = new Set([0x5d, 0x7d]);

const exceedsNesting = (text: string, max: number): boolean => {
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (inString) {
      if (code === 0x5c) i++;
      else if (code === 0x22) inString = false;
    } else if (code === 0x22) {
      inString = true;
    } else if (OPEN_BRACKETS.has(code)) {
      if (++depth > max) {
        recordWork(i + 1);
        return true;
      }
    } else if (CLOSE_BRACKETS.has(code)) {
      depth--;
    }
  }
  recordWork(text.length);
  return false;
};

const walkJsonLd = (root: unknown, types: Set<string>): void => {
  const stack: { node: unknown; depth: number }[] = [{ node: root, depth: 0 }];
  for (let item = stack.pop(); item; item = stack.pop()) {
    const { node, depth } = item;
    if (isRecord(node)) {
      for (const type of jsonLdTypesOf(node)) types.add(type);
    }
    if (depth >= MAX_JSON_LD_DEPTH) continue;
    const children = jsonLdChildren(node);
    for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], depth: depth + 1 });
  }
};

const FALLBACK_TYPE_RE = /"@type"\s*:\s*"([^"]+)"/g;

const collectJsonLdTypes = (html: string): string[] => {
  const types = new Set<string>();
  const isJsonLd = (openTag: string): boolean => JSON_LD_TYPE_RE.test(openTag);

  for (const { content: body } of rawElements(html, SCRIPT_OPEN, SCRIPT_CLOSE, isJsonLd)) {
    if (exceedsNesting(body, MAX_JSON_NESTING)) continue;
    try {
      walkJsonLd(JSON.parse(body), types);
    } catch {
      for (const [, type = ''] of body.matchAll(FALLBACK_TYPE_RE)) types.add(type);
    }
  }
  return [...types].map(detach);
};

const SRC_RE = /\bsrc\s*=/i;
const ASYNC_DEFER_RE = /\b(?:async|defer)\b/i;
const TYPE_MODULE_RE = /\btype\s*=\s*(?:"module"|'module'|module)(?!\w)/i;
const WORD_RE = /\S{2,}/g;

const ALT_RE = /\balt\s*=/i;
const WIDTH_RE = /\bwidth\s*=/i;
const HEIGHT_RE = /\bheight\s*=/i;
const LAZY_RE = /\bloading\s*=\s*(?:"lazy"|'lazy'|lazy)(?!\w)/i;

const countImages = (tags: string[]): ImageStats => ({
  total: tags.length,
  withoutAlt: tags.filter((tag) => !ALT_RE.test(tag)).length,
  withoutDimensions: tags.filter((tag) => !WIDTH_RE.test(tag) || !HEIGHT_RE.test(tag)).length,
  lazy: tags.filter((tag) => LAZY_RE.test(tag)).length,
});

const countScripts = (scriptTags: string[]): ScriptStats => {
  const scripts: ScriptStats = { total: scriptTags.length, external: 0, blocking: 0 };
  for (const tag of scriptTags) {
    if (!SRC_RE.test(tag)) continue;
    scripts.external++;
    if (!ASYNC_DEFER_RE.test(tag) && !TYPE_MODULE_RE.test(tag)) scripts.blocking++;
  }
  return scripts;
};

interface LinkInfo {
  canonical: string | null;
  favicon: boolean;
  stylesheets: number;
  hreflang: string[];
}

const applyLinkTag = (info: LinkInfo, tag: string): void => {
  const rel = (attr(tag, 'rel') ?? '').toLowerCase();
  if (rel === 'canonical' && info.canonical === null) info.canonical = clean(attr(tag, 'href'));
  if (rel.includes('icon')) info.favicon = true;
  if (rel.includes('stylesheet')) info.stylesheets++;
  if (rel === 'alternate') {
    const hlang = attr(tag, 'hreflang');
    if (hlang !== null) info.hreflang.push(detach(hlang));
  }
};

const readLinks = (linkTags: string[]): LinkInfo => {
  const info: LinkInfo = { canonical: null, favicon: false, stylesheets: 0, hreflang: [] };
  for (const tag of linkTags) applyLinkTag(info, tag);
  return info;
};

const readH1 = (markup: string): string[] =>
  [...rawElements(markup, H1_OPEN, H1_CLOSE)]
    .map((element) => clean(replaceTags(element.content)))
    .filter((value): value is string => value !== null);

const sumInlineStyleBytes = (markup: string): number => {
  let bytes = 0;
  for (const element of rawElements(markup, STYLE_OPEN, STYLE_CLOSE)) bytes += element.content.length;
  return bytes;
};

const countWords = (markup: string): number => {
  const text = decodeEntities(replaceTags(stripNonContent(markup)));
  let words = 0;
  while (WORD_RE.test(text)) words++;
  return words;
};

const CLEAR_REGEXP_INPUT = /^/;

const parseHtmlContent = (html: string, bytes: number): HtmlReport => {
  const markup = stripComments(html);
  const tags = groupTags(markup);

  const firstTitle = rawElements(markup, TITLE_OPEN, TITLE_CLOSE).next();
  const title = clean(firstTitle.done ? null : firstTitle.value.content);
  const metaDict = parseMetaTags(tags.meta);
  const getMeta = (keyAttr: 'name' | 'property', key: string) => metaDict.get(`${keyAttr}:${key.toLowerCase()}`) ?? null;
  const metaDescription = getMeta('name', 'description');
  const generator = getMeta('name', 'generator');
  const { canonical, favicon, stylesheets, hreflang } = readLinks(tags.link);

  return {
    bytes,
    lang: clean(attr(tags.html[0] ?? '', 'lang')),
    charset: clean(findCharset(markup)),
    title,
    titleLength: title?.length ?? 0,
    metaDescription,
    metaDescriptionLength: metaDescription?.length ?? 0,
    canonical,
    robotsMeta: getMeta('name', 'robots'),
    viewport: getMeta('name', 'viewport'),
    h1: readH1(markup),
    h2Count: (markup.match(/<h2\b/gi) ?? []).length,
    images: countImages(tags.img),
    openGraph: {
      title: getMeta('property', 'og:title'),
      description: getMeta('property', 'og:description'),
      image: getMeta('property', 'og:image'),
    },
    twitterCard: getMeta('name', 'twitter:card'),
    jsonLdTypes: collectJsonLdTypes(markup),
    favicon,
    scripts: countScripts(tags.script),
    stylesheets,
    inlineStyleBytes: sumInlineStyleBytes(markup),
    generator,
    hreflang,
    wordCount: countWords(markup),
    platform: detectPlatform(html, generator),
  };
};

export const parseHtml = (html: string, bytes: number): HtmlReport => {
  try {
    return parseHtmlContent(html, bytes);
  } finally {
    CLEAR_REGEXP_INPUT.test('');
  }
};

export const parseRobots = (body: string): RobotsReport => {
  let inWildcardBlock = false;
  let blocksAll = false;
  const sitemaps: string[] = [];

  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    const value = line.slice(line.indexOf(':') + 1).trim();
    if (/^sitemap\s*:/i.test(line)) {
      if (value) sitemaps.push(value);
    } else if (/^user-agent\s*:/i.test(line)) {
      inWildcardBlock = value === '*';
    } else if (inWildcardBlock && /^disallow\s*:\s*\/$/i.test(line)) {
      blocksAll = true;
    }
  }

  return { found: true, blocksAll, sitemaps };
};

export const countSitemapUrls = (xml: string): number => (xml.match(/<loc>/gi) ?? []).length;

export const isSitemapIndex = (xml: string): boolean => /<sitemapindex/i.test(xml);
