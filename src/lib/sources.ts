
import { AUDIT_ENDPOINT } from './config';
import { getApexDomain } from './dominio';
import type { AuditResponse } from '../../shared/report-types';
import type {
  ContentReport,
  DnsReport,
  DomainRegistration,
  EmailAuthReport,
  PageSpeedReport,
} from './types';

export interface SourcesDeps {
  fetch: typeof fetch;
  auditEndpoint: string;
  dohEndpoint: string;
}

const DOH_ENDPOINT = 'https://dns.google/resolve';

export const defaultSourcesDeps: SourcesDeps = {
  fetch: ((...args: Parameters<typeof fetch>) => globalThis.fetch(...args)) as typeof fetch,
  auditEndpoint: AUDIT_ENDPOINT,
  dohEndpoint: DOH_ENDPOINT,
};

interface DohAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

interface DohResponse {
  Status: number;
  Answer?: DohAnswer[];
}

const resolveRecord = async (
  domain: string,
  type: keyof typeof RECORD_TYPE,
  deps: SourcesDeps,
): Promise<DohAnswer[]> => {
  const response = await deps.fetch(
    `${deps.dohEndpoint}?name=${encodeURIComponent(domain)}&type=${type}`,
    { headers: { accept: 'application/dns-json' } },
  );
  if (!response.ok) throw new Error(`Falha na consulta DNS (${type}).`);
  const data = (await response.json()) as DohResponse;
  return data.Answer ?? [];
};

const stripQuotes = (value: string): string => value.replace(/^"|"$/g, '').replace(/"\s+"/g, '');

const PROVIDER_TABLE: [RegExp, string][] = [
  [/cloudflare/, 'Cloudflare'],
  [/vercel/, 'Vercel'],
  [/netlify/, 'Netlify'],
  [/awsdns|amazonaws/, 'AWS'],
  [/azure|microsoftonline/, 'Microsoft Azure'],
  [/googledomains|google\.com|gcp/, 'Google'],
  [/hostgator/, 'HostGator'],
  [/hostinger/, 'Hostinger'],
  [/locaweb/, 'Locaweb'],
  [/uolhost|uol\.com/, 'UOL Host'],
  [/kinghost/, 'KingHost'],
  [/registro\.br|dns\.br/, 'Registro.br (DNS gratuito)'],
  [/godaddy|domaincontrol/, 'GoDaddy'],
  [/wixdns/, 'Wix'],
  [/squarespace/, 'Squarespace'],
  [/shopify/, 'Shopify'],
  [/digitalocean/, 'DigitalOcean'],
];

const identifyProvider = (hostnames: string[]): string | null => {
  const joined = hostnames.join(' ').toLowerCase();
  return PROVIDER_TABLE.find(([pattern]) => pattern.test(joined))?.[1] ?? null;
};

const RECORD_TYPE = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 } as const;

const recordsOf = (answers: DohAnswer[], type: keyof typeof RECORD_TYPE): string[] =>
  answers.filter((answer) => answer.type === RECORD_TYPE[type]).map((answer) => answer.data);

const withoutRootDot = (name: string): string => name.replace(/\.$/, '');

const startingWith = (values: string[], prefix: string): string | null =>
  values.find((value) => value.toLowerCase().startsWith(prefix)) ?? null;

