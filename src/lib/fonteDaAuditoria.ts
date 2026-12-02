export const dadosDeDev = (): string | null =>
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('dados');

export const carregarAuditoria = () =>
  import.meta.env.DEV && dadosDeDev() !== null ? import('../dev/auditoriaDeDev') : import('./audit');

export const carregarFontes = () =>
  import.meta.env.DEV && dadosDeDev() !== null ? import('../dev/auditoriaDeDev') : import('./sources');
