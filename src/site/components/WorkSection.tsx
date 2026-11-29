import React from 'react';
import { CASE_STUDIES, CASE_STUDY_GROUPS } from '../../lib/config';
import { RotuloDaSecao } from './RotuloDaSecao';

interface WorkSectionProps {
  onAnalyze: (domain: string) => void;
}

export const WorkSection: React.FC<WorkSectionProps> = ({ onAnalyze }) => (
  <section className="lp-work" id="trabalhos">
    <div className="lp-wrap">
      <RotuloDaSecao id="trabalhos" />
      <h2 className="lp-h2">Sites no ar</h2>
      <p className="lp-h2-sub">
        Clientes e projetos próprios em produção. Teste qualquer um na ferramenta de auditoria e
        compare com o seu.
      </p>
      {CASE_STUDY_GROUPS.map((group) => {
        const items = CASE_STUDIES.filter((item) => item.kind === group.kind);
        return (
          <div key={group.kind} className="lp-work-group">
            <h3 className="lp-work-group-title">{group.label}</h3>
            <div className="lp-work-grid">
              {items.map((item) => (
                <article key={item.domain} className="lp-work-card">
                  <h4>{item.name}</h4>
                  <p className="lp-work-segment">{item.segment}</p>
                  <p className="lp-work-summary">{item.summary}</p>
                  <p className="lp-work-evidence">{item.evidence.text}</p>
                  <div className="lp-work-actions">
                    <a href={`https://${item.domain}`} target="_blank" rel="noopener noreferrer">
                      {item.domain}
                    </a>
                    <button
                      type="button"
                      aria-label={`analisar este: ${item.domain}`}
                      onClick={() => onAnalyze(item.domain)}
                    >
                      analisar este
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  </section>
);
