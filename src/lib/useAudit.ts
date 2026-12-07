import { useCallback, useRef, useState } from 'react';
import type { AuditOptions } from './audit';
import { normalizeDomain } from './dominio';
import { carregarAuditoria } from './fonteDaAuditoria';
import type { AuditResult, AuditStep } from './types';

export type AuditState = { domain: string; steps: AuditStep[] } & (
  | { phase: 'idle' | 'running'; result: null; error: null }
  | { phase: 'done'; result: AuditResult; error: null }
  | { phase: 'error'; result: null; error: string }
);

export type AuditPhase = AuditState['phase'];

export type UseAuditReturn = AuditState & {
  start: (input: string) => Promise<AuditResult | null>;
  reset: () => void;
};

const IDLE: AuditState = { phase: 'idle', domain: '', steps: [], result: null, error: null };

const withStep = (steps: AuditStep[], step: AuditStep): AuditStep[] =>
  steps.some(({ id }) => id === step.id)
    ? steps.map((previous) => (previous.id === step.id ? step : previous))
    : [...steps, step];

export const useAudit = (options: AuditOptions = {}): UseAuditReturn => {
  const [state, setState] = useState<AuditState>(IDLE);
  const runId = useRef(0);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const start = useCallback(async (input: string): Promise<AuditResult | null> => {
    const domain = normalizeDomain(input);
    const current = (runId.current += 1);
    const stale = () => runId.current !== current;

    setState((previous) => ({ phase: 'running', domain, steps: previous.steps, result: null, error: null }));

    try {
      const { createSteps, runAudit } = await carregarAuditoria();
      if (stale()) return null;
      setState((previous) => ({ ...previous, steps: createSteps(domain) }));

      const result = await runAudit(input, {
        ...optionsRef.current,
        onStep: (step) => {
          if (stale()) return;
          setState((previous) => ({ ...previous, steps: withStep(previous.steps, step) }));
          optionsRef.current.onStep?.(step);
        },
      });

      if (stale()) return null;
      setState(({ steps }) => ({ phase: 'done', domain, steps, result, error: null }));
      return result;
    } catch (err) {
      if (stale()) return null;
      const error = err instanceof Error ? err.message : 'Não foi possível concluir a análise.';
      setState(({ steps }) => ({ phase: 'error', domain, steps, result: null, error }));
      return null;
    }
  }, []);

  const reset = useCallback(() => {
    runId.current += 1;
    setState(IDLE);
  }, []);

  return { ...state, start, reset };
};
