
import type { AuditReport as ContentReport } from '../../shared/report-types';

export interface DnsReport {
  resolves: boolean;
  a: string[];
  mx: string[];
  txt: string[];
  hosting: string | null;
}

export interface EmailAuthReport {
  hasMx: boolean;
  mxProvider: string | null;
  spf: string | null;
  dmarcDomain?: string;
  dmarc: string | null;
  dmarcPolicy: 'none' | 'quarantine' | 'reject' | null;
}

export interface DomainRegistration {
  found: boolean;
  registrar: string | null;
  registeredAt: string | null;
  expiresAt: string | null;
  daysToExpire: number | null;
  dnssec: boolean;
  source: 'registro.br' | 'rdap.org' | null;
}

interface FieldMetric {
  p75: number | null;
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
    serverResponseMs: number | null;
    totalBytes: number | null;
  };
  field: {
    available: boolean;
    lcp: FieldMetric;
    cls: FieldMetric;
    inp: FieldMetric;
    origin: boolean;
  };
  screenshot: string | null;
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
  | { status: 'pending' | 'running'; detail: null; durationMs: null }
  | { status: 'done' | 'failed'; detail: string; durationMs: number };

export type StepStatus = StepState['status'];

export type AuditStep = { id: StepId; label: string; command: string } & StepState;

export type Verdict =
  | { kind: 'scored'; value: number; label: string }
  | { kind: 'incomplete'; missing: string[] };

export interface Measurements {
  domain: string;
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
