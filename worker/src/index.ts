import { countSitemapUrls, isSitemapIndex, parseHtml, parseRobots } from './parse.ts';
import type { AuditReport, AuditResponse, RedirectHop, RobotsReport, SitemapReport } from '../../shared/report-types.ts';

interface Env {
  ALLOWED_HOSTS?: string;
  ALLOWED_ORIGINS?: string;
  PSI_KEY?: string;
  ANALYTICS?: AnalyticsEngineDataset;
}

type NonEmpty = [string, ...string[]];

const isNonEmpty = (list: string[]): list is NonEmpty => list.length > 0;

const DEFAULT_ORIGINS: NonEmpty = [
  'https://servicos.pedrosatin.com',
  'https://pedrosatin.com',
];

const DEFAULT_HOSTS = ['servicos-api.pedrosatin.com'];

const USER_AGENT =
  'Mozilla/5.0 (compatible; PedroSatinAudit/1.0; +https://servicos.pedrosatin.com)';

const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 3_000_000;

const MAX_SUBREQUESTS_PER_AUDIT = 40;

type AuditErrorKind = 'blocked' | 'out-of-scope' | 'limit' | 'failed';

class AuditError extends Error {
  readonly kind: AuditErrorKind;

  constructor(kind: AuditErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

export const allowedOrigins = (env: Env): NonEmpty => {
  const origins = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  return isNonEmpty(origins) && !origins.includes('*') ? origins : DEFAULT_ORIGINS;
};

export const allowedHosts = (env: Env): string[] => {
  const hosts = (env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (hosts.length === 0 || hosts.some((h) => h.includes('*'))) return DEFAULT_HOSTS;
  return hosts;
};

const corsHeaders = (origin: string | null, env: Env): Record<string, string> => {
  const allowed = allowedOrigins(env);
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
};

const json = (data: unknown, status: number, headers: Record<string, string>): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(status >= 400 ? { 'cache-control': 'no-store' } : {}),
      ...headers,
    },
  });

export const isInternalName = (host: string): boolean =>
  host === 'localhost' ||
  host.endsWith('.localhost') ||
  host.endsWith('.local') ||
  host.endsWith('.internal') ||
  host.endsWith('.home.arpa');

export const canonicalHost = (hostname: string): string => {
  let host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  try {
    const url = new URL(host.includes(':') ? `http://[${host}]` : `http://${host}`);
    host = url.hostname.replace(/^\[|\]$/g, '');
  } catch {
  }
  return host.replace(/\.$/, '');
};

type Ipv4 = [number, number, number, number];
type Ipv6 = [number, number, number, number, number, number, number, number];

const isIpv4 = (octets: number[]): octets is Ipv4 => octets.length === 4 && octets.every((octet) => octet <= 255);
const isIpv6 = (groups: number[]): groups is Ipv6 => groups.length === 8 && !groups.some(Number.isNaN);

const parseIpv4 = (host: string): Ipv4 | null => {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const octets = host.split('.').map(Number);
  return isIpv4(octets) ? octets : null;
};

const hexGroups = (part: string): number[] =>
  part === '' ? [] : part.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));

const parseIpv6 = (host: string): Ipv6 | null => {
  if (!host.includes(':')) return null;
  let text = host;
  const tail: number[] = [];
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (dotted) {
    const v4 = parseIpv4(dotted[0]);
    if (!v4) return null;
    const [a, b, c, d] = v4;
    tail.push((a << 8) | b, (c << 8) | d);
    text = text.slice(0, dotted.index);
    if (!text.endsWith('::')) text = text.slice(0, -1);
  }
  const [before = '', after, extra] = text.split('::');
  if (extra !== undefined) return null;
  const head = hexGroups(before);
  let all = [...head, ...tail];
  if (after !== undefined) {
    const rest = hexGroups(after);
    const missing = 8 - head.length - rest.length - tail.length;
    if (missing < 1) return null;
    all = [...head, ...new Array<number>(missing).fill(0), ...rest, ...tail];
  }
  return isIpv6(all) ? all : null;
};

const INTERNAL_IPV4_RANGES: [Ipv4, number][] = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 3],
];

const toUint32 = ([a, b, c, d]: Ipv4): number => ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

const isInternalIpv4 = (ip: Ipv4): boolean =>
  INTERNAL_IPV4_RANGES.some(([base, bits]) => toUint32(ip) >>> (32 - bits) === toUint32(base) >>> (32 - bits));

