import { buildFindings, verdictFor } from './findings';
import {
  fetchContent,
  fetchDns,
  fetchEmailAuth,
  fetchPageSpeed,
  fetchRegistration,
} from './sources';
import { avisoDeRedeSocial, isValidDomain, normalizeDomain } from './dominio';
import { plural } from './format';
import type { AuditResult, AuditStep, DnsReport, PageSpeedReport, StepId } from './types';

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
  strategy?: PageSpeedReport['strategy'];
  includePageSpeed?: boolean;
}

type Outcome<T> = { value: T; error: null } | { value: null; error: string };

const runStep = async <T,>(
  step: AuditStep,
  task: () => Promise<T>,
  describe: (value: T) => string,
  onStep: AuditOptions['onStep'],
): Promise<Outcome<T>> => {
  const started = Date.now();
  const { id, label, command } = step;
  const finish = (status: 'done' | 'failed', detail: string) =>
    onStep?.({ id, label, command, status, detail, durationMs: Date.now() - started });
  onStep?.({ id, label, command, status: 'running', detail: null, durationMs: null });

  try {
    const value = await task();
    finish('done', describe(value));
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

export const runAudit = async (
  rawInput: string,
  { onStep, strategy = 'mobile', includePageSpeed = true }: AuditOptions = {},
): Promise<AuditResult> => {
  const domain = normalizeDomain(rawInput);
  const avisoRedeSocial = avisoDeRedeSocial(rawInput);
  if (avisoRedeSocial) throw new Error(avisoRedeSocial);
  if (!isValidDomain(domain)) throw new Error('Endereço inválido. Use o formato exemplo.com.br');

  const startedAt = new Date().toISOString();
  const steps = stepsById(domain);
  const dns = (await runStep(steps.dns, () => fetchDns(domain), describeDns, onStep)).value;

  const [registration, email, content] = await Promise.all([
    runStep(
      steps.registro,
      () => fetchRegistration(domain),
      ({ found, registrar, expiresAt }) =>
        found
          ? `${registrar ?? 'registrador não informado'}${expiresAt ? ` · vence em ${new Date(expiresAt).toLocaleDateString('pt-BR')}` : ''}`
          : 'Domínio não consta como registrado.',
      onStep,
    ),
    dns &&
      runStep(
        steps.email,
        () => fetchEmailAuth(domain, dns),
        ({ hasMx, spf, dmarc, dmarcPolicy }) =>
          hasMx
            ? `SPF ${spf ? 'presente' : 'ausente'} · DMARC ${dmarc ? `p=${dmarcPolicy ?? '?'}` : 'ausente'}`
            : 'O domínio não recebe e-mails.',
        onStep,
      ),
    runStep(
      steps.conteudo,
      () => fetchContent(domain),
      ({ status, html }) =>
        `HTTP ${status}${html?.platform ? ` · ${html.platform}` : ''} · ${html?.wordCount ?? 0} palavras no HTML`,
      onStep,
    ),
  ]);

  if (!includePageSpeed) onStep?.({ ...steps.pagespeed, status: 'skipped', detail: null, durationMs: null });
  const pagespeed = includePageSpeed
    ? await runStep(
        steps.pagespeed,
        () => fetchPageSpeed(domain, strategy),
        ({ scores, field }) =>
          `desempenho ${scores.performance ?? '—'}/100 · SEO ${scores.seo ?? '—'}/100${field.available ? ' · com dados de usuários reais' : ' · sem amostra de campo'}`,
        onStep,
      )
    : null;

  const missing = [
    !dns && 'resolução de DNS',
    content.error && 'leitura do HTML, robots.txt e sitemap',
    pagespeed?.error && 'medição do Google (PageSpeed)',
  ].filter((item): item is string => Boolean(item));

  const measured = {
    domain,
    startedAt,
    finishedAt: new Date().toISOString(),
    dns,
    email: email?.value ?? null,
    registration: registration.value,
    content: content.value,
    pagespeed: pagespeed?.value ?? null,
    pagespeedError: pagespeed?.error ?? null,
    contentError: content.error,
  };
  const findings = buildFindings(measured);
  return { ...measured, findings, verdict: verdictFor(findings, missing) };
};
