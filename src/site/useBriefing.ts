import { useState } from 'react';
import type { Briefing } from '../lib/message';
import { comportamentoDaRolagem } from '../lib/rolagem';
import { ID_CAMPO_NOME } from './fieldIds';

const BRIEFING_VAZIO: Briefing = {
  name: '',
  activity: '',
  need: '',
  currentSite: '',
  notes: '',
};

const irParaOFormulario = (): void => {
  document.getElementById('atendimento')?.scrollIntoView({ behavior: comportamentoDaRolagem(), block: 'start' });
  document.getElementById(ID_CAMPO_NOME)?.focus({ preventScroll: true });
};

export const useBriefing = (siteAnalisado: string | undefined) => {
  const [briefing, setBriefing] = useState<Briefing>(BRIEFING_VAZIO);
  const [ultimoSite, setUltimoSite] = useState<string | undefined>(undefined);

  if (siteAnalisado !== ultimoSite) {
    setUltimoSite(siteAnalisado);
    if (siteAnalisado && !briefing.currentSite) {
      setBriefing((prev) => (prev.currentSite ? prev : { ...prev, currentSite: siteAnalisado }));
    }
  }

  const escolherNecessidade = (need: string): void => {
    setBriefing((prev) => ({ ...prev, need }));
    irParaOFormulario();
  };

  return [briefing, setBriefing, escolherNecessidade] as const;
};
