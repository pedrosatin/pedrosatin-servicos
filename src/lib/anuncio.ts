
import type { AuditResult, Verdict } from './types';
import type { AuditPhase } from './useAudit';

const minusculaInicial = (texto: string): string =>
  texto.charAt(0).toLowerCase() + texto.slice(1);

export const resumoDoVeredito = (verdict: Verdict): string =>
  verdict.kind === 'scored'
    ? `Nota ${verdict.value} de 100: ${minusculaInicial(verdict.label)}`
    : 'Sem nota: cobertura incompleta';

interface EstadoDoAnuncio {
  phase: AuditPhase;
  domain: string;
  result: AuditResult | null;
}

export const anuncioDaAuditoria = ({ phase, domain, result }: EstadoDoAnuncio): string => {
  if (phase === 'running') return `Análise de ${domain} iniciada.`;
  if (phase !== 'done' || !result) return '';

  const { verdict } = result;
  const concluida = `Análise de ${result.domain} concluída. ${resumoDoVeredito(verdict)}.`;
  return verdict.kind === 'scored' ? concluida : `${concluida} Não foi possível concluir ${verdict.missing.join(' e ')}.`;
};
