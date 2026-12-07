
import { AUDIT_ENDPOINT } from './config';
import { getApexDomain } from './dominio';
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
  type: string,
  deps: SourcesDeps = defaultSourcesDeps,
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

  for (const [pattern, name] of PROVIDER_TABLE) if (pattern.test(joined)) return name;
  return null;
};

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

  const nsNames = ns.filter(r => r.type === 2).map(r => r.data.replace(/\.$/, ''));
  const cnameTargets = cname.filter(r => r.type === 5).map(r => r.data.replace(/\.$/, ''));

  return {
    resolves: a.length > 0 || aaaa.length > 0,
    a: a.filter(r => r.type === 1).map(r => r.data),
    mx: mx.filter(r => r.type === 15).map(r => r.data),
    txt: txt.filter(r => r.type === 16).map(r => stripQuotes(r.data)),
    hosting: identifyProvider([...cnameTargets, ...nsNames]),
  };
};

const resolveApexDns = async (
  domain: string,
  dns: DnsReport,
  deps: SourcesDeps = defaultSourcesDeps,
) => {
  if (dns.mx.length > 0) {
    return { activeDns: dns, targetDomain: domain };
  }

  const apex = getApexDomain(domain);
  if (apex === domain) {
    return { activeDns: dns, targetDomain: domain };
  }

  try {
    const [apexMxRecords, apexTxtRecords] = await Promise.all([
      resolveRecord(apex, 'MX', deps),
      resolveRecord(apex, 'TXT', deps),
    ]);

    const apexMx = apexMxRecords.filter((r) => r.type === 15).map((r) => r.data);
    if (apexMx.length > 0) {
      const apexTxt = apexTxtRecords.filter((r) => r.type === 16).map((r) => stripQuotes(r.data));
      return {
        activeDns: { ...dns, mx: apexMx, txt: apexTxt },
        targetDomain: apex,
      };
    }
  } catch {
  }

  return { activeDns: dns, targetDomain: domain };
};

