import { countWhatsAppClick } from '../../lib/analytics';
import React from 'react';
import { rotuloDaContagem } from '../../lib/achados';
import { CASE_STUDIES, CONTACT, PROFILE } from '../../lib/config';
import { auditWhatsAppUrl, semSiteWhatsAppUrl } from '../../lib/message';
import { googleIndexUrl } from '../../lib/dominio';
import type { AuditResult, AuditStep, PageSpeedReport, Severity } from '../../lib/types';
import type { AuditPhase } from '../../lib/useAudit';
import { AnuncioDaAuditoria } from './AnuncioDaAuditoria';
import { DeviceStatusBar } from './DeviceStatusBar';
import { ID_AVISO_DOMINIO, ID_CAMPO_DOMINIO } from '../fieldIds';
import { ID_RESULTADO, ResumoDoTerminal } from './ResumoDoTerminal';
import { StatusGlyph } from './StatusGlyph';
import { TempoDaEtapa } from './TempoDaEtapa';

const SCREENSHOT_PREFIXES = ['data:image/jpeg', 'data:image/webp'];
const comScreenshot = (mobile: PageSpeedReport | null): mobile is PageSpeedReport & { screenshot: string } =>
  typeof mobile?.screenshot === 'string' &&
  SCREENSHOT_PREFIXES.some((prefix) => mobile.screenshot?.startsWith(prefix));

type SeverityCounts = Record<Severity, number>;

const ROTULO_DA_FASE: Record<AuditPhase, string> = {
  idle: 'pronta',
  running: 'em andamento',
  done: 'concluída',
  error: 'interrompida',
};

const ORDEM_DAS_CONTAGENS: Severity[] = ['critical', 'warning', 'info', 'good'];

const TelaDoAparelho: React.FC<{ phase: AuditPhase; mobile: PageSpeedReport | null; domain: string | undefined }> = ({
  phase,
  mobile,
  domain,
}) => {
  if (comScreenshot(mobile)) {
    return <img className="lp-entrada-captura" src={mobile.screenshot} alt={`Como ${domain} aparece em um celular`} />;
  }
  if (phase === 'running') {
    return (
      <div className="lp-device-loading">
        <span />
        <span />
        <span />
      </div>
    );
  }
  return (
    <div className="lp-device-idle">
      <p>A captura do seu site aparece aqui</p>
      <span>gerada pelo Google num celular simulado</span>
    </div>
  );
};