const embeddedIpv4 = (hi: number, lo: number): Ipv4 => [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];

const isIpv4Mapped = (g: Ipv6): boolean => g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff;

const isInternalIpv6 = (g: Ipv6): boolean => {
  const zeros = (from: number, to: number): boolean => g.slice(from, to).every((x) => x === 0);
  const [g0, g1, g2, , g4, g5, g6, g7] = g;
  const translated = zeros(0, 4) && g4 === 0xffff && g5 === 0;
  const nat64 = g0 === 0x64 && g1 === 0xff9b && zeros(2, 6);
  if (isIpv4Mapped(g) || translated || nat64) return isInternalIpv4(embeddedIpv4(g6, g7));
  if (g0 === 0x2002) return isInternalIpv4(embeddedIpv4(g1, g2));
  if (g0 === 0x2001 && (g1 === 0 || g1 === 0xdb8)) return true;
  return (g0 & 0xe000) !== 0x2000;
};

export const ipVerdict = (host: string): boolean | null => {
  const v4 = parseIpv4(host);
  if (v4) return isInternalIpv4(v4);
  const v6 = parseIpv6(host);
  return v6 ? isInternalIpv6(v6) : null;
};

interface DohResponse {
  Status?: number;
  Answer?: { type: number; data: string }[];
}

export const resolveDoh = async (name: string, type: 'A' | 'AAAA'): Promise<string[]> => {
  const url = new URL('https://cloudflare-dns.com/dns-query');
  url.searchParams.set('name', name);
  url.searchParams.set('type', type);
  const res = await fetch(url, {
    headers: { accept: 'application/dns-json' },
    signal: AbortSignal.timeout(3_000),
    redirect: 'manual',
  });
  if (!res.ok) throw new Error('Falha ao verificar o DNS do destino.');
  const data = JSON.parse((await readBodyLimited(res, 64_000)).text) as DohResponse;
  if (data.Status === 3) return [];
  if (data.Status !== 0) throw new Error('DNS do destino não foi confirmado.');
  return (data.Answer ?? []).filter((a) => a.type === (type === 'A' ? 1 : 28)).map((a) => a.data);
};

type HostStatus = 'public' | 'blocked' | 'unresolved';

type DnsCache = Map<string, Promise<HostStatus>>;

const classifyHost = async (host: string): Promise<HostStatus> => {
  if (isInternalName(host)) return 'blocked';
  const literal = ipVerdict(host);
  if (literal !== null) return literal ? 'blocked' : 'public';

  const results = await Promise.allSettled([resolveDoh(host, 'A'), resolveDoh(host, 'AAAA')]);
  const answers = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (answers.some((ip) => ipVerdict(canonicalHost(ip)) !== false)) return 'blocked';
  if (answers.length > 0) return 'public';
  return results.some((r) => r.status === 'rejected') ? 'unresolved' : 'blocked';
};

const subrequestBudgets = new WeakMap<DnsCache, { used: number; max: number }>();

export const createAuditDns = (max = MAX_SUBREQUESTS_PER_AUDIT): DnsCache => {
  const dns: DnsCache = new Map();
  subrequestBudgets.set(dns, { used: 0, max });
  return dns;
};

const spendSubrequests = (dns: DnsCache, count: number): void => {
  const budget = subrequestBudgets.get(dns);
  if (!budget) return;
  if (budget.used + count > budget.max) {
    throw new AuditError(
      'limit',
      `A auditoria passou do limite de ${budget.max} requisições. O site tem redirecionamentos ou sitemaps demais para analisar.`,
    );
  }
  budget.used += count;
};

const lookupHost = (hostname: string, dns: DnsCache): Promise<HostStatus> => {
  const host = canonicalHost(hostname);
  let pending = dns.get(host);
  if (!pending) {
    if (!isInternalName(host) && ipVerdict(host) === null) spendSubrequests(dns, 2);
    pending = classifyHost(host);
    dns.set(host, pending);
  }
  return pending;
};

export const isInternalHost = async (hostname: string, dns: DnsCache = new Map()): Promise<boolean> =>
  (await lookupHost(hostname, dns)) !== 'public';

const validateTarget = async (url: URL, dns: DnsCache): Promise<void> => {
  const shapeOk = ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
    !url.port && url.hostname.includes('.');
  const status = shapeOk ? await lookupHost(url.hostname, dns) : 'blocked';
  if (status === 'blocked') throw new AuditError('blocked', 'Destino público HTTP inválido.');
  if (status === 'unresolved') throw new AuditError('failed', 'Não foi possível confirmar o DNS do destino.');
};

