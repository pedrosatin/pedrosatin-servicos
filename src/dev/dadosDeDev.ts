import { createSteps } from '../lib/audit';
import { buildFindings, scoreFromFindings } from '../lib/findings';
import type {
  AuditResult,
  AuditStep,
  ContentReport,
  DnsReport,
  DomainRegistration,
  EmailAuthReport,
  PageSpeedReport,
} from '../lib/types';

export const ESTADOS_DOS_DADOS = [
  ['demo', 'Demo'],
  ['pior', 'Pior caso'],
  ['incompleta', 'Incompleta'],
] as const;

export type EstadoDosDados = (typeof ESTADOS_DOS_DADOS)[number][0];

export interface DadosDeDev {
  result: AuditResult;
  steps: AuditStep[];
  desktop: PageSpeedReport | null;
}

const CAPTURA = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCADDAFoDASIAAhEBAxEB/8QAGgABAQEBAQEBAAAAAAAAAAAAAAEDAgQGBf/EADAQAQABAQUECQUAAwAAAAAAAAACAQMEERNRFDJxkhIVU1RikaGi0QUhMUFhM1Jy/8QAGAEBAQEBAQAAAAAAAAAAAAAAAAEDAgT/xAAfEQEAAQMFAQEAAAAAAAAAAAAAAQIDERIUUVOxITH/2gAMAwEAAhEDEQA/APiAG7MAAAAAAAAAAfv/AEz6ddbe4WVpa2XSnLHGvSrT91/r59rC829nCkYW9pGNPxSM60ok/WN+3VXTiicPpeqLj2Hvl8nVFx7D3y+Xzm23rvNtz1NtvXebbnq50zy8m1v9nr6Pqi49h75fJ1Rcew98vl85tt67zbc9Tbb13m256mmeTa3+z19H1Rcew98vk6ouPYe+Xy+c229d5tueptt67zbc9TTPJtb/AGev3r19LudndLacLHCUYSrSvSr+cOL5trK93mUaxleLWtK0wrSs6/di6iMfr1WLdduJiurKiCtx6bKFjWzpWdY9L94yeZvZ3fMs6S6WGP8AAa5d31jzGXd9Y8zjZPH6GyeP0B3l3fWPMZd31jzONk8fobJ4/QHeXd9Y8xl3fWPM42Tx+hsnj9Ad5d31jzGXd9Y8zjZPH6MbazypUjjj9sQczwpOWH4x+yACNoQtqwpWFZdH9YSYtYXicIUjSkcKag7y7xrLmMu8ay5k2u00j5G12mkfIFy7xrLmMu8ay5k2u00j5G12mkfIFy7xrLmczpbQpjKUqU/6Xa7TSPk5tLeVpHCVKYY4/YHOZP8A3l5uayrKuMq1rX+oAAAgNoblEGI9ADzj0APOPQA849ADziy3q8UAbWe5Ri2s9ygOgAAAAAAAYS3q8UWW9XigqN7PcowbWe5QHYAgAAAAADzy3q8UWW9XigqN7Pcowb2f+OgOwBAAAAAAHmlvV4ost6vFBR3G0rGmFKUZiDTNlpQzZaUZgNM2WlDNlpRmA0zZaUM2WlGYDTNlpQzZaUZgLWuNa1EABAFEAUQBRAFEAUQAAAAAAAAAAAAAEAUQBRAFEAUQBRAABAAAAAAAAAAB/9k=';
const DOMINIO_DEMO = 'example.org';
const DOMINIO_LONGO = 'clinicaodontologicadrafernandaalbuquerque.com.br';
const DIA = 86_400_000;

const diasAte = (iso: string): number => Math.round((Date.parse(iso) - Date.now()) / DIA);