export const fetchEmailAuth = async (
  domain: string,
  dns: DnsReport,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<EmailAuthReport> => {
  const { activeDns, targetDomain } = await resolveApexDns(domain, dns, deps);

  const dmarcRecords = await resolveRecord(`_dmarc.${targetDomain}`, 'TXT', deps);

  let dmarc: string | null = null;
  for (const r of dmarcRecords) {
    if (r.type === 16) {
      const value = stripQuotes(r.data);
      if (value.toLowerCase().startsWith('v=dmarc1')) {
        dmarc = value;
        break;
      }
    }
  }

  let spf: string | null = null;
  for (const value of activeDns.txt) {
    if (value.toLowerCase().startsWith('v=spf1')) {
      spf = value;
      break;
    }
  }

  const policyMatch = dmarc ? /\bp\s*=\s*(none|quarantine|reject)/i.exec(dmarc) : null;

  return {
    hasMx: activeDns.mx.length > 0,
    mxProvider: identifyProvider(activeDns.mx),
    spf,
    dmarc,
    dmarcPolicy: (policyMatch?.[1]?.toLowerCase() as 'none' | 'quarantine' | 'reject') ?? null,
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
  events?: RdapEvent[];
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
  const source: 'registro.br' | 'rdap.org' = isBr ? 'registro.br' : 'rdap.org';
  const endpoint = isBr
    ? `https://rdap.registro.br/domain/${encodeURIComponent(domain)}`
    : `https://rdap.org/domain/${encodeURIComponent(domain)}`;

  const notFound: DomainRegistration = {
    found: false,
    registrar: null,
    registeredAt: null,
    expiresAt: null,
    daysToExpire: null,
    dnssec: false,
    source,
  };

  try {
    const response = await deps.fetch(endpoint, { headers: { accept: 'application/rdap+json' } });

    if (!response.ok) return notFound;

    const data = (await response.json()) as RdapDomain;
    const expiresAt = eventDate(data.events, 'expiration');
    const registrar = data.entities?.find((e) => e.roles?.includes('registrar'));

    return {
      found: true,
      registrar: isBr ? 'Registro.br (NIC.br)' : vcardName(registrar),
      registeredAt: eventDate(data.events, 'registration'),
      expiresAt,
      daysToExpire: expiresAt
        ? Math.round((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)
        : null,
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
  const report = (await res.json()) as ContentReport;
  if (report.error && !report.ok) throw new Error(report.error);
  return report;
};

interface PsiAudit {
  numericValue?: number;
  details?: { data?: string };
}

interface PsiMetric {
  percentile?: number;
}

interface PsiLoadingExperience {
  metrics?: Record<string, PsiMetric>;
}

interface PsiResponse {
  error?: { message: string; code: number };
  code?: string;
  lighthouseResult?: {
    categories?: Record<string, { score?: number | null }>;
    audits?: Record<string, PsiAudit>;
    fullPageScreenshot?: {
      screenshot?: { data?: string };
    };
  };
  loadingExperience?: PsiLoadingExperience;
  originLoadingExperience?: PsiLoadingExperience;
}

const toScore = (value: number | null | undefined): number | null =>
  typeof value === 'number' ? Math.round(value * 100) : null;

const readField = (experience: PsiLoadingExperience | undefined, key: string) => ({
  p75: experience?.metrics?.[key]?.percentile ?? null,
});

const pickScreenshot = (data: PsiResponse): string | null =>
  data.lighthouseResult?.fullPageScreenshot?.screenshot?.data ||
  (data.lighthouseResult?.audits?.['final-screenshot']?.details?.data ?? null);

const PAGESPEED_TENTATIVAS = 3;
const PAGESPEED_TIMEOUT_MS = 60_000;

const isErroDefinitivo = (status: number): boolean =>
  status === 400 || status === 403 || status === 404;

const esperar = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const esperaDaTentativa = (tentativa: number, foiLimiteDeUso: boolean): number => {
  const base = foiLimiteDeUso ? 5_000 : 1_000;
  return base * 2 ** (tentativa - 1) + (crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296) * 500;
};

const buscarPageSpeed = async (
  params: URLSearchParams,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PAGESPEED_TIMEOUT_MS);
  try {
    return await deps.fetch(
      `${deps.auditEndpoint.replace(/\/$/, '')}/pagespeed?${params}`,
      { signal: controller.signal },
    );
  } finally {
    clearTimeout(timeout);
  }
};

type PageSpeedAttemptResult =
  | { success: true; data: PsiResponse; response: Response }
  | { success: false; erro: Error; isDefinitivo: boolean; isLimiteDeUso: boolean };

const formatarErroPageSpeed = (status: number): Error => {
  const isLimiteDeUso = status === 429;
  return new Error(
    isLimiteDeUso
      ? 'Serviço do Google momentaneamente sobrecarregado. Tente novamente em instantes.'
      : 'A medição de velocidade do Google não pôde ser concluída no momento.',
  );
};

const formatarErroDeRede = (erro: unknown): Error => {
  return erro instanceof Error && erro.name === 'AbortError'
    ? new Error('O Google demorou demais para responder a medição de velocidade.')
    : new Error('Não foi possível falar com o PageSpeed Insights do Google.');
};

const tentarBuscarPageSpeed = async (
  params: URLSearchParams,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<PageSpeedAttemptResult> => {
  try {
    const response = await buscarPageSpeed(params, deps);
    const data = (await response.json()) as PsiResponse;

    if (!data.error && response.ok && data.lighthouseResult) {
      return { success: true, data, response };
    }

    if (response.status === 429 && data.code === 'rate_limited') {
      return {
        success: false,
        erro: new Error(MENSAGEM_LIMITE_DO_WORKER),
        isDefinitivo: true,
        isLimiteDeUso: true,
      };
    }

    const status = data.error?.code ?? response.status;
    return {
      success: false,
      erro: formatarErroPageSpeed(status),
      isDefinitivo: isErroDefinitivo(status),
      isLimiteDeUso: status === 429,
    };
  } catch (erro) {
    return {
      success: false,
      erro: formatarErroDeRede(erro),
      isDefinitivo: false,
      isLimiteDeUso: false,
    };
  }
};

const buscarPageSpeedComRetentativas = async (
  params: URLSearchParams,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<{ data: PsiResponse; response: Response }> => {
  let ultimoErro: Error | null = null;

  for (let tentativa = 1; tentativa <= PAGESPEED_TENTATIVAS; tentativa += 1) {
    const resultado = await tentarBuscarPageSpeed(params, deps);

    if (resultado.success) {
      return { data: resultado.data, response: resultado.response };
    }

    ultimoErro = resultado.erro;

    if (resultado.isDefinitivo) {
      throw ultimoErro;
    }

    if (tentativa < PAGESPEED_TENTATIVAS) {
      await esperar(esperaDaTentativa(tentativa, resultado.isLimiteDeUso));
    }
  }

  throw ultimoErro ?? new Error('O Google não conseguiu analisar este endereço no momento.');
};

const mapearPageSpeedReport = (
  data: PsiResponse,
  strategy: 'mobile' | 'desktop',
): PageSpeedReport => {
  const audits = data.lighthouseResult?.audits ?? {};
  const categories = data.lighthouseResult?.categories ?? {};
  const numeric = (key: string): number | null => audits[key]?.numericValue ?? null;

  const pageExperience = data.loadingExperience;
  const hasPageData = (pageExperience?.metrics && Object.keys(pageExperience.metrics).length > 0) ?? false;
  const experience = hasPageData ? pageExperience : data.originLoadingExperience;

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
      serverResponseMs: numeric('server-response-time'),
      totalBytes: numeric('total-byte-weight'),
    },
    field: {
      available: Boolean(experience?.metrics && Object.keys(experience.metrics).length > 0),
      lcp: readField(experience, 'LARGEST_CONTENTFUL_PAINT_MS'),
      cls: readField(experience, 'CUMULATIVE_LAYOUT_SHIFT_SCORE'),
      inp: readField(experience, 'INTERACTION_TO_NEXT_PAINT'),
      origin: !hasPageData,
    },
    screenshot: pickScreenshot(data),
    fetchedAt: new Date().toISOString(),
  };
};

export const fetchPageSpeed = async (
  domain: string,
  strategy: 'mobile' | 'desktop' = 'mobile',
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<PageSpeedReport> => {
  const params = new URLSearchParams({ domain: `https://${domain}`, strategy });
  const { data } = await buscarPageSpeedComRetentativas(params, deps);
  return mapearPageSpeedReport(data, strategy);
};
