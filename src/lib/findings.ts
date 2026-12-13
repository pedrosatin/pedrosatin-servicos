import type { Finding, Measurements, Severity, Verdict } from './types';
import { buildSecurityFindings } from './findings/security';
import { buildContentFindings } from './findings/content';
import { buildPerformanceFindings } from './findings/performance';
import { buildDomainFindings } from './findings/domain';

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2, good: 3 };
const PENALTY: Record<Severity, number> = { critical: 15, warning: 6, info: 1.5, good: 0 };

export const buildFindings = (result: Measurements): Finding[] =>
  [
    ...buildSecurityFindings(result),
    ...buildContentFindings(result),
    ...buildPerformanceFindings(result),
    ...buildDomainFindings(result),
  ].toSorted((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

const labelFor = (value: number): string => {
  if (value >= 85) return 'Bem resolvido';
  if (value >= 65) return 'Ajustes pontuais';
  return value >= 40 ? 'Precisa de atenção' : 'Situação crítica';
};

export const verdictFor = (findings: Finding[], missing: string[]): Verdict => {
  if (missing.length > 0) return { kind: 'incomplete', missing };
  const penalty = findings.reduce((total, { severity }) => total + PENALTY[severity], 0);
  const value = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  return { kind: 'scored', value, label: labelFor(value) };
};
