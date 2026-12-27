import { buildFindings, verdictFor } from './findings';
import {
  fetchContent,
  fetchDns,
  fetchEmailAuth,
  fetchPageSpeed,
} from './sources';
import { fetchRegistration } from './registro';
import { AVISO_DE_FORMATO, avisoDeRedeSocial, isValidDomain, normalizeDomain } from './dominio';
import { plural } from './format';
import type { AuditResult, AuditStep, DnsReport, StepId } from './types';

const stepsById = (domain: string): Record<StepId, AuditStep> => {
  const step = (id: StepId, label: string, command: string): AuditStep => ({
    id, label, command, status: 'pending', detail: null, durationMs: null,
  });
  return {
    dns: step('dns', 'Resolvendo DNS', `dig ${domain} A NS MX TXT`),
    registro: step('registro', 'Consultando registro do domínio', `rdap ${domain}`),
    email: step('email', 'Verificando SPF e DMARC', `dig _dmarc.${domain} TXT`),
    conteudo: step('conteudo', 'Analisando HTML, robots.txt e sitemap', `audit --html --robots --sitemap https://${domain}`),
    pagespeed: step('pagespeed', 'Medindo com o PageSpeed Insights do Google', `pagespeed --strategy=mobile https://${domain}`),
  };
};

export const createSteps = (domain: string): AuditStep[] => Object.values(stepsById(domain));

export interface AuditOptions {
  onStep?: (step: AuditStep) => void;
}

type Outcome<T> = { value: T; error: null } | { value: null; error: string };

const runStep = async <T,>(
  step: AuditStep,
  task: () => Promise<T>,
  describe: (value: T) => string | { command: string; detail: string },
  onStep: AuditOptions['onStep'],
): Promise<Outcome<T>> => {
  const started = Date.now();
  const { id, label, command } = step;
  const finish = (status: 'done' | 'failed', detail: string, finalCommand = command) =>
    onStep?.({ id, label, command: finalCommand, status, detail, durationMs: Date.now() - started });
  onStep?.({ id, label, command, status: 'running', detail: null, durationMs: null });

  try {
    const value = await task();
    const info = describe(value);
    if (typeof info === 'string') finish('done', info);
    else finish('done', info.detail, info.command);
    return { value, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha inesperada.';
    finish('failed', message);
    return { value: null, error: message };
  }
};

const describeDns = ({ resolves, a, mx, hosting }: DnsReport): string => {
  if (!resolves) return 'O domínio não resolve para nenhum endereço IP.';
  const registros = `${a.length} ${plural(a.length, 'registro A', 'registros A')}`;
  return `${registros}${hosting ? ` · ${hosting}` : ''}${mx.length ? ` · ${mx.length} MX` : ' · sem MX'}`;
};

const describeRegistration = ({
  found,
  registrar,
  expiresAt,
}: Awaited<ReturnType<typeof fetchRegistration>>): string => {
  if (!found) return 'Domínio não consta como registrado.';
  const expiry = expiresAt ? ` · vence em ${new Date(expiresAt).toLocaleDateString('pt-BR')}` : '';
  return `${registrar ?? 'registrador não informado'}${expiry}`;
};

const describeEmailAuth = ({
  hasMx,
  spf,
  dmarc,
  dmarcPolicy,
}: Awaited<ReturnType<typeof fetchEmailAuth>>): string => {
  if (!hasMx) return 'O domínio não recebe e-mails.';
  const spfLabel = spf ? 'presente' : 'ausente';
  const dmarcLabel = dmarc ? `p=${dmarcPolicy ?? '?'}` : 'ausente';
  return `SPF ${spfLabel} · DMARC ${dmarcLabel}`;
};

const describeContent = ({
  status,
  html,
}: Awaited<ReturnType<typeof fetchContent>>): string => {
  const platform = html?.platform ? ` · ${html.platform}` : '';
  return `HTTP ${status}${platform} · ${html?.wordCount ?? 0} palavras no HTML`;
};

const describePageSpeed = ({
  scores,
  field,
}: Awaited<ReturnType<typeof fetchPageSpeed>>): string => {
  const fieldNote = field.available ? ' · com dados de usuários reais' : ' · sem amostra de campo';
  return `desempenho ${scores.performance ?? '—'}/100 · SEO ${scores.seo ?? '—'}/100${fieldNote}`;
};

const listMissingSources = (
  dns: DnsReport | null,
  temHtml: boolean,
  pagespeedError: string | null,
): string[] =>
  [
    !dns && 'resolução de DNS',
    !temHtml && 'leitura do HTML, robots.txt e sitemap',
    pagespeedError && 'medição do Google (PageSpeed)',
  ].filter((item): item is string => Boolean(item));

export const runAudit = async (
  rawInput: string,
  { onStep }: AuditOptions = {},
): Promise<AuditResult> => {
  const domain = normalizeDomain(rawInput);
  const avisoRedeSocial = avisoDeRedeSocial(rawInput);
  if (avisoRedeSocial) throw new Error(avisoRedeSocial);
  if (!isValidDomain(domain)) throw new Error(AVISO_DE_FORMATO);

  const steps = stepsById(domain);
  const dns = (await runStep(steps.dns, () => fetchDns(domain), describeDns, onStep)).value;

  const [registration, email, content, pagespeed] = await Promise.all([
    runStep(steps.registro, () => fetchRegistration(domain), describeRegistration, onStep),
    dns && runStep(
      steps.email, () => fetchEmailAuth(domain, dns),
      (report) => ({
        detail: describeEmailAuth(report),
        command: `dig _dmarc.${report.dmarcDomain ?? domain} TXT`,
      }),
      onStep,
    ),
    runStep(steps.conteudo, () => fetchContent(domain), describeContent, onStep),
    runStep(steps.pagespeed, () => fetchPageSpeed(domain, 'mobile'), describePageSpeed, onStep),
  ]);

  const missing = listMissingSources(dns, Boolean(content.value?.html), pagespeed.error);
  const measured = {
    domain,
    dns,
    email: email?.value ?? null,
    registration: registration.value,
    content: content.value,
    pagespeed: pagespeed.value,
    pagespeedError: pagespeed.error,
    contentError: content.error,
  };
  const findings = buildFindings(measured);
  return { ...measured, findings, verdict: verdictFor(findings, missing) };
};