const parseTarget = (raw: string): URL | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme);
  } catch {
    return null;
  }
};

export const normalizeTarget = async (raw: string, dns: DnsCache = new Map()): Promise<URL | null> => {
  const url = parseTarget(raw);
  if (!url) return null;
  try {
    await validateTarget(url, dns);
    return url;
  } catch {
    return null;
  }
};

export const fetchWithTimeout = async (
  url: string,
  { signal, dns = new Map() }: { signal?: AbortSignal; dns?: DnsCache } = {},
): Promise<Response> => {
  await validateTarget(new URL(url), dns);
  spendSubrequests(dns, 1);
  return fetch(url, {
    method: 'GET',
    redirect: 'manual',
    signal: signal ?? AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'pt-BR,pt;q=0.9',
    },
  });
};

interface RedirectPolicy {
  maxHops?: number;
  allowUrl?: (url: URL) => boolean;
}

const followRedirects = async (
  start: URL,
  dns: DnsCache,
  { maxHops = 6, allowUrl }: RedirectPolicy = {},
): Promise<{ response: Response; hops: RedirectHop[]; finalUrl: string; elapsedMs: number }> => {
  const hops: RedirectHop[] = [];
  let current = start.toString();
  const began = Date.now();
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const checkScope = (url: URL) => {
    if (allowUrl && !allowUrl(url)) throw new AuditError('out-of-scope', 'Destino fora do host do site auditado.');
  };
  checkScope(start);

  for (let i = 0; i < maxHops; i += 1) {
    const response = await fetchWithTimeout(current, { signal, dns });
    const location = response.headers.get('location');

    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      const next = new URL(location, current);
      checkScope(next);
      await validateTarget(next, dns);
      hops.push({ url: current, status: response.status, location });
      current = next.toString();
      continue;
    }

    return { response, hops, finalUrl: current, elapsedMs: Date.now() - began };
  }

  throw new AuditError('failed', 'Cadeia de redirecionamentos longa demais (possível laço).');
};

export const checkHttpsUpgrade = async (
  hostname: string,
  dns: DnsCache = new Map(),
): Promise<boolean | null> => {
  try {
    const response = await fetchWithTimeout(`http://${hostname}/`, { dns });
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (response.status >= 300 && response.status < 400 && location) {
      return new URL(location, `http://${hostname}/`).protocol === 'https:';
    }
    return false;
  } catch {
    return null;
  }
};

