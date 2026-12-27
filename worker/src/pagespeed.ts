import { parseUpstreamError } from './guards.ts';

const PAGESPEED_TIMEOUT_MS = 45_000;
const MAX_PAGESPEED_BYTES = 12_000_000;

type PageSpeedOutcome =
  | { kind: 'ok'; body: string }
  | { kind: 'error'; status: number; error: string };

interface PageSpeedQuery {
  target: URL;
  strategy: string;
  cacheKey: string;
}

type InFlightEntry = {
  promise: Promise<PageSpeedOutcome>;
  deadline: number;
};

export type PageSpeedEnv = {
  PSI_KEY?: string;
  ALLOWED_ORIGINS?: string;
};

export type PageSpeedProxyDeps = {
  json: (data: unknown, status: number, headers: Record<string, string>) => Response;
  readBodyLimited: (
    response: Response,
    limit?: number,
    timeoutMs?: number,
  ) => Promise<{ text: string; bytes: number }>;
  normalizeTarget: (raw: string) => Promise<URL | null>;
  allowedOrigins: (env: PageSpeedEnv) => readonly [string, ...string[]];
  isTimeout: (error: unknown) => boolean;
  pageSpeedCache: {
    get: (key: string, now: number) => string | null;
    set: (key: string, value: string, now: number) => void;
  };
  pageSpeedUpstream: {
    reserve: (block: string, now: number) => 'bloco' | 'minuto' | 'hora' | null;
  };
  timeoutMs?: number;
};

const pageSpeedUnavailable = (
  json: PageSpeedProxyDeps['json'],
  status: number,
  headers: Record<string, string>,
): Response => json({ error: 'PageSpeed indisponível.' }, status, headers);

const pageSpeedTimedOut = (
  json: PageSpeedProxyDeps['json'],
  headers: Record<string, string>,
): Response => json({ error: 'O PageSpeed demorou demais para responder.' }, 504, headers);

const pageSpeedResponse = (body: string, headers: Record<string, string>): Response => new Response(body, {
  status: 200,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'x-robots-tag': 'noindex',
    ...headers,
    'cache-control': 'no-store',
  },
});

const deadlineSlackMs = (timeoutMs: number): number =>
  Math.min(5_000, Math.max(25, Math.floor(timeoutMs / 4)));

