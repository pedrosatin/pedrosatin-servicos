import type { AuditOptions } from '../lib/audit';
import type { AuditResult, PageSpeedReport } from '../lib/types';
import { DADOS_DE_DEV, estadoDosDados } from './dadosDeDev';

export { createSteps } from '../lib/audit';

const dadosAtuais = () => DADOS_DE_DEV[estadoDosDados(window.location.search)]();

export const runAudit = async (_input: string, { onStep }: AuditOptions = {}): Promise<AuditResult> => {
  const { result, steps } = dadosAtuais();
  for (const step of steps) onStep?.(step);
  return result;
};

export const fetchPageSpeed = async (
  _domain: string,
  strategy: PageSpeedReport['strategy'] = 'mobile',
): Promise<PageSpeedReport> => {
  const { result, desktop } = dadosAtuais();
  const report = strategy === 'desktop' ? desktop : result.pagespeed;
  if (!report) throw new Error('PageSpeed indisponível nos dados de dev.');
  return report;
};