export const readBodyLimited = async (
  response: Response, limit = MAX_HTML_BYTES, timeoutMs = FETCH_TIMEOUT_MS,
): Promise<{ text: string; bytes: number }> => {
  if (!response.body) return { text: '', bytes: 0 };
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const deadline = AbortSignal.timeout(timeoutMs);
  const aborted = () => { void reader.cancel().catch(() => {}); };
  deadline.addEventListener('abort', aborted, { once: true });
  let text = '';
  let bytes = 0;
  try {
    while (bytes < limit) {
      const { done, value } = await reader.read();
      deadline.throwIfAborted();
      if (done) break;
      const chunk = value.subarray(0, limit - bytes);
      text += decoder.decode(chunk, { stream: true });
      bytes += chunk.length;
    }
    text += decoder.decode();
    return { text, bytes };
  } finally {
    deadline.removeEventListener('abort', aborted);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
};

const SITEMAP_NOT_FOUND: SitemapReport = { found: false, url: null, urlCount: null, isIndex: false };

export const isSitemapHostAllowed = (hostname: string, siteHostname: string): boolean => {
  const host = canonicalHost(hostname);
  const site = canonicalHost(siteHostname);
  if (host === site) return true;
  if (ipVerdict(site) !== null) return false;
  return host === `www.${site}` || `www.${host}` === site;
};

const AUX_MAX_HOPS = 3;

type SitemapAttempt =
  | { kind: 'found'; sitemap: SitemapReport }
  | { kind: 'absent' }
  | { kind: 'unverified'; reason: AuditErrorKind };

const UNVERIFIED_SITEMAP: [AuditErrorKind, string][] = [
  ['limit', `O limite de ${MAX_SUBREQUESTS_PER_AUDIT} requisições por auditoria acabou durante a verificação de robots.txt e sitemap. A ausência do sitemap não foi confirmada.`],
  ['out-of-scope', 'O robots.txt cita sitemap em outro domínio, que a auditoria não consulta. A ausência não foi confirmada.'],
  ['failed', 'Não foi possível consultar o sitemap. A ausência não foi confirmada.'],
];

const errorKind = (error: unknown): AuditErrorKind => (error instanceof AuditError ? error.kind : 'failed');

const fetchRobots = async (
  origin: string,
  dns: DnsCache,
): Promise<{ robots: RobotsReport | null; limitReached: boolean }> => {
  try {
    const { response } = await followRedirects(new URL(`${origin}/robots.txt`), dns, { maxHops: AUX_MAX_HOPS });
    const body = (await readBodyLimited(response, 128_000)).text;
    const looksLikeRobots = response.ok && !/<html/i.test(body.slice(0, 200));
    const robots = looksLikeRobots ? parseRobots(body) : { found: false, blocksAll: false, sitemaps: [] };
    return { robots, limitReached: false };
  } catch (error) {
    return { robots: null, limitReached: errorKind(error) === 'limit' };
  }
};

const trySitemap = async (candidate: string, dns: DnsCache, policy: RedirectPolicy): Promise<SitemapAttempt> => {
  try {
    const { response } = await followRedirects(new URL(candidate), dns, policy);
    if (!response.ok) {
      await response.body?.cancel();
      return { kind: 'absent' };
    }
    const xml = (await readBodyLimited(response, 1_000_000)).text;
    if (!/<(urlset|sitemapindex)/i.test(xml)) return { kind: 'absent' };
    return {
      kind: 'found',
      sitemap: { found: true, url: candidate, urlCount: countSitemapUrls(xml), isIndex: isSitemapIndex(xml) },
    };
  } catch (error) {
    const reason = errorKind(error);
    return reason === 'blocked' ? { kind: 'absent' } : { kind: 'unverified', reason };
  }
};

export const auditRobotsAndSitemap = async (
  origin: string,
  dns: DnsCache = new Map(),
): Promise<{ robots: RobotsReport | null; sitemap: SitemapReport }> => {
  const { robots, limitReached } = await fetchRobots(origin, dns);
  const siteHost = new URL(origin).hostname;
  const policy: RedirectPolicy = {
    maxHops: AUX_MAX_HOPS,
    allowUrl: (url) => isSitemapHostAllowed(url.hostname, siteHost),
  };
  const candidates = [...(robots?.sitemaps ?? []), `${origin}/sitemap.xml`].slice(0, 3);
  const attempts = candidates.map((candidate) => trySitemap(candidate, dns, policy));

  const reasons = new Set<AuditErrorKind>(limitReached ? ['limit'] : []);
  for (const pending of attempts) {
    const attempt = await pending;
    if (attempt.kind === 'found') return { robots, sitemap: attempt.sitemap };
    if (attempt.kind === 'unverified') reasons.add(attempt.reason);
  }

  const error = UNVERIFIED_SITEMAP.find(([reason]) => reasons.has(reason))?.[1];
  return { robots, sitemap: error ? { ...SITEMAP_NOT_FOUND, error } : SITEMAP_NOT_FOUND };
};

const buildReport = async (input: string, target: URL, dns: DnsCache): Promise<AuditReport> => {
  const checkedAt = new Date().toISOString();
  const { response, hops, finalUrl, elapsedMs } = await followRedirects(target, dns);
  const [{ text, bytes }, httpRedirectsToHttps, { robots, sitemap }] = await Promise.all([
    readBodyLimited(response),
    checkHttpsUpgrade(target.hostname, dns),
    auditRobotsAndSitemap(new URL(finalUrl).origin, dns),
  ]);

  const header = (name: string): string | null => response.headers.get(name);
  const isHtml = (header('content-type') ?? '').includes('html') || /<html/i.test(text.slice(0, 500));
  const contentEncoding = header('content-encoding');
  const server = header('server');

  return {
    ok: response.ok,
    input,
    requestedUrl: target.toString(),
    finalUrl,
    status: response.status,
    redirects: hops,
    servedOverHttps: finalUrl.startsWith('https://'),
    httpRedirectsToHttps,
    edgeResponseMs: elapsedMs,
    server,
    poweredBy: header('x-powered-by'),
    cacheControl: header('cache-control'),
    contentEncoding,
    compressed: contentEncoding !== null || /cloudflare|vercel|netlify|cloudfront|fastly|akamai/i.test(server ?? ''),
    securityHeaders: {
      hsts: header('strict-transport-security'),
      contentTypeOptions: header('x-content-type-options'),
      frameOptions: header('x-frame-options'),
      csp: header('content-security-policy'),
      referrerPolicy: header('referrer-policy'),
      permissionsPolicy: header('permissions-policy'),
    },
    html: isHtml ? parseHtml(text, bytes) : null,
    robots,
    sitemap,
    checkedAt,
  };
};

const runAudit = async (input: string): Promise<AuditResponse> => {
  const dns = createAuditDns();
  const target = await normalizeTarget(input, dns);
  if (!target) return { ok: false, error: 'Domínio inválido. Use o formato exemplo.com.br', input };
  return buildReport(input, target, dns);
};

const isTimeout = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'name' in error &&
  (error.name === 'AbortError' || error.name === 'TimeoutError');

const PAGESPEED_TIMEOUT_MS = 45_000;
const MAX_PAGESPEED_BYTES = 12_000_000;

const PAGESPEED_CACHE_TTL_MS = 10 * 60 * 1000;
const PAGESPEED_CACHE_MAX_CHARS = 8_000_000;

class IsolateCache {
  private entries = new Map<string, { body: string; expiresAt: number }>();
  private chars = 0;
  private readonly ttlMs: number;
  private readonly maxChars: number;

  constructor(ttlMs: number, maxChars: number) {
    this.ttlMs = ttlMs;
    this.maxChars = maxChars;
  }

  get(key: string, now: number): string | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt > now) return entry.body;
    this.delete(key);
    return null;
  }

  set(key: string, body: string, now: number): void {
    if (body.length > this.maxChars) return;
    this.delete(key);
    for (const [oldKey, entry] of this.entries) {
      if (entry.expiresAt > now && this.chars + body.length <= this.maxChars) break;
      this.delete(oldKey);
    }
    this.entries.set(key, { body, expiresAt: now + this.ttlMs });
    this.chars += body.length;
  }

  clear(): void {
    this.entries.clear();
    this.chars = 0;
  }

  private delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.chars -= entry.body.length;
    this.entries.delete(key);
  }
}