export const fetchDns = async (
  domain: string,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<DnsReport> => {
  const [a, aaaa, ns, mx, txt, cname] = await Promise.all([
    resolveRecord(domain, 'A', deps),
    resolveRecord(domain, 'AAAA', deps),
    resolveRecord(domain, 'NS', deps),
    resolveRecord(domain, 'MX', deps),
    resolveRecord(domain, 'TXT', deps),
    resolveRecord(`www.${domain}`, 'CNAME', deps),
  ]);

  const nsNames = recordsOf(ns, 'NS').map(withoutRootDot);
  const cnameTargets = recordsOf(cname, 'CNAME').map(withoutRootDot);

  return {
    domain,
    resolves: a.length > 0 || aaaa.length > 0,
    a: recordsOf(a, 'A'),
    aaaa: recordsOf(aaaa, 'AAAA'),
    ns: nsNames,
    mx: recordsOf(mx, 'MX'),
    txt: recordsOf(txt, 'TXT').map(stripQuotes),
    cname: cnameTargets,
    hosting: identifyProvider([...cnameTargets, ...nsNames]),
    dnsProvider: identifyProvider(nsNames),
  };
};

const resolveApexDns = async (domain: string, dns: DnsReport, deps: SourcesDeps) => {
  const own = { activeDns: dns, targetDomain: domain };
  const apex = getApexDomain(domain);
  if (dns.mx.length > 0 || apex === domain) return own;

  try {
    const [mxRecords, txtRecords] = await Promise.all([
      resolveRecord(apex, 'MX', deps),
      resolveRecord(apex, 'TXT', deps),
    ]);
    const mx = recordsOf(mxRecords, 'MX');
    if (mx.length === 0) return own;
    const txt = recordsOf(txtRecords, 'TXT').map(stripQuotes);
    return { activeDns: { ...dns, mx, txt }, targetDomain: apex };
  } catch {
    return own;
  }
};

export const fetchEmailAuth = async (
  domain: string,
  dns: DnsReport,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<EmailAuthReport> => {
  const { activeDns, targetDomain } = await resolveApexDns(domain, dns, deps);
  const dmarcRecords = await resolveRecord(`_dmarc.${targetDomain}`, 'TXT', deps);
  const dmarc = startingWith(recordsOf(dmarcRecords, 'TXT').map(stripQuotes), 'v=dmarc1');
  const policy = dmarc && /\bp\s*=\s*(none|quarantine|reject)/i.exec(dmarc)?.[1]?.toLowerCase();

  return {
    hasMx: activeDns.mx.length > 0,
    mxProvider: identifyProvider(activeDns.mx),
    spf: startingWith(activeDns.txt, 'v=spf1'),
    dmarc,
    dmarcPolicy: (policy || null) as EmailAuthReport['dmarcPolicy'],
  };
};

interface RdapEvent {
  eventAction: string;
  eventDate: string;
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: unknown[];
  handle?: string;
}

interface RdapDomain {
  ldhName?: string;
  events?: RdapEvent[];
  status?: string[];
  nameservers?: { ldhName: string }[];
  entities?: RdapEntity[];
  secureDNS?: { delegationSigned?: boolean };
}

const eventDate = (events: RdapEvent[] | undefined, action: string): string | null =>
  events?.find((e) => e.eventAction.toLowerCase() === action)?.eventDate ?? null;

const vcardName = (entity: RdapEntity | undefined): string | null => {
  const array = entity?.vcardArray;
  if (!Array.isArray(array) || array.length < 2) return null;
  const fields = array[1];
  if (!Array.isArray(fields)) return null;
  const match = fields.find((field) => Array.isArray(field) && field[0] === 'fn' && typeof field[3] === 'string');
  return match ? (match[3] as string) : null;
};

export const fetchRegistration = async (
  inputDomain: string,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<DomainRegistration> => {
  const domain = getApexDomain(inputDomain);
  const isBr = domain.endsWith('.br');
  const source = isBr ? 'registro.br' : 'rdap.org';
  const base = isBr ? 'https://rdap.registro.br' : 'https://rdap.org';
  const notFound: DomainRegistration = {
    found: false,
    domain,
    registrar: null,
    registeredAt: null,
    expiresAt: null,
    changedAt: null,
    daysToExpire: null,
    status: [],
    nameservers: [],
    dnssec: false,
    source,
  };

  try {
    const response = await deps.fetch(`${base}/domain/${encodeURIComponent(domain)}`, {
      headers: { accept: 'application/rdap+json' },
    });
    if (!response.ok) return notFound;

    const data = (await response.json()) as RdapDomain;
    const expiresAt = eventDate(data.events, 'expiration');
    const registrar = data.entities?.find((e) => e.roles?.includes('registrar'));

    return {
      found: true,
      domain: data.ldhName?.toLowerCase() ?? domain,
      registrar: isBr ? 'Registro.br (NIC.br)' : vcardName(registrar),
      registeredAt: eventDate(data.events, 'registration'),
      expiresAt,
      changedAt: eventDate(data.events, 'last changed'),
      daysToExpire: expiresAt
        ? Math.round((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)
        : null,
      status: data.status ?? [],
      nameservers: data.nameservers?.map((n) => n.ldhName.toLowerCase()) ?? [],
      dnssec: data.secureDNS?.delegationSigned === true,
      source,
    };
  } catch {
    return notFound;
  }
};

const MENSAGEM_LIMITE_DO_WORKER =
  'Muitas análises seguidas a partir da sua conexão. Aguarde um minuto e tente de novo.';

export const fetchContent = async (
  domain: string,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<ContentReport> => {
  const res = await deps.fetch(
    `${deps.auditEndpoint}/audit?url=${encodeURIComponent(domain)}`,
  );
  if (!res.ok) {
    if (res.status === 429) throw new Error(MENSAGEM_LIMITE_DO_WORKER);
    if (res.status === 400 || res.status === 403) {
      throw new Error('Domínio inválido ou inacessível.');
    }
    throw new Error(`O servidor de análise falhou (status ${res.status}).`);
  }
  const report = (await res.json()) as AuditResponse;
  if (report.error !== undefined) throw new Error(report.error);
  return report;
};

interface PsiAudit {
  numericValue?: number;
  displayValue?: string;
  score?: number | null;
  title?: string;
  details?: { data?: string; overallSavingsMs?: number; type?: string };
}

interface PsiMetric {
  percentile?: number;
  category?: string;
}

interface PsiLoadingExperience {
  overall_category?: string;
  metrics?: Record<string, PsiMetric>;
}

interface PsiResponse {
  error?: { message: string; code: number };
  code?: string;
  lighthouseResult?: {
    categories?: Record<string, { score?: number | null }>;
    audits?: Record<string, PsiAudit>;
    fullPageScreenshot?: {
      screenshot?: { data?: string; width?: number; height?: number };
    };
  };
  loadingExperience?: PsiLoadingExperience;
  originLoadingExperience?: PsiLoadingExperience;
}

const toScore = (value: number | null | undefined): number | null =>
  typeof value === 'number' ? Math.round(value * 100) : null;

const toCategory = (value: string | undefined): 'FAST' | 'AVERAGE' | 'SLOW' | null =>
  value === 'FAST' || value === 'AVERAGE' || value === 'SLOW' ? value : null;

const readField = (experience: PsiLoadingExperience | undefined, key: string) => ({
  p75: experience?.metrics?.[key]?.percentile ?? null,
  category: toCategory(experience?.metrics?.[key]?.category),
});

const pickScreenshot = (
  data: PsiResponse,
): Pick<PageSpeedReport, 'screenshot' | 'screenshotSize'> => {
  const full = data.lighthouseResult?.fullPageScreenshot?.screenshot;

  if (full?.data) {
    return {
      screenshot: full.data,
      screenshotSize:
        full.width && full.height ? { width: full.width, height: full.height } : null,
    };
  }

  return {
    screenshot: data.lighthouseResult?.audits?.['final-screenshot']?.details?.data ?? null,
    screenshotSize: null,
  };
};

const PAGESPEED_TENTATIVAS = 3;
const PAGESPEED_TIMEOUT_MS = 60_000;
const STATUS_DEFINITIVOS = new Set([400, 403, 404]);

type Tentativa =
  | { kind: 'ok'; data: PsiResponse }
  | { kind: 'desistir'; erro: Error }
  | { kind: 'repetir'; erro: Error; esperaBaseMs: number };

const falhaPorStatus = (status: number): Tentativa => {
  if (status === 429) {
    const erro = new Error('Serviço do Google momentaneamente sobrecarregado. Tente novamente em instantes.');
    return { kind: 'repetir', erro, esperaBaseMs: 5_000 };
  }
  const erro = new Error('A medição de velocidade do Google não pôde ser concluída no momento.');
  return STATUS_DEFINITIVOS.has(status) ? { kind: 'desistir', erro } : { kind: 'repetir', erro, esperaBaseMs: 1_000 };
};

const tentarPageSpeed = async (url: string, deps: SourcesDeps): Promise<Tentativa> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PAGESPEED_TIMEOUT_MS);
  try {
    const response = await deps.fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timeout));
    const data = (await response.json()) as PsiResponse;
    if (!data.error && response.ok && data.lighthouseResult) return { kind: 'ok', data };
    if (response.status === 429 && data.code === 'rate_limited') {
      return { kind: 'desistir', erro: new Error(MENSAGEM_LIMITE_DO_WORKER) };
    }
    return falhaPorStatus(data.error?.code ?? response.status);
  } catch (error) {
    const erro = new Error(
      error instanceof Error && error.name === 'AbortError'
        ? 'O Google demorou demais para responder a medição de velocidade.'
        : 'Não foi possível falar com o PageSpeed Insights do Google.',
    );
    return { kind: 'repetir', erro, esperaBaseMs: 1_000 };
  }
};

const esperar = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const jitterMs = (): number => {
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1));
  return (random / 4294967296) * 500;
};

