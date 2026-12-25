import React from 'react';
import type { AuditResult, PageSpeedReport } from '../../lib/types';
import type { DesktopMeasurement } from '../useAnaliseDaLanding';
import { TituloDaSecao } from './TituloDaSecao';

const tone = (value: number | null): string =>
  value === null ? 'none' : value >= 90 ? 'good' : value >= 50 ? 'mid' : 'bad';

const SCORE_ROWS = [
  ['Desempenho', 'performance'],
  ['SEO', 'seo'],
  ['Acessibilidade', 'accessibility'],
  ['Boas práticas', 'bestPractices'],
] as const;

const seconds = (ms: number | null, fallback: string): string =>
  ms === null ? fallback : `${(ms / 1000).toFixed(1)} s`;

interface CompareSectionProps {
  mobile: PageSpeedReport;
  desktop: DesktopMeasurement;
  result: AuditResult | null;
}

export const CompareSection: React.FC<CompareSectionProps> = ({ mobile, desktop, result }) => (
  <section className="lp-compare">
    <div className="lp-wrap">
      <TituloDaSecao id="comparacao" />
      <p className="lp-h2-sub">
        A mesma página, medida pelo Google nas duas condições. A busca considera a medição do
        celular.
      </p>

      <div className="lp-compare-grid">
        <div className="lp-compare-head">
          <span />
          <span className="lp-compare-label mobile">Celular</span>
          <span className="lp-compare-label desktop">Computador</span>
        </div>
        {SCORE_ROWS.map(([label, key]) => {
          const m = mobile.scores[key];
          const d = desktop.status === 'done' ? desktop.report.scores[key] : null;
          return (
            <div key={label} className="lp-compare-row">
              <span className="lp-compare-metric">{label}</span>
              <span className={`lp-compare-value ${tone(m)}`}>{m ?? '—'}</span>
              <span className={`lp-compare-value ${tone(d)}`}>
                {desktop.status === 'loading' ? '…' : (d ?? '—')}
              </span>
            </div>
          );
        })}
      </div>

      <p className="lp-compare-note" hidden={desktop.status !== 'failed'}>
        A medição em computador não pôde ser feita agora. Os números do celular continuam
        válidos.
      </p>

      <div className="lp-metrics">
        <div className="lp-metric">
          <span className="lp-metric-label">Tempo até o conteúdo aparecer</span>
          <strong>
            {seconds(mobile.lab.lcpMs, '—')}
          </strong>
          <span className="lp-metric-hint">no aparelho simulado; o bom é abaixo de 2,5 s</span>
        </div>
        <div className="lp-metric">
          <span className="lp-metric-label">Resposta do servidor</span>
          <strong>
            {mobile.lab.serverResponseMs !== null
              ? `${Math.round(mobile.lab.serverResponseMs)} ms`
              : '—'}
          </strong>
          <span className="lp-metric-hint">antes de qualquer coisa ser desenhada na tela</span>
        </div>
        <div className="lp-metric">
          <span className="lp-metric-label">Visitantes reais</span>
          <strong>{seconds(mobile.field.lcp.p75, 'sem amostra')}</strong>
          <span className="lp-metric-hint">
            {mobile.field.available
              ? 'tempo máximo para 3 em cada 4 visitantes no Chrome'
              : 'o site ainda não tem tráfego suficiente para amostra'}
          </span>
        </div>
        <div className="lp-metric">
          <span className="lp-metric-label">Adaptação de tela</span>
          <strong>{result?.content?.html?.viewport ? 'configurada' : 'ausente'}</strong>
          <span className="lp-metric-hint">
            {result?.content?.html?.viewport
              ? 'a página diz ao navegador como se ajustar ao celular'
              : 'sem ela, o celular pode mostrar a página encolhida'}
          </span>
        </div>
      </div>
    </div>
  </section>
);