export const pageSpeedCache = new IsolateCache(PAGESPEED_CACHE_TTL_MS, PAGESPEED_CACHE_MAX_CHARS);

const AUDIT_MAX_AGE_S = 120;
export const AUDIT_CACHE_TTL_MS = AUDIT_MAX_AGE_S * 1000;
const AUDIT_CACHE_MAX_CHARS = 2_000_000;

export const auditCache = new IsolateCache(AUDIT_CACHE_TTL_MS, AUDIT_CACHE_MAX_CHARS);

const isCacheableAudit = (report: AuditResponse): boolean =>
  report.error === undefined && report.ok && report.robots !== null && !report.sitemap.error;

export const PAGESPEED_UPSTREAM_LIMITS = {
  perBlockPerMinute: 4,
  perIsolatePerMinute: 6,
  perIsolatePerHour: 250,
} as const;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

class FixedWindow {
  private count = 0;
  private resetAt = 0;
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  hasRoom(now: number): boolean {
    if (now >= this.resetAt) {
      this.count = 0;
      this.resetAt = now + this.windowMs;
    }
    return this.count < this.limit;
  }

  spend(): void {
    this.count += 1;
  }

  clear(): void {
    this.count = 0;
    this.resetAt = 0;
  }
}

class PageSpeedUpstreamBudget {
  private readonly blocks = new Map<string, { count: number; expiresAt: number }>();
  private readonly minute = new FixedWindow(PAGESPEED_UPSTREAM_LIMITS.perIsolatePerMinute, MINUTE_MS);
  private readonly hour = new FixedWindow(PAGESPEED_UPSTREAM_LIMITS.perIsolatePerHour, HOUR_MS);

  reserve(block: string, now: number): 'bloco' | 'minuto' | 'hora' | null {
    this.dropExpired(now);
    const record = this.blocks.get(block);
    if ((record?.count ?? 0) >= PAGESPEED_UPSTREAM_LIMITS.perBlockPerMinute) return 'bloco';
    if (!this.minute.hasRoom(now)) return 'minuto';
    if (!this.hour.hasRoom(now)) return 'hora';
    this.minute.spend();
    this.hour.spend();
    if (record) record.count += 1;
    else this.blocks.set(block, { count: 1, expiresAt: now + MINUTE_MS });
    return null;
  }

