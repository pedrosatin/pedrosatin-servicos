import React, { Suspense, lazy, useMemo } from 'react';
import { dadosDeDev } from '../lib/fonteDaAuditoria';
import { buildStructuredData } from '../lib/structuredData';
import './LandingPage.css';
import { CompareSection, FindingsSection } from './deferredSections';
import { LazySection } from './components/LazySection';
import { AboutSection } from './components/AboutSection';
import { CtaSection } from './components/CtaSection';
import { DomainSection } from './components/DomainSection';
import { FaqSection } from './components/FaqSection';
import { Footer } from './components/Footer';
import { GoogleSection } from './components/GoogleSection';
import { HeroAnalysisSection } from './components/HeroAnalysisSection';
import { RequestSection } from './components/RequestSection';
import { ServicesSection } from './components/ServicesSection';
import { SiteHeader } from './components/SiteHeader';
import { TermsSection } from './components/TermsSection';
import { WorkSection } from './components/WorkSection';
import { secoesVisiveis } from './secoesDaPagina';
import { useAnaliseDaLanding } from './useAnaliseDaLanding';
import { useBriefing } from './useBriefing';
import { useHoraDoAparelho } from './useHoraDoAparelho';

const SeletorDeDados = import.meta.env.DEV ? lazy(() => import('../dev/SeletorDeDados')) : null;

const CompareSectionFallback: React.FC = () => (
  <section className="lp-compare lp-section-fallback" aria-busy="true" aria-label="Carregando comparação">
    <div className="lp-wrap">
      <div className="lp-skel-heading" />
      <div className="lp-skel-sub" />
      <div className="lp-compare-grid lp-skel-compare-grid" />
      <div className="lp-metrics">
        <div className="lp-metric lp-skel-metric" />
        <div className="lp-metric lp-skel-metric" />
        <div className="lp-metric lp-skel-metric" />
        <div className="lp-metric lp-skel-metric" />
      </div>
    </div>
  </section>
);

const FindingsSectionFallback: React.FC = () => (
  <section className="lp-findings lp-section-fallback" aria-busy="true" aria-label="Carregando achados">
    <div className="lp-wrap">
      <div className="lp-skel-heading" />
      <div className="lp-groups">
        <div className="lp-skel-group" />
        <div className="lp-skel-group" />
      </div>
    </div>
  </section>
);

export const LandingPage: React.FC = () => {
  const analise = useAnaliseDaLanding();
  const [briefing, setBriefing, escolherNecessidade] = useBriefing(analise.result?.domain);
  const deviceTime = useHoraDoAparelho(analise.mobile?.fetchedAt);
  const visiveis = useMemo(
    () => secoesVisiveis({ temComparacao: Boolean(analise.mobile), temAchados: Boolean(analise.result) }),
    [analise.mobile, analise.result],
  );
  const rodapeAlternado = (1 + visiveis.length) % 2 === 1;

  return (
    <div className="lp">
      <a className="lp-skip" href="#analise" onClick={analise.pularParaAnalise}>
        Pular para a análise
      </a>

      <SiteHeader phase={analise.phase} result={analise.result} domain={analise.domain} />

      <main className="lp-main">
        <HeroAnalysisSection
          phase={analise.phase}
          steps={analise.steps}
          result={analise.result}
          error={analise.error}
          avisoRedeSocial={analise.avisoRedeSocial}
          avisoFormato={analise.avisoFormato}
          domain={analise.domain}
          input={analise.input}
          onInputChange={analise.setInput}
          onSubmit={analise.submit}
          onAnalyze={analise.runFor}
          inputRef={analise.inputRef}
          logRef={analise.logRef}
          mobile={analise.mobile}
          deviceTime={deviceTime}
          counts={analise.counts}
        />

        {analise.mobile && (
          <LazySection fallback={<CompareSectionFallback />}>
            <CompareSection mobile={analise.mobile} desktop={analise.desktop} result={analise.result} />
          </LazySection>
        )}

        {analise.result && (
          <LazySection fallback={<FindingsSectionFallback />}>
            <FindingsSection result={analise.result} grouped={analise.grouped} domain={analise.domain} />
          </LazySection>
        )}

        <ServicesSection onQueroResolver={escolherNecessidade} />
        <GoogleSection domainToConsult={analise.result?.domain ?? analise.domain ?? 'pedrosatin.com'} />
        <DomainSection domain={analise.result?.domain} registration={analise.result?.registration ?? null} />
        <TermsSection />
        <AboutSection />
        <WorkSection onAnalyze={analise.runFor} />
        <RequestSection briefing={briefing} onChange={setBriefing} result={analise.result} />
        <FaqSection />
        <CtaSection result={analise.result} domain={analise.domain} />
      </main>

      <Footer fundoAlternado={rodapeAlternado} />

      {SeletorDeDados && dadosDeDev() !== null && (
        <Suspense fallback={null}>
          <SeletorDeDados onAnalisar={analise.runFor} />
        </Suspense>
      )}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: buildStructuredData().replace(/</g, '\\u003c') }}
      />
    </div>
  );
};
