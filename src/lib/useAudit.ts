import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { normalizeDomain } from './dominio';
import { carregarAuditoria } from './fonteDaAuditoria';
import type { AuditResult, AuditStep } from './types';

type AuditState = { domain: string; steps: AuditStep[] } & (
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

const runAuditFlow = async (
  input: string,
  domain: string,
  isStale: () => boolean,
  setState: Dispatch<SetStateAction<AuditState>>,
): Promise<AuditResult | null> => {
  try {
    const { createSteps, runAudit } = await carregarAuditoria();
    if (isStale()) return null;
    setState((previous) => ({ ...previous, steps: createSteps(domain) }));

    const result = await runAudit(input, {
      onStep: (step) => {
        if (!isStale()) {
          setState((previous) => ({ ...previous, steps: withStep(previous.steps, step) }));
        }
      },
    });
    if (isStale()) return null;
    setState(({ steps }) => ({ phase: 'done', domain, steps, result, error: null }));
    return result;
  } catch (err) {
    if (isStale()) return null;
    const error = err instanceof Error ? err.message : 'Não foi possível concluir a análise.';
    setState(({ steps }) => ({ phase: 'error', domain, steps, result: null, error }));
    return null;
  }
};

export const useAudit = (): UseAuditReturn => {
  const [state, setState] = useState<AuditState>(IDLE);
  const runId = useRef(0);

  const start = useCallback(async (input: string): Promise<AuditResult | null> => {
    const domain = normalizeDomain(input);
    const current = (runId.current += 1);
    setState((previous) => ({
      phase: 'running',
      domain,
      steps: previous.steps,
      result: null,
      error: null,
    }));
    return runAuditFlow(input, domain, () => runId.current !== current, setState);
  }, []);

  const reset = useCallback(() => {
    runId.current += 1;
    setState(IDLE);
  }, []);

  return { ...state, start, reset };
};
