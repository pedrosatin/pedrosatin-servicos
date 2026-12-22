import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const CONSULTA_CELULAR = '(max-width: 56.25em)';
const SELETOR_FOCAVEL =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const liberarRolagemDoCorpo = (): void => {
  document.body.style.overflow = '';
};

const travarRolagemDoCorpo = (): void => {
  document.body.style.overflow = 'hidden';
};

const elementoVisivel = (elemento: HTMLElement): boolean => {
  if (elemento.closest('[hidden]')) return false;
  const estilo = window.getComputedStyle(elemento);
  return estilo.display !== 'none' && estilo.visibility !== 'hidden';
};

const listarFocaveis = (raiz: HTMLElement): HTMLElement[] =>
  Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)).filter(elementoVisivel);

const manterFocoNoMenu = (
  evento: KeyboardEvent,
  cabecalhoRef: RefObject<HTMLElement | null>,
): void => {
  if (evento.key !== 'Tab') return;
  const cabecalho = cabecalhoRef.current;
  if (!cabecalho) return;

  const focaveis = listarFocaveis(cabecalho);
  const primeiro = focaveis[0];
  const ultimo = focaveis[focaveis.length - 1];
  if (!primeiro || !ultimo) return;

  const ativo = document.activeElement;

  if (evento.shiftKey) {
    if (ativo === primeiro || !(ativo instanceof Node) || !cabecalho.contains(ativo)) {
      evento.preventDefault();
      ultimo.focus();
    }
    return;
  }

  if (ativo === ultimo || !(ativo instanceof Node) || !cabecalho.contains(ativo)) {
    evento.preventDefault();
    primeiro.focus();
  }
};

const registrarEventosDoMenu = (
  cabecalhoRef: RefObject<HTMLElement | null>,
  botaoRef: RefObject<HTMLButtonElement | null>,
  fechar: () => void,
): (() => void) => {
  travarRolagemDoCorpo();

  const aoPressionarTecla = (evento: KeyboardEvent): void => {
    if (evento.key === 'Escape') {
      fechar();
      botaoRef.current?.focus();
      return;
    }
    manterFocoNoMenu(evento, cabecalhoRef);
  };

  const aoInteragirFora = (evento: Event): void => {
    const alvo = evento.target;
    if (!(alvo instanceof Node) || cabecalhoRef.current?.contains(alvo)) return;
    fechar();
  };

  const consulta =
    typeof window.matchMedia === 'function' ? window.matchMedia(CONSULTA_CELULAR) : null;
  const aoMudarLargura = (): void => {
    if (consulta && !consulta.matches) fechar();
  };

  document.addEventListener('keydown', aoPressionarTecla);
  document.addEventListener('mousedown', aoInteragirFora);
  document.addEventListener('click', aoInteragirFora);
  document.addEventListener('focusin', aoInteragirFora);
  consulta?.addEventListener('change', aoMudarLargura);

  return () => {
    document.removeEventListener('keydown', aoPressionarTecla);
    document.removeEventListener('mousedown', aoInteragirFora);
    document.removeEventListener('click', aoInteragirFora);
    document.removeEventListener('focusin', aoInteragirFora);
    consulta?.removeEventListener('change', aoMudarLargura);
    liberarRolagemDoCorpo();
  };
};

export const useMenuMovel = (cabecalhoRef: RefObject<HTMLElement | null>) => {
  const [aberto, setAberto] = useState(false);
  const botaoRef = useRef<HTMLButtonElement>(null);

  const fechar = useCallback((): void => {
    liberarRolagemDoCorpo();
    setAberto(false);
  }, []);

  const alternar = useCallback((): void => {
    setAberto((atual) => !atual);
  }, []);

  useEffect(() => {
    if (!aberto) return undefined;
    return registrarEventosDoMenu(cabecalhoRef, botaoRef, fechar);
  }, [aberto, cabecalhoRef, fechar]);

  return { aberto, botaoRef, alternar, fechar };
};