const conteudo = (dominio: string, parcial: Partial<ContentReport> = {}): ContentReport => {
  const url = `https://${dominio}/`;
  return {
    ok: true,
    input: dominio,
    requestedUrl: url,
    finalUrl: url,
    status: 200,
    redirects: [],
    servedOverHttps: true,
    httpRedirectsToHttps: true,
    edgeResponseMs: 120,
    server: null,
    poweredBy: null,
    cacheControl: null,
    contentEncoding: 'br',
    compressed: true,
    securityHeaders: {
      hsts: 'max-age=31536000',
      contentTypeOptions: 'nosniff',
      frameOptions: null,
      csp: null,
      referrerPolicy: 'strict-origin-when-cross-origin',
      permissionsPolicy: null,
    },
    html: null,
    robots: { found: true, blocksAll: false, sitemaps: [`${url}sitemap.xml`] },
    sitemap: { found: true, url: `${url}sitemap.xml`, urlCount: 3, isIndex: false },
    checkedAt: '2026-11-14T22:50:00Z',
    ...parcial,
  };
};

const pagespeed = (
  strategy: PageSpeedReport['strategy'],
  performance: number,
  lcpDeCampo: number | null,
): PageSpeedReport => ({
  strategy,
  scores: { performance, seo: 100, accessibility: 100, bestPractices: 100 },
  lab: {
    lcpMs: 1700,
    fcpMs: 900,
    cls: 0,
    tbtMs: 40,
    speedIndexMs: 1500,
    serverResponseMs: 120,
    totalBytes: 224_085,
  },
  field: {
    available: lcpDeCampo !== null,
    overall: lcpDeCampo === null ? null : 'SLOW',
    lcp: { p75: lcpDeCampo, category: lcpDeCampo === null ? null : 'SLOW' },
    cls: { p75: null, category: null },
    inp: { p75: null, category: null },
    origin: false,
  },
  screenshot: CAPTURA,
  screenshotSize: null,
  opportunities: [],
  fetchedAt: '2026-11-14T22:51:00Z',
});

const montar = (parcial: Omit<AuditResult, 'findings' | 'score'>): AuditResult => {
  const findings = buildFindings({ ...parcial, findings: [], score: null });
  return { ...parcial, findings, score: scoreFromFindings(findings, parcial.coverage) };
};

type IdDaEtapa = 'dns' | 'registro' | 'email' | 'conteudo' | 'pagespeed';

const etapas = (
  dominio: string,
  detalhes: Record<IdDaEtapa, [AuditStep['status'], string, number]>,
): AuditStep[] =>
  createSteps(dominio).map((step) => {
    const [status, detail, durationMs] = detalhes[step.id as IdDaEtapa];
    return { ...step, status, detail, durationMs };
  });

const registroDoPior: DomainRegistration = {
  found: true,
  domain: DOMINIO_LONGO,
  registrar: 'Registro.br (NIC.br)',
  registeredAt: '2019-03-11T00:00:00Z',
  expiresAt: null,
  changedAt: null,
  daysToExpire: null,
  status: ['active'],
  nameservers: ['ns1.example.net', 'ns2.example.net'],
  dnssec: true,
  source: 'registro.br',
};

const dnsDoPior: DnsReport = {
  domain: DOMINIO_LONGO,
  resolves: true,
  a: ['192.0.2.44'],
  aaaa: [],
  ns: ['ns1.example.net', 'ns2.example.net'],
  mx: [],
  txt: ['v=spf1 -all'],
  cname: [],
  hosting: null,
  dnsProvider: null,
};

const emailSemMx: EmailAuthReport = {
  hasMx: false,
  mxProvider: null,
  spf: 'v=spf1 -all',
  dmarc: 'v=DMARC1; p=none',
  dmarcPolicy: 'none',
};

