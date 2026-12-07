
import { buildWhatsAppUrl } from './config';
import { normalizeDomain } from './dominio';
import type { AuditResult } from './types';

const mainProblems = ({ findings }: AuditResult): string[] =>
  findings
    .filter(({ severity }) => severity === 'critical' || severity === 'warning')
    .slice(0, 3)
    .map(({ title }, index) => `${index + 1}. ${title}`);

export const contatoWhatsAppUrl = (): string =>
  buildWhatsAppUrl('Olá Pedro, vim pela sua página de serviços.');

export const auditWhatsAppUrl = (result: AuditResult | null, domain?: string): string => {
  if (!result) {
    const target = domain ? ` sobre o projeto ${domain}` : '';
    return buildWhatsAppUrl(
      `Olá Pedro, vim pela sua página de serviços e gostaria de conversar sobre meu projeto${target}.`,
    );
  }

  const { verdict } = result;
  const problems = mainProblems(result);
  const lines = [
    `Olá Pedro, analisei o projeto ${result.domain} na sua página.`,
    verdict.kind === 'scored' ? `Resultado da análise: ${verdict.value}/100 (${verdict.label}).` : '',
    problems.length > 0 ? `Principais pontos encontrados:` : '',
    ...problems,
    '',
    'Gostaria de entender como podemos resolver e colocar em produção.',
  ].filter(Boolean);

  return buildWhatsAppUrl(lines.join('\n'));
};

export const semSiteWhatsAppUrl = (): string =>
  buildWhatsAppUrl(
    'Olá Pedro, vim pela sua página de serviços. Ainda não tenho site, só perfil em rede social, e quero conversar sobre criar um.',
  );

export interface Briefing {
  name: string;
  activity: string;
  need: string;
  currentSite: string;
  notes: string;
}

export const briefingWhatsAppUrl = (briefing: Briefing, result: AuditResult | null): string => {
  const lines: string[] = ['Olá Pedro, vim pela sua página de serviços web.'];

  if (briefing.name.trim()) lines.push(`Meu nome é ${briefing.name.trim()}.`);
  if (briefing.activity.trim()) lines.push(`Projeto / Atividade: ${briefing.activity.trim()}.`);
  if (briefing.need.trim()) lines.push(`Necessidade: ${briefing.need.trim()}.`);

  const site = briefing.currentSite.trim();
  if (site) lines.push(`Link / Site atual: ${site}`);

  if (result && result.domain === normalizeDomain(site)) {
    if (result.verdict.kind === 'scored') lines.push(`Resultado do diagnóstico: ${result.verdict.value}/100.`);
    const problems = mainProblems(result);
    if (problems.length > 0) lines.push('Pontos encontrados na análise:', ...problems);
  }

  if (briefing.notes.trim()) lines.push(`Detalhes (ferramenta, erros, integrações): ${briefing.notes.trim()}`);

  lines.push('', 'Podemos conversar sobre o levantamento técnico e o orçamento?');
  return buildWhatsAppUrl(lines.join('\n'));
};
