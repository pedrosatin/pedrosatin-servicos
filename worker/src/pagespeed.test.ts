import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProxyPageSpeed, type PageSpeedProxyDeps } from './pagespeed.ts';

const dangling: Array<(reason: Error) => void> = [];

afterEach(() => {
  const cancel = new Error('test cleanup');
  for (const reject of dangling.splice(0)) reject(cancel);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const headers = { 'access-control-allow-origin': 'https://servicos.pedrosatin.com' };

const baseDeps = (): PageSpeedProxyDeps & {
  cache: Map<string, string>;
  reserves: string[];
} => {
  const cache = new Map<string, string>();
  const reserves: string[] = [];
  return {
    cache,
    reserves,
    json: (data, status, hdrs) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'content-type': 'application/json', ...hdrs },
      }),
    readBodyLimited: async (response) => ({ text: await response.text(), bytes: 0 }),
    normalizeTarget: async (raw) => {
      try {
        return new URL(raw.includes('://') ? raw : `https://${raw}`);
      } catch {
        return null;
      }
    },
    allowedOrigins: () => ['https://servicos.pedrosatin.com'],
    isTimeout: (error) =>
      typeof error === 'object' && error !== null && 'name' in error &&
      (error.name === 'AbortError' || error.name === 'TimeoutError'),
    pageSpeedCache: {
      get: (key) => cache.get(key) ?? null,
      set: (key, value) => { cache.set(key, value); },
    },
    pageSpeedUpstream: {
      reserve: (block) => {
        reserves.push(block);
        return null;
      },
    },
    timeoutMs: 80,
  };
};

const pagespeedUrl = (domain = 'example.com') =>
  new URL(`https://servicos-api.pedrosatin.com/pagespeed?domain=${domain}&strategy=mobile`);

describe('createProxyPageSpeed in-flight deadline', () => {
  it('returns 504 to waiters without a second fetch, then recovers for a later caller', async () => {
    const deps = baseDeps();
    let googleCalls = 0;
    vi.stubGlobal('fetch', vi.fn(() => {
      googleCalls += 1;
      if (googleCalls === 1) {
        return new Promise((_resolve, reject) => {
          dangling.push(reject);
        });
      }
      return Promise.resolve(new Response('{"lighthouseResult":{"ok":true}}', {
        headers: { 'content-type': 'application/json' },
      }));
    }));

    const proxy = createProxyPageSpeed(deps);
    const a = proxy(pagespeedUrl(), {}, headers, 'a');
    const b = proxy(pagespeedUrl('example.com/?cb=1'), {}, headers, 'b');

    const aRes = await a;
    const bRes = await b;
    expect(aRes.status).toBe(504);
    expect(bRes.status).toBe(504);
    expect(googleCalls).toBe(1);
    expect(deps.reserves).toEqual(['a']);

    const cRes = await proxy(pagespeedUrl('example.com/outro'), {}, headers, 'c');
    expect(cRes.status).toBe(200);
    expect(await cRes.text()).toBe('{"lighthouseResult":{"ok":true}}');
    expect(googleCalls).toBe(2);
    expect(deps.reserves).toEqual(['a', 'c']);
  });

  it('still coalesces concurrent callers while the shared work is alive', async () => {
    const deps = baseDeps();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let googleCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      googleCalls += 1;
      await gate;
      return new Response('{"lighthouseResult":{"ok":true}}', {
        headers: { 'content-type': 'application/json' },
      });
    }));

    const proxy = createProxyPageSpeed({ ...deps, timeoutMs: 1_000 });
    const pending = [
      proxy(pagespeedUrl(), {}, headers, 'a'),
      proxy(pagespeedUrl('example.com/?x=1'), {}, headers, 'b'),
      proxy(pagespeedUrl('example.com/path'), {}, headers, 'c'),
    ];
    await vi.waitFor(() => { expect(googleCalls).toBe(1); });
    release();
    const responses = await Promise.all(pending);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(googleCalls).toBe(1);
    expect(deps.reserves).toEqual(['a']);
  });
});