  clear(): void {
    this.blocks.clear();
    this.minute.clear();
    this.hour.clear();
  }

  private dropExpired(now: number): void {
    for (const [block, record] of this.blocks) {
      if (record.expiresAt > now) break;
      this.blocks.delete(block);
    }
  }
}

export const pageSpeedUpstream = new PageSpeedUpstreamBudget();

const pageSpeedUnavailable = (status: number, headers: Record<string, string>): Response =>
  json({ error: 'PageSpeed indisponível.' }, status, headers);

const pageSpeedResponse = (body: string, headers: Record<string, string>): Response => new Response(body, {
  status: 200,
  headers: { 'content-type': 'application/json; charset=utf-8', ...headers, 'cache-control': 'no-store' },
});

const fetchPageSpeed = (target: URL, strategy: string, env: Env): Promise<Response> => {
  const params = new URLSearchParams({ url: target.toString(), strategy });
  for (const category of ['performance', 'seo', 'accessibility', 'best-practices']) params.append('category', category);
  const googleHeaders: Record<string, string> = { referer: `${allowedOrigins(env)[0]}/` };
  if (env.PSI_KEY) googleHeaders['x-goog-api-key'] = env.PSI_KEY;
  return fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params}`, {
    headers: googleHeaders,
    redirect: 'manual',
    signal: AbortSignal.timeout(PAGESPEED_TIMEOUT_MS),
  });
};

const upstreamCode = (value: unknown): string | undefined =>
  typeof value === 'string' && /^[A-Za-z_]{1,64}$/.test(value) ? value : undefined;

const pageSpeedUpstreamError = async (response: Response, headers: Record<string, string>): Promise<Response> => {
  const reason = await readBodyLimited(response, 4_000)
    .then(({ text }) => (JSON.parse(text) as { error?: { status?: unknown; errors?: { reason?: unknown }[] } }).error)
    .catch(() => undefined);
  console.warn(
    'pagespeed upstream error', response.status, upstreamCode(reason?.status), upstreamCode(reason?.errors?.[0]?.reason),
  );
  return pageSpeedUnavailable(response.status >= 400 && response.status < 600 ? response.status : 502, headers);
};

const proxyPageSpeed = async (
  url: URL, env: Env, headers: Record<string, string>, block: string,
): Promise<Response> => {
  const target = await normalizeTarget(url.searchParams.get('domain') ?? '');
  const strategy = url.searchParams.get('strategy') ?? 'mobile';
  if (!target || !['mobile', 'desktop'].includes(strategy)) return json({ error: 'Destino inválido.' }, 400, headers);
  const cacheKey = `${strategy}:${target.href}`;
  const cached = pageSpeedCache.get(cacheKey, Date.now());
  if (cached !== null) return pageSpeedResponse(cached, headers);
  const exhausted = pageSpeedUpstream.reserve(block, Date.now());
  if (exhausted) {
    console.warn('pagespeed upstream cap reached', exhausted);
    return pageSpeedUnavailable(429, headers);
  }
  try {
    const response = await fetchPageSpeed(target, strategy, env);
    if (!response.ok) return await pageSpeedUpstreamError(response, headers);
    const { text, bytes } = await readBodyLimited(response, MAX_PAGESPEED_BYTES, PAGESPEED_TIMEOUT_MS);
    if (bytes >= MAX_PAGESPEED_BYTES) return json({ error: 'Resposta do PageSpeed grande demais.' }, 502, headers);
    pageSpeedCache.set(cacheKey, text, Date.now());
    return pageSpeedResponse(text, headers);
  } catch (error) {
    return isTimeout(error)
      ? json({ error: 'O PageSpeed demorou demais para responder.' }, 504, headers)
      : pageSpeedUnavailable(502, headers);
  }
};

type RateLimitRecord = {
  count: number;
  expiresAt: number;
  prefixKey?: string;
};

class RateLimitTable extends Map<string, RateLimitRecord> {
  readonly prefixSlots = new Map<string, number>();

  override set(key: string, value: RateLimitRecord): this {
    this.release(super.get(key));
    if (value.prefixKey) this.prefixSlots.set(value.prefixKey, (this.prefixSlots.get(value.prefixKey) ?? 0) + 1);
    return super.set(key, value);
  }

  override delete(key: string): boolean {
    this.release(super.get(key));
    return super.delete(key);
  }

  override clear(): void {
    this.prefixSlots.clear();
    super.clear();
  }

  private release(record: RateLimitRecord | undefined): void {
    if (!record?.prefixKey) return;
    const slots = (this.prefixSlots.get(record.prefixKey) ?? 0) - 1;
    if (slots > 0) this.prefixSlots.set(record.prefixKey, slots);
    else this.prefixSlots.delete(record.prefixKey);
  }
}

export const rateLimitCache = new RateLimitTable();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMITS = { audit: 10, pagespeed: 30, events: 30 } as const;
export const RATE_LIMIT_MAX_ENTRIES = 5000;
export const RATE_LIMIT_PREFIX_SLOTS = 32;
type RateLimitBucket = keyof typeof RATE_LIMITS;

export const rateLimitClient = (ip: string): string => {
  const groups = parseIpv6(canonicalHost(ip));
  if (!groups) return ip;
  if (isIpv4Mapped(groups)) return embeddedIpv4(groups[6], groups[7]).join('.');
  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`;
};