const demo = (): DadosDeDev => {
  const expiresAt = '2035-01-01T12:00:00Z';
  return {
    result: montar({
      domain: DOMINIO_DEMO,
      startedAt: '2026-11-14T22:50:00Z',
      finishedAt: '2026-11-14T22:51:00Z',
      coverage: { complete: true, missing: [] },
      dns: {
        domain: DOMINIO_DEMO,
        resolves: true,
        a: ['192.0.2.10'],
        aaaa: ['2001:db8::10'],
        ns: ['ns1.cloudflare.com'],
        mx: ['10 mail.example.com.'],
        txt: ['v=spf1 -all'],
        cname: ['example.com'],
        hosting: 'Cloudflare',
        dnsProvider: 'Cloudflare',
      },
      email: { ...emailSemMx, hasMx: true },
      registration: {
        found: true,
        domain: DOMINIO_DEMO,
        registrar: 'Registro de exemplo',
        registeredAt: '2020-01-01T00:00:00Z',
        expiresAt,
        changedAt: null,
        daysToExpire: diasAte(expiresAt),
        status: ['clientTransferProhibited'],
        nameservers: ['ns1.cloudflare.com'],
        dnssec: true,
        source: 'rdap.org',
      },
      content: conteudo(DOMINIO_DEMO),
      pagespeed: pagespeed('mobile', 97, null),
      pagespeedError: null,
      contentError: null,
    }),
    steps: etapas(DOMINIO_DEMO, {
      dns: ['done', '1 registro A · Cloudflare · 1 MX', 412],
      registro: ['done', 'Registro de exemplo · vence em 01/01/2035', 1184],
      email: ['done', 'SPF presente · DMARC p=none', 236],
      conteudo: ['done', 'HTTP 200 · 0 palavras no HTML', 2950],
      pagespeed: ['done', 'desempenho 97/100 · SEO 100/100 · sem amostra de campo', 18420],
    }),
    desktop: pagespeed('desktop', 100, null),
  };
};

const pior = (): DadosDeDev => ({
  result: montar({
    domain: DOMINIO_LONGO,
    startedAt: '2026-11-14T22:50:00Z',
    finishedAt: '2026-11-14T22:51:00Z',
    coverage: { complete: true, missing: [] },
    dns: dnsDoPior,
    email: emailSemMx,
    registration: registroDoPior,
    content: conteudo(DOMINIO_LONGO, {
      httpRedirectsToHttps: false,
      cacheControl: 'max-age=0, must-revalidate',
      sitemap: {
        found: true,
        url: `https://${DOMINIO_LONGO}/sitemap.xml`,
        urlCount: 1,
        isIndex: false,
      },
    }),
    pagespeed: pagespeed('mobile', 62, 5200),
    pagespeedError: null,
    contentError: null,
  }),
  steps: etapas(DOMINIO_LONGO, {
    dns: ['done', '1 registro A · sem MX', 412],
    registro: ['done', 'Registro.br (NIC.br)', 1184],
    email: ['done', 'O domínio não recebe e-mails.', 236],
    conteudo: ['done', 'HTTP 200 · 0 palavras no HTML', 2950],
    pagespeed: ['done', 'desempenho 62/100 · SEO 100/100 · com dados de usuários reais', 38420],
  }),
  desktop: pagespeed('desktop', 91, null),
});

const incompleta = (): DadosDeDev => {
  const erro = 'O Google não conseguiu analisar este endereço no momento.';
  return {
    result: montar({
      domain: DOMINIO_LONGO,
      startedAt: '2026-11-14T22:50:00Z',
      finishedAt: '2026-11-14T22:51:00Z',
      coverage: { complete: false, missing: ['medição do Google (PageSpeed)'] },
      dns: dnsDoPior,
      email: emailSemMx,
      registration: registroDoPior,
      content: conteudo(DOMINIO_LONGO, {
        robots: { found: false, blocksAll: false, sitemaps: [] },
      }),
      pagespeed: null,
      pagespeedError: erro,
      contentError: null,
    }),
    steps: etapas(DOMINIO_LONGO, {
      dns: ['done', '1 registro A · sem MX', 412],
      registro: ['done', 'Registro.br (NIC.br)', 1184],
      email: ['done', 'O domínio não recebe e-mails.', 236],
      conteudo: ['done', 'HTTP 200 · 0 palavras no HTML', 2950],
      pagespeed: ['failed', erro, 40210],
    }),
    desktop: null,
  };
};

export const DADOS_DE_DEV: Record<EstadoDosDados, () => DadosDeDev> = { demo, pior, incompleta };

export const estadoDosDados = (busca: string): EstadoDosDados => {
  const pedido = new URLSearchParams(busca).get('dados');
  return ESTADOS_DOS_DADOS.find(([estado]) => estado === pedido)?.[0] ?? 'demo';
};
