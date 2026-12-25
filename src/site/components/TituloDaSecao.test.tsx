// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { Briefing } from '../../lib/message';
import type { AuditResult, PageSpeedReport } from '../../lib/types';
import { tituloDaSecao, type IdSecaoDaPagina } from '../secoesDaPagina';
import { AboutSection } from './AboutSection';
import { CompareSection } from './CompareSection';
import { CtaSection } from './CtaSection';
import { DomainSection } from './DomainSection';
import { FaqSection } from './FaqSection';
import { FindingsSection } from './FindingsSection';
import { GoogleSection } from './GoogleSection';
import { RequestSection } from './RequestSection';
import { ServicesSection } from './ServicesSection';
import { TermsSection } from './TermsSection';
import { WorkSection } from './WorkSection';

const briefingVazio: Briefing = {
  name: '',
  activity: '',
  need: '',
  currentSite: '',
  notes: '',
};

const pageSpeedExemplo: PageSpeedReport = {
  strategy: 'mobile',
  scores: { performance: 80, seo: 90, accessibility: 95, bestPractices: 90 },
  lab: {
    lcpMs: 1800,
    serverResponseMs: 120,
    totalBytes: 120000,
  },
  field: {
    available: false,
    origin: true,
    lcp: { p75: null },
    cls: { p75: null },
    inp: { p75: null },
  },
  screenshot: null,
  fetchedAt: '2026-11-15T00:00:00.000Z',
};

const resultadoExemplo: AuditResult = {
  domain: 'exemplo.com.br',
  dns: null,
  email: null,
  registration: null,
  content: null,
  pagespeed: pageSpeedExemplo,
  pagespeedError: null,
  contentError: null,
  verdict: { kind: 'scored', value: 100, label: 'Bem resolvido' },
  findings: [],
};

const casos: Array<[IdSecaoDaPagina, () => ReturnType<typeof render>]> = [
  [
    'comparacao',
    () =>
      render(
        <CompareSection
          mobile={pageSpeedExemplo}
          desktop={{ status: 'idle' }}
          result={resultadoExemplo}
        />,
      ),
  ],
  [
    'achados',
    () => render(<FindingsSection result={resultadoExemplo} grouped={[]} domain="exemplo.com.br" />),
  ],
  ['resolvo', () => render(<ServicesSection onQueroResolver={vi.fn()} />)],
  ['google', () => render(<GoogleSection domainToConsult="exemplo.com.br" />)],
  ['dominio', () => render(<DomainSection />)],
  ['condicoes', () => render(<TermsSection />)],
  ['sobre', () => render(<AboutSection />)],
  ['trabalhos', () => render(<WorkSection onAnalyze={vi.fn()} />)],
  [
    'atendimento',
    () => render(<RequestSection briefing={briefingVazio} onChange={vi.fn()} result={null} />),
  ],
  ['faq', () => render(<FaqSection />)],
  ['contato', () => render(<CtaSection result={null} domain="" />)],
];

describe('Título das seções da página', () => {
  test.each(casos)('seção "%s" abre pelo h2 da lista, sem rótulo acima', (id, renderizar) => {
    const { container } = renderizar();
    const h2 = container.querySelector('h2');

    expect(h2?.textContent).toBe(tituloDaSecao(id));
    expect(h2?.previousElementSibling).toBeNull();
  });

  test('FindingsSection fica sem subtítulo auxiliar sob o h2', () => {
    const { container } = render(
      <FindingsSection result={resultadoExemplo} grouped={[]} domain="exemplo.com.br" />,
    );

    expect(container.querySelector('h2')?.textContent).toBe('Achados da análise');
    expect(container.querySelector('.lp-h2-sub')).toBeNull();
  });
});