export const rateLimitPrefix = (client: string): string => {
  if (client.endsWith('::/64')) return `${client.split(':').slice(0, 3).join(':')}::/48`;
  const octets = parseIpv4(client);
  return octets ? `${octets.slice(0, 3).join('.')}.0/24` : client;
};

const liveRecord = (key: string, now: number): RateLimitRecord | undefined => {
  const record = rateLimitCache.get(key);
  if (!record || record.expiresAt > now) return record;
  rateLimitCache.delete(key);
  return undefined;
};

const dropExpiredRecords = (now: number): void => {
  for (const [entry, value] of rateLimitCache) {
    if (value.expiresAt > now) break;
    rateLimitCache.delete(entry);
  }
};

const evictOldestIfFull = (): void => {
  if (rateLimitCache.size < RATE_LIMIT_MAX_ENTRIES) return;
  const oldest = rateLimitCache.keys().next().value;
  if (oldest !== undefined) rateLimitCache.delete(oldest);
};

const consumeRateLimit = (bucket: RateLimitBucket, client: string, prefix: string, now: number): number | null => {
  const prefixKey = `${bucket}:${prefix}`;
  let key = `${bucket}:${client}`;
  let record = liveRecord(key, now);

  if (!record) {
    dropExpiredRecords(now);
    const full = rateLimitCache.size >= RATE_LIMIT_MAX_ENTRIES;
    if (full || (rateLimitCache.prefixSlots.get(prefixKey) ?? 0) >= RATE_LIMIT_PREFIX_SLOTS) {
      key = prefixKey;
      record = liveRecord(key, now);
      if (!record) evictOldestIfFull();
    }
  }

  if (record) {
    if (record.count >= RATE_LIMITS[bucket]) return Math.ceil((record.expiresAt - now) / 1000);
    record.count += 1;
    return null;
  }
  const expiresAt = now + RATE_LIMIT_WINDOW_MS;
  rateLimitCache.set(key, key === prefixKey ? { count: 1, expiresAt } : { count: 1, expiresAt, prefixKey });
  return null;
};

const auditErrorMessage = (error: unknown): string => {
  if (isTimeout(error)) return 'O site não respondeu dentro de 12 segundos.';
  if (error instanceof AuditError) return error.message;
  console.error('audit failed', error);
  return error instanceof Error
    ? 'Não foi possível acessar o site. Confira o endereço e tente novamente.'
    : 'Falha desconhecida ao auditar o site.';
};

const HSTS = 'max-age=31536000; includeSubDomains';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const requireHttps = (request: Request, url: URL): Response => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'A API só aceita HTTPS.' }, 403, {});
  }
  const target = new URL(url);
  target.protocol = 'https:';
  return new Response(null, { status: 308, headers: { location: target.href } });
};

type AggregateEvent = 'audit_started' | 'audit_completed' | 'whatsapp_result_click' | 'whatsapp_form_click';

const countEvent = (env: Env, event: AggregateEvent, status: '' | 'ok' | 'error' = ''): void => {
  try {
    env.ANALYTICS?.writeDataPoint({ blobs: [event, status], doubles: [1] });
  } catch {
  }
};

