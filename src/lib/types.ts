
import type { AuditReport as ContentReport } from '../../shared/report-types';

export interface DnsReport {
  domain: string;
  resolves: boolean;
  a: string[];
  aaaa: string[];
  ns: string[];
  mx: string[];
  txt: string[];
  cname: string[];
  hosting: string | null;
  dnsProvider: string | null;
}

export interface EmailAuthReport {
  hasMx: boolean;
  mxProvider: string | null;
  spf: string | null;
  dmarc: string | null;
  dmarcPolicy: 'none' | 'quarantine' | 'reject' | null;
}

export interface DomainRegistration {
  found: boolean;
  domain: string;
  registrar: string | null;
  registeredAt: string | null;
  expiresAt: string | null;
  changedAt: string | null;
  daysToExpire: number | null;
  status: string[];
  nameservers: string[];
  dnssec: boolean;
  source: 'registro.br' | 'rdap.org' | null;
}

interface FieldMetric {
  p75: number | null;
  category: 'FAST' | 'AVERAGE' | 'SLOW' | null;
}

export interface PageSpeedReport {
  strategy: 'mobile' | 'desktop';
  scores: {
    performance: number | null;
    seo: number | null;
    accessibility: number | null;
    bestPractices: number | null;
  };
  lab: {
    lcpMs: number | null;
    fcpMs: number | null;
    cls: number | null;
    tbtMs: number | null;
    speedIndexMs: number | null;
    serverResponseMs: number | null;
    totalBytes: number | null;
  };
  field: {
    available: boolean;
    overall: 'FAST' | 'AVERAGE' | 'SLOW' | null;
    lcp: FieldMetric;
    cls: FieldMetric;
    inp: FieldMetric;
    origin: boolean;
  };
  screenshot: string | null;
  screenshotSize: { width: number; height: number } | null;
  opportunities: { title: string; savingsMs: number }[];
  fetchedAt: string;
}

export type { HtmlReport } from '../../shared/report-types';
export type { AuditReport as ContentReport } from '../../shared/report-types';

export type Severity = 'critical' | 'warning' | 'good' | 'info';

type FindingArea = 'indexacao' | 'desempenho' | 'mobile' | 'seguranca' | 'dominio' | 'conteudo';

export interface Finding {
  id: string;
  area: FindingArea;
  severity: Severity;
  title: string;
  evidence: string;
  action: string;
}

export type StepId = 'dns' | 'registro' | 'email' | 'conteudo' | 'pagespeed';

export type StepState =
  | { status: 'pending' | 'running' | 'skipped'; detail: null; durationMs: null }
  | { status: 'done' | 'failed'; detail: string; durationMs: number };

export type StepStatus = StepState['status'];

export type AuditStep = { id: StepId; label: string; command: string } & StepState;

export type Verdict =
  | { kind: 'scored'; value: number; label: string }
  | { kind: 'incomplete'; missing: string[] };

export interface Measurements {
  domain: string;
  startedAt: string;
  finishedAt: string;
  dns: DnsReport | null;
  email: EmailAuthReport | null;
  registration: DomainRegistration | null;
  content: ContentReport | null;
  pagespeed: PageSpeedReport | null;
  pagespeedError: string | null;
  contentError: string | null;
}

export interface AuditResult extends Measurements {
  findings: Finding[];
  verdict: Verdict;
}
