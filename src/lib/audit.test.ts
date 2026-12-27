import { describe, it, expect, vi, afterEach } from 'vitest';
import type { DomainRegistration, ContentReport, PageSpeedReport } from './types';
import { runAudit } from './audit';
import * as registro from './registro';
import * as sources from './sources';

describe('audit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('recusa perfil do Instagram antes de consultar qualquer fonte', async () => {
    const dns = vi.spyOn(sources, 'fetchDns');
    const pageSpeed = vi.spyOn(sources, 'fetchPageSpeed');

    await expect(runAudit('https://www.instagram.com/padariadobairro')).rejects.toThrow(
      'Esse endereço é de um perfil do Instagram. A análise funciona com site próprio, como suaempresa.com.br, e não com perfil de rede social.',
    );
    expect(dns).not.toHaveBeenCalled();
    expect(pageSpeed).not.toHaveBeenCalled();
  });

  const mockResolvedValues = (comHtml = true) => {
    const mockRegistration: DomainRegistration = {
      found: false,
      registrar: null,
      registeredAt: null,
      expiresAt: null,
      daysToExpire: null,
      dnssec: false,
      source: null,
    };

    const mockContent: ContentReport = {
      ok: true,
      input: 'example.com',
      requestedUrl: 'https://example.com',
      finalUrl: 'https://example.com',
      status: 200,
      redirects: [],
      servedOverHttps: true,
      httpRedirectsToHttps: true,
      edgeResponseMs: 100,
      server: null,
      poweredBy: null,
      cacheControl: null,
      contentEncoding: null,
      compressed: true,
      securityHeaders: {
        hsts: null,
        contentTypeOptions: null,
        frameOptions: null,
        csp: null,
        referrerPolicy: null,
        permissionsPolicy: null,
      },
      html: comHtml ? {
        bytes: 100, lang: null, charset: null, title: null, titleLength: 0,
        metaDescription: null, metaDescriptionLength: 0, canonical: null, robotsMeta: null,
        viewport: null, h1: [], h2Count: 0, images: { total: 0, withoutAlt: 0, withoutDimensions: 0, lazy: 0 },
        openGraph: { title: null, description: null, image: null }, twitterCard: null,
        jsonLdTypes: [], favicon: false, scripts: { total: 0, blocking: 0, external: 0 },
        stylesheets: 0, inlineStyleBytes: 0, generator: null, hreflang: [], wordCount: 0, platform: null,
      } : null,
      robots: { found: false, blocksAll: false, sitemaps: [] },
      sitemap: { found: false, url: null, urlCount: null, isIndex: false },
      checkedAt: new Date().toISOString(),
    };

    const mockPageSpeed: PageSpeedReport = {
      strategy: 'mobile',
      scores: {
        performance: 90,
        accessibility: 90,
        bestPractices: 90,
        seo: 90,
      },
      lab: {
        lcpMs: null,
        serverResponseMs: null,
        totalBytes: null,
      },
      field: {
        available: false,
        lcp: { p75: null, },
        cls: { p75: null, },
        inp: { p75: null, },
        origin: false,
      },
      screenshot: null,
      fetchedAt: new Date().toISOString(),
    };

    vi.spyOn(registro, 'fetchRegistration').mockResolvedValue(mockRegistration);
    vi.spyOn(sources, 'fetchContent').mockResolvedValue(mockContent);
    vi.spyOn(sources, 'fetchPageSpeed').mockResolvedValue(mockPageSpeed);
  };

  it.each([
    [['192.0.2.1'], '1 registro A'],
    [['192.0.2.1', '192.0.2.2'], '2 registros A'],
  ])('o detalhe do DNS com %j diz "%s"', async (a, esperado) => {
    vi.spyOn(sources, 'fetchDns').mockResolvedValue({
      resolves: true,
      a,
      mx: [],
      txt: [],
      hosting: null,
    });
    vi.spyOn(sources, 'fetchEmailAuth').mockResolvedValue({
      hasMx: false,
      mxProvider: null,
      spf: null,
      dmarc: null,
      dmarcPolicy: null,
    });
    mockResolvedValues();
    const onStep = vi.fn();

    await runAudit('example.com', { onStep });

    expect(onStep).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'dns', status: 'done', detail: `${esperado} · sem MX` }),
    );
  });

  const comRegistro = async (preparar: () => void, domain = 'example.com') => {
    vi.spyOn(sources, 'fetchDns').mockResolvedValue({ resolves: true, a: ['192.0.2.1'], mx: [], txt: [], hosting: null });
    vi.spyOn(sources, 'fetchEmailAuth').mockResolvedValue({
      hasMx: false,
      mxProvider: null,
      spf: null,
      dmarc: null,
      dmarcPolicy: null,
    });
    mockResolvedValues();
    preparar();
    const onStep = vi.fn();
    const result = await runAudit(domain, { onStep });
    return { result, onStep };
  };

  it('mostra no terminal o domínio consultado para DMARC', async () => {
    const { onStep } = await comRegistro(() => {
      vi.mocked(sources.fetchEmailAuth).mockResolvedValue({
        hasMx: true, mxProvider: null, spf: null, dmarc: null, dmarcPolicy: null,
        dmarcDomain: 'example.com',
      });
    }, 'sub.example.com');
    expect(onStep).toHaveBeenCalledWith(expect.objectContaining({
      id: 'email', status: 'done', command: 'dig _dmarc.example.com TXT',
    }));
  });

  it('não dá nota para uma resposta 200 sem HTML', async () => {
    const { result } = await comRegistro(() => mockResolvedValues(false));
    expect(result.verdict).toEqual({ kind: 'incomplete', missing: ['leitura do HTML, robots.txt e sitemap'] });
  });

  it('diz que o domínio não consta só quando o registro respondeu que não existe', async () => {
    const { onStep } = await comRegistro(() => {});

    expect(onStep).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'registro', status: 'done', detail: 'Domínio não consta como registrado.' }),
    );
  });

  it('consulta de registro indisponível falha a etapa sem mudar achados nem nota', async () => {
    const aviso = 'Não foi possível consultar o registro agora.';
    const respondeu = await comRegistro(() => {});
    const indisponivel = await comRegistro(() => {
      vi.spyOn(registro, 'fetchRegistration').mockRejectedValue(new Error(aviso));
    });

    expect(indisponivel.onStep).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'registro', status: 'failed', detail: aviso }),
    );
    expect(indisponivel.result.registration).toBeNull();
    expect(indisponivel.result.findings).toEqual(respondeu.result.findings);
    expect(indisponivel.result.verdict).toEqual(respondeu.result.verdict);
    expect(indisponivel.result.verdict.kind).toBe('scored');
  });

  it('should handle Error instances in runStep catch block', async () => {
    vi.spyOn(sources, 'fetchDns').mockRejectedValue(new Error('DNS fetch failed'));
    mockResolvedValues();

    const onStep = vi.fn();

    await runAudit('example.com', { onStep });

    expect(onStep).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dns',
        status: 'failed',
        detail: 'DNS fetch failed',
      }),
    );
  });

  it('should handle non-Error instances in runStep catch block', async () => {
    vi.spyOn(sources, 'fetchDns').mockRejectedValue('String error');
    mockResolvedValues();

    const onStep = vi.fn();

    await runAudit('example.com', { onStep });

    expect(onStep).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dns',
        status: 'failed',
        detail: 'Falha inesperada.',
      }),
    );
  });

  it('dispara PageSpeed junto com registro, e-mail e conteúdo após o DNS', async () => {
    const ordem: string[] = [];
    const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    vi.spyOn(sources, 'fetchDns').mockResolvedValue({
      resolves: true,
      a: ['192.0.2.1'],
      mx: [],
      txt: [],
      hosting: null,
    });
    vi.spyOn(sources, 'fetchEmailAuth').mockResolvedValue({
      hasMx: false,
      mxProvider: null,
      spf: null,
      dmarc: null,
      dmarcPolicy: null,
    });
    mockResolvedValues();

    vi.spyOn(sources, 'fetchContent').mockImplementation(async () => {
      ordem.push('conteudo-inicio');
      await esperar(40);
      ordem.push('conteudo-fim');
      return {
        ok: true,
        input: 'example.com',
        requestedUrl: 'https://example.com',
        finalUrl: 'https://example.com',
        status: 200,
        redirects: [],
        servedOverHttps: true,
        httpRedirectsToHttps: true,
        edgeResponseMs: 100,
        server: null,
        poweredBy: null,
        cacheControl: null,
        contentEncoding: null,
        compressed: true,
        securityHeaders: {
          hsts: null,
          contentTypeOptions: null,
          frameOptions: null,
          csp: null,
          referrerPolicy: null,
          permissionsPolicy: null,
        },
        html: null,
        robots: { found: false, blocksAll: false, sitemaps: [] },
        sitemap: { found: false, url: null, urlCount: null, isIndex: false },
        checkedAt: new Date().toISOString(),
      };
    });

    vi.spyOn(sources, 'fetchPageSpeed').mockImplementation(async () => {
      ordem.push('pagespeed-inicio');
      return {
        strategy: 'mobile',
        scores: { performance: 90, accessibility: 90, bestPractices: 90, seo: 90 },
        lab: { lcpMs: null, serverResponseMs: null, totalBytes: null },
        field: {
          available: false,
          lcp: { p75: null },
          cls: { p75: null },
          inp: { p75: null },
          origin: false,
        },
        screenshot: null,
        fetchedAt: new Date().toISOString(),
      };
    });

    await runAudit('example.com');

    expect(ordem.indexOf('pagespeed-inicio')).toBeGreaterThan(-1);
    expect(ordem.indexOf('pagespeed-inicio')).toBeLessThan(ordem.indexOf('conteudo-fim'));
  });
});
