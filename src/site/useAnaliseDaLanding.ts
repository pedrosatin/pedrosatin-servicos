import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countBySeverity, groupByArea } from '../lib/achados';
import {
  AVISO_DE_FORMATO,
  avisoDeFormato,
  avisoDeRedeSocial,
  decidirSiteParam,
  normalizeDomain,
} from '../lib/dominio';
import { carregarFontes } from '../lib/fonteDaAuditoria';
import { comportamentoDaRolagem } from '../lib/rolagem';
import type { AuditResult, PageSpeedReport } from '../lib/types';
import { useAudit } from '../lib/useAudit';
import { preloadSecoesDaAnalise } from './deferredSections';

export type DesktopMeasurement =
  | { status: 'idle' | 'loading' | 'failed' }
  | { status: 'done'; report: PageSpeedReport };

const medirComputador = (domain: string): Promise<PageSpeedReport> => {
  const medicao = carregarFontes().then((modulo) =>
    modulo.fetchPageSpeed(domain, 'desktop'),
  );
  medicao.catch(() => undefined);
  return medicao;
};

const resolverMedicaoComputador = async (
  medicao: Promise<PageSpeedReport>,
  audit: AuditResult | null,
  setDesktop: (value: DesktopMeasurement) => void,
): Promise<void> => {
  if (!audit?.pagespeed) {
    setDesktop({ status: 'idle' });
    return;
  }
  try {
    setDesktop({ status: 'done', report: await medicao });
  } catch {
    setDesktop({ status: 'failed' });
  }
};

const rolarAteAnalise = (behavior: ScrollBehavior = comportamentoDaRolagem()): void => {
  document.getElementById('analise')?.scrollIntoView({ behavior, block: 'start' });
};

const focarCampo = (campo: HTMLInputElement | null): void => {
  const alvo = campo && !campo.disabled ? campo : document.getElementById('analise');
  alvo?.focus({ preventScroll: true });
};

const useSiteParamInicial = (
  setInput: (value: string) => void,
  setAvisoRedeSocial: (value: string | null) => void,
  setAvisoFormato: (value: string | null) => void,
  runRef: React.RefObject<(target: string) => Promise<void>>,
): void => {
  useEffect(() => {
    const decisao = decidirSiteParam(new URLSearchParams(window.location.search).get('site'));
    if (decisao.tipo === 'ausente') return undefined;

    const id = window.setTimeout(() => {
      if (decisao.tipo === 'rede-social') {
        setInput(decisao.entrada);
        setAvisoRedeSocial(decisao.aviso);
        return;
      }
      if (decisao.tipo === 'invalido') {
        setInput(decisao.entrada);
        setAvisoFormato(AVISO_DE_FORMATO);
        return;
      }
      setInput(decisao.dominio);
      void runRef.current(decisao.dominio);
    }, 0);

    return () => window.clearTimeout(id);
  }, [runRef, setAvisoFormato, setAvisoRedeSocial, setInput]);
};

const useRolagemDoLog = ({ steps, phase }: Pick<ReturnType<typeof useAudit>, 'steps' | 'phase'>) => {
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (logRef.current && (steps.length > 0 || phase !== 'idle')) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [steps, phase]);

  return logRef;
};

export const useAnaliseDaLanding = () => {
  const [input, setInput] = useState('');
  const [desktop, setDesktop] = useState<DesktopMeasurement>({ status: 'idle' });
  const [avisoRedeSocial, setAvisoRedeSocial] = useState<string | null>(null);
  const [avisoFormato, setAvisoFormato] = useState<string | null>(null);

  const { phase, steps, result, error, domain, start, reset } = useAudit();
  const logRef = useRolagemDoLog({ steps, phase });
  const inputRef = useRef<HTMLInputElement>(null);
  const geracao = useRef(0);
  const queuedPresetRef = useRef<string | null>(null);
  const runRef = useRef<(target: string) => Promise<void>>(async () => undefined);

  const counts = useMemo(() => (result ? countBySeverity(result.findings) : null), [result]);
  const grouped = useMemo(() => (result ? groupByArea(result.findings) : []), [result]);

  const run = async (target: string): Promise<void> => {
    if (!target.trim() || phase === 'running') return;
    const id = ++geracao.current;
    setDesktop({ status: 'idle' });

    const redeSocial = avisoDeRedeSocial(target);
    const formato = redeSocial ? null : avisoDeFormato(target);
    setAvisoRedeSocial(redeSocial);
    setAvisoFormato(formato);
    if (redeSocial || formato) {
      reset();
      focarCampo(inputRef.current);
      return;
    }

    preloadSecoesDaAnalise();
    const medicao = medirComputador(normalizeDomain(target));
    setDesktop({ status: 'loading' });

    const audit = await start(target);
    await resolverMedicaoComputador(medicao, audit, (value) => {
      if (id === geracao.current) setDesktop(value);
    });
  };

  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    if (phase === 'running' || !queuedPresetRef.current) return;
    const target = queuedPresetRef.current;
    queuedPresetRef.current = null;
    void runRef.current(target);
  }, [phase]);

  useSiteParamInicial(setInput, setAvisoRedeSocial, setAvisoFormato, runRef);

  const submit = (event: React.SubmitEvent<HTMLFormElement>): void => {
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

  return {
    phase, steps, result, error, avisoRedeSocial, avisoFormato, domain, input, setInput,
    submit, runFor, pularParaAnalise, inputRef, logRef,
    mobile: result?.pagespeed ?? null, desktop, counts, grouped,
  };
};
