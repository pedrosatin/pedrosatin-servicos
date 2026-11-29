const CONSULTA_MOVIMENTO_REDUZIDO = '(prefers-reduced-motion: reduce)';

export const comportamentoDaRolagem = (): ScrollBehavior =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(CONSULTA_MOVIMENTO_REDUZIDO).matches
    ? 'auto'
    : 'smooth';