const fetchPageSpeed = (
  deps: PageSpeedProxyDeps,
  query: PageSpeedQuery,
  env: PageSpeedEnv,
  timeoutMs: number,
): Promise<Response> => {
  const params = new URLSearchParams({ url: query.target.toString(), strategy: query.strategy });
  for (const category of ['performance', 'seo', 'accessibility', 'best-practices']) {
    params.append('category', category);
  }
  const googleHeaders: Record<string, string> = { referer: `${deps.allowedOrigins(env)[0]}/` };
  if (env.PSI_KEY) googleHeaders['x-goog-api-key'] = env.PSI_KEY;
  return fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`, {
    headers: googleHeaders,
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
};

const toPageSpeedResponse = (
  deps: PageSpeedProxyDeps,
  outcome: PageSpeedOutcome,
  headers: Record<string, string>,
): Response =>
  outcome.kind === 'ok'
    ? pageSpeedResponse(outcome.body, headers)
    : deps.json({ error: outcome.error }, outcome.status, headers);

const pageSpeedUpstreamError = async (
  deps: PageSpeedProxyDeps,
  response: Response,
): Promise<PageSpeedOutcome> => {
  const reason = await deps.readBodyLimited(response, 4_000)
    .then(({ text }) => parseUpstreamError(text))
    .catch(() => undefined);
  console.warn('pagespeed upstream error', response.status, reason?.status, reason?.reason);
  const status = response.status >= 400 && response.status < 600 ? response.status : 502;
  return { kind: 'error', status, error: 'PageSpeed indisponível.' };
};

const fetchAndCachePageSpeed = async (
  deps: PageSpeedProxyDeps,
  query: PageSpeedQuery,
  env: PageSpeedEnv,
  timeoutMs: number,
): Promise<PageSpeedOutcome> => {
  const startedAt = Date.now();
  try {
    const response = await fetchPageSpeed(deps, query, env, timeoutMs);
    if (!response.ok) return await pageSpeedUpstreamError(deps, response);
    const remaining = timeoutMs - (Date.now() - startedAt);
    if (remaining <= 0) {
      return { kind: 'error', status: 504, error: 'O PageSpeed demorou demais para responder.' };
    }
    const { text, bytes } = await deps.readBodyLimited(response, MAX_PAGESPEED_BYTES, remaining);
    if (bytes >= MAX_PAGESPEED_BYTES) {
      return { kind: 'error', status: 502, error: 'Resposta do PageSpeed grande demais.' };
    }
    deps.pageSpeedCache.set(query.cacheKey, text, Date.now());
    return { kind: 'ok', body: text };
  } catch (error) {
    return deps.isTimeout(error)
      ? { kind: 'error', status: 504, error: 'O PageSpeed demorou demais para responder.' }
      : { kind: 'error', status: 502, error: 'PageSpeed indisponível.' };
  }
};

const waitWithDeadline = async (
  entry: InFlightEntry,
  now: number,
): Promise<PageSpeedOutcome | null> => {
  const remaining = entry.deadline - now;
  if (remaining <= 0) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      entry.promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), remaining);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
};

const dropIfCurrent = (
  table: Map<string, InFlightEntry>,
  cacheKey: string,
  entry: InFlightEntry,
): void => {
  if (table.get(cacheKey) === entry) table.delete(cacheKey);
};

const joinInFlight = async (
  deps: PageSpeedProxyDeps,
  table: Map<string, InFlightEntry>,
  cacheKey: string,
  headers: Record<string, string>,
): Promise<Response> => {
  const pending = table.get(cacheKey);
  if (!pending) return pageSpeedTimedOut(deps.json, headers);
  const shared = await waitWithDeadline(pending, Date.now());
  if (shared !== null) return toPageSpeedResponse(deps, shared, headers);
  dropIfCurrent(table, cacheKey, pending);
  return pageSpeedTimedOut(deps.json, headers);
};

type RunInFlightArgs = {
  deps: PageSpeedProxyDeps;
  table: Map<string, InFlightEntry>;
  query: PageSpeedQuery;
  env: PageSpeedEnv;
  headers: Record<string, string>;
  timeoutMs: number;
};

const runInFlight = async ({
  deps,
  table,
  query,
  env,
  headers,
  timeoutMs,
}: RunInFlightArgs): Promise<Response> => {
  const startedAt = Date.now();
  const work = fetchAndCachePageSpeed(deps, query, env, timeoutMs);
  const entry: InFlightEntry = {
    promise: work,
    deadline: startedAt + timeoutMs + deadlineSlackMs(timeoutMs),
  };
  table.set(query.cacheKey, entry);
  void work.finally(() => dropIfCurrent(table, query.cacheKey, entry));
  try {
    const outcome = await waitWithDeadline(entry, startedAt);
    if (outcome === null) return pageSpeedTimedOut(deps.json, headers);
    return toPageSpeedResponse(deps, outcome, headers);
  } finally {
    dropIfCurrent(table, query.cacheKey, entry);
  }
};

export const createProxyPageSpeed = (deps: PageSpeedProxyDeps) => {
  const pageSpeedInFlight = new Map<string, InFlightEntry>();
  const timeoutMs = deps.timeoutMs ?? PAGESPEED_TIMEOUT_MS;

  return async (
    url: URL,
    env: PageSpeedEnv,
    headers: Record<string, string>,
    block: string,
  ): Promise<Response> => {
    const parsed = await deps.normalizeTarget(url.searchParams.get('domain') ?? '');
    const strategy = url.searchParams.get('strategy') ?? 'mobile';
    if (!parsed || !['mobile', 'desktop'].includes(strategy)) {
      return deps.json({ error: 'Destino inválido.' }, 400, headers);
    }
    const target = new URL(parsed.origin);
    const cacheKey = `${strategy}:${target.href}`;
    const cached = deps.pageSpeedCache.get(cacheKey, Date.now());
    if (cached !== null) return pageSpeedResponse(cached, headers);

    const pending = pageSpeedInFlight.get(cacheKey);
    if (pending && pending.deadline <= Date.now()) {
      dropIfCurrent(pageSpeedInFlight, cacheKey, pending);
    } else if (pending) {
      return joinInFlight(deps, pageSpeedInFlight, cacheKey, headers);
    }

    const exhausted = deps.pageSpeedUpstream.reserve(block, Date.now());
    if (exhausted) {
      console.warn('pagespeed upstream cap reached', exhausted);
      return pageSpeedUnavailable(deps.json, 429, headers);
    }

    return runInFlight({
      deps,
      table: pageSpeedInFlight,
      query: { target, strategy, cacheKey },
      env,
      headers,
      timeoutMs,
    });
  };
};