const HeroIntro: React.FC = () => (
  <div className="lp-hero-top">
    <div className="lp-hero-intro">
      <p className="lp-eyebrow">Engenharia web para projetos de IA</p>
      <h1 className="lp-title">
        Você criou no Cursor, Lovable ou v0.
        <span className="lp-title-dim"> Eu coloco em produção.</span>
      </h1>
      <p className="lp-lede">
        Também crio sites para clínicas, lojas e escritórios que ainda não têm site ou precisam refazer ou corrigir um site antigo.
      </p>
      <p className="lp-lede">
        Coloco no ar com endereço próprio, ligo o banco de dados, corrijo o que quebrou e deixo rápido no celular. Sem mensalidade, código 100% seu. Já tem o link do site ou do protótipo? Veja abaixo como ele está.
      </p>
    </div>

    <a
      className="lp-hero-photo"
      href={PROFILE.linkedin}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${CONTACT.name} — ${PROFILE.role}, ver perfil no LinkedIn`}
    >
      <span className="lp-hero-photo-frame">
        <picture>
          <source media="(max-width: 56.25em)" srcSet={`${PROFILE.photoSquareSmall} 168w, ${PROFILE.photoSquare} 300w`} sizes="96px" />
          <img
            src={PROFILE.photoSmall}
            srcSet={`${PROFILE.photoSmall} 298w, ${PROFILE.photo} 400w`}
            sizes="298px"
            alt={PROFILE.photoAlt}
            width={600}
            height={750}
            loading="eager"
          />
        </picture>
      </span>
      <span className="lp-hero-photo-tag">
        <span className="lp-hero-photo-name">{CONTACT.name}</span>
        <span className="lp-hero-photo-role">{PROFILE.role}</span>
        <span className="lp-hero-photo-link">ver perfil no LinkedIn</span>
      </span>
    </a>
  </div>
);

interface AnalysisTerminalProps {
  phase: AuditPhase;
  steps: AuditStep[];
  result: AuditResult | null;
  error: string | null;
  avisoRedeSocial: string | null;
  avisoFormato: string | null;
  domain: string;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  onAnalyze: (domain: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  logRef: React.RefObject<HTMLDivElement | null>;
}

const TerminalOutput: React.FC<{
  phase: AuditPhase;
  steps: AuditStep[];
  onAnalyze: (domain: string) => void;
  logRef: React.RefObject<HTMLDivElement | null>;
}> = ({ phase, steps, onAnalyze, logRef }) => (
  <div className="lp-terminal-output" ref={logRef}>
    {phase === 'idle' && steps.length === 0 && (
      <div className="lp-hint">
        <p>Cole o endereço do seu site, mesmo que seja um link temporário, ou teste com um destes:</p>
        <div className="lp-presets">
          {CASE_STUDIES.map((item) => (
            <button key={item.domain} type="button" onClick={() => onAnalyze(item.domain)}>
              {item.domain}
            </button>
          ))}
        </div>
      </div>
    )}

    {steps.length > 0 && (
      <ul className="lp-log">
        {steps.map((step) => (
          <li key={step.id} className={`lp-log-line ${step.status}`}>
            <div className="lp-log-head">
              <StatusGlyph status={step.status} />
              <code>{step.command}</code>
              <TempoDaEtapa status={step.status} durationMs={step.durationMs} />
            </div>
            <div className="lp-log-detail">{step.detail}</div>
          </li>
        ))}
      </ul>
    )}
  </div>
);

const AvisoDoTerminal: React.FC<{ avisoRedeSocial: string | null; mensagem: string | null }> = ({
  avisoRedeSocial,
  mensagem,
}) => (
  <p id={ID_AVISO_DOMINIO} className="lp-error" role="alert">
    {avisoRedeSocial ? (
      <>
        {avisoRedeSocial} Ainda não tem site?{' '}
        <a href={semSiteWhatsAppUrl()} target="_blank" rel="noopener noreferrer">
          Fale comigo no WhatsApp
        </a>
        .
      </>
    ) : (
      mensagem
    )}
  </p>
);

const AnalysisTerminal: React.FC<AnalysisTerminalProps> = ({
  phase,
  steps,
  result,
  error,
  avisoRedeSocial,
  avisoFormato,
  domain,
  input,
  onInputChange,
  onSubmit,
  onAnalyze,
  inputRef,
  logRef,
}) => {
  const enderecoRecusado = Boolean(avisoRedeSocial ?? avisoFormato);
  return (
    <div className="lp-terminal">
      <div className="lp-terminal-bar">
        <div className="lp-terminal-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <span className="lp-terminal-title" title={domain || undefined}>
          análise{domain ? `: ${domain}` : ''}
        </span>
        <span className="lp-terminal-meta">{enderecoRecusado ? 'confira o endereço' : ROTULO_DA_FASE[phase]}</span>
      </div>

      <div className="lp-terminal-body">
        <form className="lp-prompt" onSubmit={onSubmit}>
          <span className="lp-prompt-sign">$</span>
          <span className="lp-prompt-cmd">analisar</span>
          <input
            ref={inputRef}
            id={ID_CAMPO_DOMINIO}
            className="lp-prompt-input"
            name="dominio"
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            placeholder="seusite.com.br"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="go"
            disabled={phase === 'running'}
            aria-label="Endereço do site a analisar"
            aria-invalid={enderecoRecusado || undefined}
            aria-describedby={enderecoRecusado ? ID_AVISO_DOMINIO : undefined}
          />
          <button type="submit" className="lp-prompt-run" disabled={phase === 'running' || !input.trim()}>
            <span hidden={phase === 'running'}>analisar</span>
            <span hidden={phase !== 'running'}>analisando</span>
          </button>
        </form>

        <AvisoDoTerminal avisoRedeSocial={avisoRedeSocial} mensagem={avisoFormato ?? error} />

        <TerminalOutput phase={phase} steps={steps} onAnalyze={onAnalyze} logRef={logRef} />

        {phase === 'running' && (
          <p className="lp-waiting">
            A medição do Google costuma levar de 15 a 40 segundos. Ela abre o site em um
            aparelho simulado e consulta o histórico de visitantes reais.
          </p>
        )}

        <ResumoDoTerminal phase={phase} result={result} />
      </div>
    </div>
  );
};

const DevicePreview: React.FC<{
  phase: AuditPhase;
  mobile: PageSpeedReport | null;
  result: AuditResult | null;
  deviceTime: string;
}> = ({ phase, mobile, result, deviceTime }) => (
  <div className="lp-device-col">
    <div className="lp-device">
      <DeviceStatusBar time={deviceTime} />
      <div className="lp-device-screen">
        <TelaDoAparelho phase={phase} mobile={mobile} domain={result?.domain} />
      </div>
    </div>
    <p className="lp-device-caption">
      {result ? (
        <>
          {result.domain}
          {mobile && <> · {new Date(mobile.fetchedAt).toLocaleTimeString('pt-BR')}</>}
        </>
      ) : (
        'É esta a versão que o Google usa para posicionar o site'
      )}
    </p>
  </div>
);

const VerdictBanner: React.FC<{
  result: AuditResult;
  counts: SeverityCounts;
  domain: string;
}> = ({ result, counts, domain }) => (
  <div
    className={`lp-verdict lp-entrada-veredito ${result.verdict.kind === 'scored' ? '' : 'no-score'}`}
    id={ID_RESULTADO}
    tabIndex={-1}
  >
    {result.verdict.kind === 'scored' && (
      <div className="lp-verdict-score">
        <span className="lp-verdict-value">{result.verdict.value}</span>
        <span className="lp-verdict-max">/100</span>
        <span className="lp-verdict-label">{result.verdict.label}</span>
      </div>
    )}
    <div className="lp-verdict-counts">
      {ORDEM_DAS_CONTAGENS.map((severidade) => (
        <div key={severidade} className={`lp-count ${severidade}`}>
          <strong>{counts[severidade]}</strong>
          <span>{rotuloDaContagem(severidade, counts[severidade])}</span>
        </div>
      ))}
    </div>
    <div className="lp-verdict-actions">
      <a
        className="lp-btn lp-btn-solid"
        href={auditWhatsAppUrl(result, domain)}
        onClick={() => { countWhatsAppClick('whatsapp_result_click'); }}
        target="_blank"
        rel="noopener noreferrer"
      >
        Enviar diagnóstico no WhatsApp
      </a>
      <a
        className="lp-btn lp-btn-ghost"
        href={googleIndexUrl(result.domain)}
        target="_blank"
        rel="noopener noreferrer"
      >
        Ver no Google
      </a>
    </div>
  </div>
);

interface HeroAnalysisSectionProps {
  phase: AuditPhase;
  steps: AuditStep[];
  result: AuditResult | null;
  error: string | null;
  avisoRedeSocial?: string | null;
  avisoFormato?: string | null;
  domain: string;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void;
  onAnalyze: (domain: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  logRef: React.RefObject<HTMLDivElement | null>;
  mobile: PageSpeedReport | null;
  deviceTime: string;
  counts: SeverityCounts | null;
}

export const HeroAnalysisSection: React.FC<HeroAnalysisSectionProps> = ({
  phase,
  steps,
  result,
  error,
  avisoRedeSocial = null,
  avisoFormato = null,
  domain,
  input,
  onInputChange,
  onSubmit,
  onAnalyze,
  inputRef,
  logRef,
  mobile,
  deviceTime,
  counts,
}) => (
  <section className="lp-hero" id="topo">
    <div className="lp-wrap">
      <HeroIntro />

      <div className="lp-analysis" id="analise" tabIndex={-1}>
        <AnuncioDaAuditoria phase={phase} domain={domain} result={result} />
        <AnalysisTerminal
          phase={phase}
          steps={steps}
          result={result}
          error={error}
          avisoRedeSocial={avisoRedeSocial}
          avisoFormato={avisoFormato}
          domain={domain}
          input={input}
          onInputChange={onInputChange}
          onSubmit={onSubmit}
          onAnalyze={onAnalyze}
          inputRef={inputRef}
          logRef={logRef}
        />
        <DevicePreview phase={phase} mobile={mobile} result={result} deviceTime={deviceTime} />
      </div>

      {result?.verdict.kind === 'incomplete' && (
        <div className="lp-incomplete lp-entrada-veredito">
          <h2>Análise incompleta</h2>
          <p>
            Não foi possível concluir {result.verdict.missing.join(' e ')}. Sem isso, não há
            base para dar uma nota: a ausência de defeitos encontrados significaria apenas que
            essa parte não foi olhada. O que aparece abaixo se limita ao que realmente
            respondeu.
          </p>
        </div>
      )}

      {result && counts && <VerdictBanner result={result} counts={counts} domain={domain} />}
    </div>
  </section>
);
