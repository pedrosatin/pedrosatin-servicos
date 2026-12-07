import React from 'react';
import { resumoDoVeredito } from '../../lib/anuncio';
import { comportamentoDaRolagem } from '../../lib/rolagem';
import type { AuditResult } from '../../lib/types';
import type { AuditPhase } from '../../lib/useAudit';

export const ID_RESULTADO = 'resultado';

interface ResumoDoTerminalProps {
  phase: AuditPhase;
  result: AuditResult | null;
}

const irParaOResultado = (event: React.MouseEvent): void => {
  event.preventDefault();
  const alvo = document.getElementById(ID_RESULTADO);
  alvo?.scrollIntoView({ behavior: comportamentoDaRolagem(), block: 'start' });
  alvo?.focus({ preventScroll: true });
};

export const ResumoDoTerminal: React.FC<ResumoDoTerminalProps> = ({ phase, result }) => {
  if (phase !== 'done' || !result) return null;

  return (
    <div className={`lp-terminal-summary lp-entrada-resumo ${result.verdict.kind === 'scored' ? '' : 'no-score'}`}>
      <span className="lp-terminal-summary-text" aria-hidden="true">
        {resumoDoVeredito(result.verdict)}
      </span>
      <a className="lp-terminal-summary-link" href={`#${ID_RESULTADO}`} onClick={irParaOResultado}>
        ver resultado
      </a>
    </div>
  );
};