const buscarPageSpeedComRetentativas = async (url: string, deps: SourcesDeps): Promise<PsiResponse> => {
  for (let numero = 1; ; numero += 1) {
    const tentativa = await tentarPageSpeed(url, deps);
    if (tentativa.kind === 'ok') return tentativa.data;
    if (tentativa.kind === 'desistir' || numero === PAGESPEED_TENTATIVAS) throw tentativa.erro;
    await esperar(tentativa.esperaBaseMs * 2 ** (numero - 1) + jitterMs());
  }
};

const mapearPageSpeedReport = (
  data: PsiResponse,
  strategy: PageSpeedReport['strategy'],
): PageSpeedReport => {
  const audits = data.lighthouseResult?.audits ?? {};
  const categories = data.lighthouseResult?.categories ?? {};
  const numeric = (key: string): number | null => audits[key]?.numericValue ?? null;

  const pageExperience = data.loadingExperience;
  const hasPageData = (pageExperience?.metrics && Object.keys(pageExperience.metrics).length > 0) ?? false;
  const experience = hasPageData ? pageExperience : data.originLoadingExperience;

  const opportunities = Object.values(audits)
    .filter((audit) => (audit.details?.overallSavingsMs ?? 0) > 150 && audit.title)
    .map((audit) => ({
      title: audit.title as string,
      savingsMs: Math.round(audit.details?.overallSavingsMs ?? 0),
    }))
    .sort((a, b) => b.savingsMs - a.savingsMs)
    .slice(0, 5);

  return {
    strategy,
    scores: {
      performance: toScore(categories.performance?.score),
      seo: toScore(categories.seo?.score),
      accessibility: toScore(categories.accessibility?.score),
      bestPractices: toScore(categories['best-practices']?.score),
    },
    lab: {
      lcpMs: numeric('largest-contentful-paint'),
      fcpMs: numeric('first-contentful-paint'),
      cls: numeric('cumulative-layout-shift'),
      tbtMs: numeric('total-blocking-time'),
      speedIndexMs: numeric('speed-index'),
      serverResponseMs: numeric('server-response-time'),
      totalBytes: numeric('total-byte-weight'),
    },
    field: {
      available: Boolean(experience?.metrics && Object.keys(experience.metrics).length > 0),
      overall: toCategory(experience?.overall_category),
      lcp: readField(experience, 'LARGEST_CONTENTFUL_PAINT_MS'),
      cls: readField(experience, 'CUMULATIVE_LAYOUT_SHIFT_SCORE'),
      inp: readField(experience, 'INTERACTION_TO_NEXT_PAINT'),
      origin: !hasPageData,
    },
    ...pickScreenshot(data),
    opportunities,
    fetchedAt: new Date().toISOString(),
  };
};

export const fetchPageSpeed = async (
  domain: string,
  strategy: PageSpeedReport['strategy'] = 'mobile',
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<PageSpeedReport> => {
  const params = new URLSearchParams({ domain: `https://${domain}`, strategy });
  const url = `${deps.auditEndpoint.replace(/\/$/, '')}/pagespeed?${params}`;
  return mapearPageSpeedReport(await buscarPageSpeedComRetentativas(url, deps), strategy);
};
