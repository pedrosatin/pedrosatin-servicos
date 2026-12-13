import type { Measurements, Finding, PageSpeedReport, Severity } from '../types';
import { formatMs, formatBytes } from '../format';
import { isFinding } from './isFinding';

const NO_FIELD_DATA_FINDING: Finding = {
  id: 'sem-dados-campo',
  area: 'desempenho',
  severity: 'info',
  title: 'Sem histórico de usuários reais no Google',
  evidence: 'O relatório CrUX não tem amostra suficiente para este domínio.',
  action:
    'Acontece com sites de baixo tráfego. Indica também que o site recebe poucas visitas vindas da busca.',
};

const lcpSeverity = (p75: number): Severity => {
  if (p75 > 4000) return 'critical';
  return p75 > 2500 ? 'warning' : 'good';
};

const fieldLcpFinding = (p75: number, origin: boolean): Finding => {
  const severity = lcpSeverity(p75);
  const good = severity === 'good';
  const scope = origin ? ' (dados de todo o domínio)' : '';
  return {
    id: 'lcp-campo',
    area: 'desempenho',
    severity,
    title: good
      ? 'Tempo de carregamento aprovado pelo Google'
      : 'Visitantes reais esperam demais pelo conteúdo principal',
    evidence: `${formatMs(p75)} no percentil 75 de usuários reais do Chrome${scope}. O limite do Google é ${formatMs(2500)}.`,
    action: good
      ? 'Nada a fazer neste ponto.'
      : 'Esta é a métrica que o Google usa como critério de classificação, medida em quem realmente acessa o site — não em simulação.',
  };
};

const checkFieldLcp = (pagespeed: PageSpeedReport): Finding | null => {
  const { field } = pagespeed;
  if (!field.available) return NO_FIELD_DATA_FINDING;
  return field.lcp.p75 === null ? null : fieldLcpFinding(field.lcp.p75, field.origin);
};

const checkFieldCls = (pagespeed: PageSpeedReport): Finding | null => {
  const { field } = pagespeed;
  if (!(field.available && field.cls.p75 !== null && field.cls.p75 > 0.1)) return null;
  return {
    id: 'cls-campo',
    area: 'desempenho',
    severity: field.cls.p75 > 0.25 ? 'critical' : 'warning',
    title: 'O layout se desloca durante o carregamento',
    evidence: `Índice de instabilidade visual de ${field.cls.p75.toFixed(2)} em usuários reais; o aceitável é até 0,10.`,
    action: 'É o efeito de a página "pular" e o visitante clicar sem querer no lugar errado.',
  };
};

const checkFieldInp = (pagespeed: PageSpeedReport): Finding | null => {
  const { field } = pagespeed;
  if (!(field.available && field.inp.p75 !== null && field.inp.p75 > 200)) return null;
  return {
    id: 'inp-campo',
    area: 'desempenho',
    severity: field.inp.p75 > 500 ? 'critical' : 'warning',
    title: 'O site demora a responder aos toques',
    evidence: `${formatMs(field.inp.p75)} entre o toque e a resposta visual; o limite do Google é 200 ms.`,
    action: 'A sensação é de travamento, principalmente em celulares mais simples.',
  };
};

const checkPerformanceScore = (pagespeed: PageSpeedReport): Finding | null => {
  const { lab, scores } = pagespeed;
  if (!(scores.performance !== null)) return null;
  return {
    id: 'score-performance',
    area: 'desempenho',
    severity: scores.performance < 50 ? 'critical' : scores.performance < 90 ? 'warning' : 'good',
    title: `Nota ${scores.performance}/100 em desempenho (${pagespeed.strategy === 'mobile' ? 'celular' : 'computador'})`,
    evidence: `Medição do Lighthouse: maior elemento em ${formatMs(lab.lcpMs)}, resposta do servidor em ${formatMs(lab.serverResponseMs)}.`,
    action:
      scores.performance < 90
        ? 'Esta é a mesma nota que qualquer pessoa vê ao consultar o PageSpeed Insights do Google para o seu endereço.'
        : 'Nada a fazer neste ponto.',
  };
};

const checkSeoScore = (pagespeed: PageSpeedReport): Finding | null => {
  const { scores } = pagespeed;
  if (!(scores.seo !== null && scores.seo < 90)) return null;
  return {
    id: 'score-seo',
    area: 'indexacao',
    severity: scores.seo < 70 ? 'warning' : 'info',
    title: `Nota ${scores.seo}/100 nas verificações de SEO do Google`,
    evidence: 'Avaliação automática do Lighthouse sobre a estrutura da página.',
    action: 'Cobre itens básicos de rastreamento que costumam ser rápidos de corrigir.',
  };
};

const checkAccessibilityScore = (pagespeed: PageSpeedReport): Finding | null => {
  const { scores } = pagespeed;
  if (!(scores.accessibility !== null && scores.accessibility < 90)) return null;
  return {
    id: 'score-acessibilidade',
    area: 'conteudo',
    severity: scores.accessibility < 70 ? 'warning' : 'info',
    title: `Nota ${scores.accessibility}/100 em acessibilidade`,
    evidence: 'Contraste de cores, rótulos de formulário e navegação por teclado avaliados pelo Lighthouse.',
    action:
      'Além da questão de inclusão, esses itens afetam a leitura do site por qualquer pessoa em tela pequena e sob sol forte.',
  };
};

const checkPageWeight = (pagespeed: PageSpeedReport): Finding | null => {
  const { lab } = pagespeed;
  if (!(lab.totalBytes !== null && lab.totalBytes > 2_000_000)) return null;
  return {
    id: 'peso-total',
    area: 'desempenho',
    severity: 'warning',
    title: 'A página pesa mais que o razoável para dados móveis',
    evidence: `${formatBytes(lab.totalBytes)} baixados em um único acesso.`,
    action: 'Em 4G instável isso significa vários segundos de tela em branco.',
  };
};

export const buildPerformanceFindings = ({ pagespeed }: Measurements): Finding[] =>
  pagespeed
    ? [checkFieldLcp, checkFieldCls, checkFieldInp, checkPerformanceScore, checkSeoScore, checkAccessibilityScore, checkPageWeight]
        .map((check) => check(pagespeed))
        .filter(isFinding)
    : [];