const admit = (
  request: Request,
  bucket: RateLimitBucket,
  headers: Record<string, string>,
): { admitted: true; prefix: string } | { admitted: false; response: Response } => {
  const clientIp = request.headers.get('cf-connecting-ip');
  if (!clientIp) {
    return { admitted: false, response: json({ error: 'Endereço do cliente não confirmado.' }, 403, headers) };
  }
  const client = rateLimitClient(clientIp);
  const prefix = rateLimitPrefix(client);
  const retryAfter = consumeRateLimit(bucket, client, prefix, Date.now());
  if (retryAfter === null) return { admitted: true, prefix };
  return {
    admitted: false,
    response: json({ error: 'Muitas requisições. Tente novamente mais tarde.', code: 'rate_limited' }, 429, {
      ...headers,
      'retry-after': retryAfter.toString(),
    }),
  };
};

const readClickEvent = async (request: Request): Promise<'whatsapp_result_click' | 'whatsapp_form_click' | null> => {
  try {
    const { text, bytes } = await readBodyLimited(new Response(request.body), 64, 2000);
    if (bytes >= 64) return null;
    return text === 'whatsapp_result_click' || text === 'whatsapp_form_click' ? text : null;
  } catch {
    return null;
  }
};

const recordClick = async (request: Request, env: Env, headers: Record<string, string>): Promise<Response> => {
  const replyHeaders = { ...headers, 'cache-control': 'no-store' };
  if (request.method !== 'POST') return json({ error: 'Método não permitido' }, 405, replyHeaders);
  const gate = admit(request, 'events', replyHeaders);
  if (!gate.admitted) return gate.response;
  const event = await readClickEvent(request);
  if (!event) return json({ error: 'Evento inválido.' }, 400, replyHeaders);
  countEvent(env, event);
  return new Response(null, { status: 204, headers: replyHeaders });
};

const audit = async (url: URL, env: Env, headers: Record<string, string>): Promise<Response> => {
  const input = url.searchParams.get('url');
  if (!input) return json({ error: 'Parâmetro "url" é obrigatório.' }, 400, headers);

  countEvent(env, 'audit_started');
  const reply = (report: AuditResponse): Response => {
    countEvent(env, 'audit_completed', report.ok ? 'ok' : 'error');
    const cacheControl = report.error === undefined ? `public, max-age=${AUDIT_MAX_AGE_S}` : 'no-store';
    return json(report, 200, { ...headers, 'cache-control': cacheControl });
  };
  const cacheKey = parseTarget(input)?.href;
  const cached = cacheKey ? auditCache.get(cacheKey, Date.now()) : null;
  if (cached !== null) return reply({ ...(JSON.parse(cached) as AuditReport), input });

  try {
    const report = await runAudit(input);
    if (cacheKey && isCacheableAudit(report)) auditCache.set(cacheKey, JSON.stringify(report), Date.now());
    return reply(report);
  } catch (error) {
    return reply({ ok: false, error: auditErrorMessage(error), input });
  }
};

const handle = async (request: Request, url: URL, env: Env): Promise<Response> => {
  if (!allowedHosts(env).includes(url.hostname)) {
    return new Response('Not Found', { status: 404, headers: { 'cache-control': 'no-store' } });
  }
  if (url.protocol === 'http:' && !LOOPBACK_HOSTS.has(url.hostname)) return requireHttps(request, url);

  const origin = request.headers.get('origin');
  const headers = corsHeaders(origin, env);
  const trustedOrigin = origin !== null && allowedOrigins(env).includes(origin);
  const forbidden = () => json({ error: 'Origem não autorizada.' }, 403, headers);
  const preflight = () => new Response(null, { status: 204, headers });

  if (url.pathname === '/events') {
    if (!trustedOrigin) return forbidden();
    return request.method === 'OPTIONS' ? preflight() : recordClick(request, env, headers);
  }

  if (request.method === 'OPTIONS') return preflight();
  if (request.method !== 'GET') return json({ error: 'Método não permitido' }, 405, headers);

  const gate = admit(request, url.pathname === '/pagespeed' ? 'pagespeed' : 'audit', headers);
  if (!gate.admitted) return gate.response;
  if (!trustedOrigin) return forbidden();

  switch (url.pathname) {
    case '/pagespeed':
      return proxyPageSpeed(url, env, headers, gate.prefix);
    case '/audit':
      return audit(url, env, headers);
    default:
      return json({ error: 'Rota não encontrada. Use /audit?url=exemplo.com.br' }, 404, headers);
  }
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const response = await handle(request, url, env);
    if (url.protocol === 'https:') response.headers.set('strict-transport-security', HSTS);
    return response;
  },
};
