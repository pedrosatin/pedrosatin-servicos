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
};

const pageSpeedUnavailable = (
  json: PageSpeedProxyDeps['json'],
  status: number,
  headers: Record<string, string>,
): Response => json({ error: 'PageSpeed indisponível.' }, status, headers);

const pageSpeedResponse = (body: string, headers: Record<string, string>): Response => new Response(body, {
  status: 200,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'x-robots-tag': 'noindex',
    ...headers,
    'cache-control': 'no-store',
  },
});

const fetchPageSpeed = (
  deps: PageSpeedProxyDeps,
  target: URL,
  strategy: string,
  env: PageSpeedEnv,
): Promise<Response> => {
  const params = new URLSearchParams({ url: target.toString(), strategy });
  for (const category of ['performance', 'seo', 'accessibility', 'best-practices']) {
    params.append('category', category);
  }
  const googleHeaders: Record<string, string> = { referer: `${deps.allowedOrigins(env)[0]}/` };
  if (env.PSI_KEY) googleHeaders['x-goog-api-key'] = env.PSI_KEY;
  return fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`, {
    headers: googleHeaders,
    redirect: 'manual',
    signal: AbortSignal.timeout(PAGESPEED_TIMEOUT_MS),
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
): Promise<PageSpeedOutcome> => {
  try {
    const response = await fetchPageSpeed(deps, query.target, query.strategy, env);
    if (!response.ok) return await pageSpeedUpstreamError(deps, response);
    const { text, bytes } = await deps.readBodyLimited(
      response,
      MAX_PAGESPEED_BYTES,
      PAGESPEED_TIMEOUT_MS,
    );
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

export const createProxyPageSpeed = (deps: PageSpeedProxyDeps) => {
  const pageSpeedInFlight = new Map<string, Promise<PageSpeedOutcome>>();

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
    if (pending) return toPageSpeedResponse(deps, await pending, headers);
    const exhausted = deps.pageSpeedUpstream.reserve(block, Date.now());
    if (exhausted) {
      console.warn('pagespeed upstream cap reached', exhausted);
      return pageSpeedUnavailable(deps.json, 429, headers);
    }
    const work = fetchAndCachePageSpeed(deps, { target, strategy, cacheKey }, env).finally(() => {
      pageSpeedInFlight.delete(cacheKey);
    });
    pageSpeedInFlight.set(cacheKey, work);
    return toPageSpeedResponse(deps, await work, headers);
  };
};
