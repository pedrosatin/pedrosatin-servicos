import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countBySeverity, groupByArea } from '../lib/achados';
import {
  avisoDeRedeSocial,
  decidirSiteParam,
  isValidDomain,
  normalizeDomain,
} from '../lib/dominio';
import { carregarFontes } from '../lib/fonteDaAuditoria';
import { comportamentoDaRolagem } from '../lib/rolagem';
import type { PageSpeedReport } from '../lib/types';
import { useAudit } from '../lib/useAudit';
import { preloadSecoesDaAnalise } from './deferredSections';

export type DesktopMeasurement =
  | { status: 'idle' | 'loading' | 'failed' }
  | { status: 'done'; report: PageSpeedReport };

const medirComputador = (domain: string): Promise<PageSpeedReport> | null => {
  if (!isValidDomain(domain)) return null;
  const medicao = carregarFontes().then((modulo) =>
    modulo.fetchPageSpeed(domain, 'desktop'),
  );
  medicao.catch(() => undefined);
  return medicao;
};

const rolarAteAnalise = (behavior: ScrollBehavior = comportamentoDaRolagem()): void => {
  document.getElementById('analise')?.scrollIntoView({ behavior, block: 'start' });
};

const focarCampo = (campo: HTMLInputElement | null): void => {
  const alvo = campo && !campo.disabled ? campo : document.getElementById('analise');
  alvo?.focus({ preventScroll: true });
};

export const useAnaliseDaLanding = () => {
  const [input, setInput] = useState('');
  const [desktop, setDesktop] = useState<DesktopMeasurement>({ status: 'idle' });
  const [avisoRedeSocial, setAvisoRedeSocial] = useState<string | null>(null);

  const { phase, steps, result, error, domain, start, reset } = useAudit();
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queuedPresetRef = useRef<string | null>(null);
  const runRef = useRef<(target: string) => Promise<void>>(async () => undefined);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [steps, phase]);

  const counts = useMemo(
    () => (result ? countBySeverity(result.findings) : null),
    [result],
  );

  const grouped = useMemo(() => (result ? groupByArea(result.findings) : []), [result]);

  const run = async (target: string): Promise<void> => {
    if (!target.trim() || phase === 'running') return;

    setDesktop({ status: 'idle' });

    const aviso = avisoDeRedeSocial(target);
    setAvisoRedeSocial(aviso);
    if (aviso) {
      reset();
      return;
    }

    preloadSecoesDaAnalise();

    const medicaoComputador = medirComputador(normalizeDomain(target));
    if (medicaoComputador) setDesktop({ status: 'loading' });

    const audit = await start(target);

    if (!medicaoComputador) return;

    if (!audit?.pagespeed) {
      setDesktop({ status: 'idle' });
      return;
    }

    try {
      setDesktop({ status: 'done', report: await medicaoComputador });
    } catch {
      setDesktop({ status: 'failed' });
    }
  };

  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    void run(input);
  };

  const runFor = (value: string): void => {
    const target = normalizeDomain(value);
    setInput(target);
    rolarAteAnalise();
    if (phase === 'running') {
      queuedPresetRef.current = target;
      return;
    }
    void run(target);
    focarCampo(inputRef.current);
  };

  const pularParaAnalise = (event: React.MouseEvent): void => {
    event.preventDefault();
    rolarAteAnalise('instant');
    focarCampo(inputRef.current);
  };

  runRef.current = run;

  useEffect(() => {
    if (phase === 'running' || !queuedPresetRef.current) return;
    const target = queuedPresetRef.current;
    queuedPresetRef.current = null;
    void runRef.current(target);
  }, [phase]);

  useEffect(() => {
    const bruto = new URLSearchParams(window.location.search).get('site');
    const decisao = decidirSiteParam(bruto);

    switch (decisao.tipo) {
      case 'ausente':
        return;
      case 'rede-social':
        setInput(decisao.entrada);
        setAvisoRedeSocial(decisao.aviso);
        return;
      case 'invalido':
        setInput(decisao.entrada);
        return;
      case 'analisar': {
        setInput(decisao.dominio);
        const id = window.setTimeout(() => void runRef.current(decisao.dominio), 0);
        return () => window.clearTimeout(id);
      }
    }
  }, []);

  return {
    phase,
    steps,
    result,
    error,
    avisoRedeSocial,
    domain,
    input,
    setInput,
    submit,
    runFor,
    pularParaAnalise,
    inputRef,
    logRef,
    mobile: result?.pagespeed ?? null,
    desktop,
    counts,
    grouped,
  };
};
