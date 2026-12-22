
export const normalizeDomain = (input: string): string =>
  input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '');

export const isValidDomain = (domain: string): boolean =>
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain) &&
  domain.length <= 253 &&
  domain.split('.').every((rotulo) => rotulo.length <= 63);

export const AVISO_DE_FORMATO = 'Confira o endereço. Use o formato exemplo.com.br';

export const avisoDeFormato = (input: string): string | null =>
  isValidDomain(normalizeDomain(input)) ? null : AVISO_DE_FORMATO;

const REDES_SOCIAIS: Record<string, string> = {
  'instagram.com': 'Instagram',
  'instagr.am': 'Instagram',
  'facebook.com': 'Facebook',
  'fb.com': 'Facebook',
  'tiktok.com': 'TikTok',
};

const perfilDeRedeSocial = (input: string): string | null => {
  const texto = input.trim();
  if (/^@[a-z0-9._]+$/i.test(texto)) return 'um perfil de rede social';
  const host = normalizeDomain(texto);
  const rede = Object.entries(REDES_SOCIAIS).find(
    ([dominio]) => host === dominio || host.endsWith(`.${dominio}`),
  )?.[1];
  return rede ? `um perfil do ${rede}` : null;
};

export const avisoDeRedeSocial = (input: string): string | null => {
  const perfil = perfilDeRedeSocial(input);
  return perfil
    ? `Esse endereço é de ${perfil}. A análise funciona com site próprio, como suaempresa.com.br, e não com perfil de rede social.`
    : null;
};

export type DecisaoSiteParam =
  | { tipo: 'ausente' }
  | { tipo: 'rede-social'; entrada: string; aviso: string }
  | { tipo: 'invalido'; entrada: string }
  | { tipo: 'analisar'; dominio: string };

export const decidirSiteParam = (site: string | null | undefined): DecisaoSiteParam => {
  if (site == null || !site.trim()) return { tipo: 'ausente' };

  const bruto = site.trim();
  const aviso = avisoDeRedeSocial(bruto);
  if (aviso) return { tipo: 'rede-social', entrada: bruto, aviso };

  const dominio = normalizeDomain(bruto);
  if (!isValidDomain(dominio)) return { tipo: 'invalido', entrada: dominio || bruto };

  return { tipo: 'analisar', dominio };
};

export const getApexDomain = (domain: string): string => {
  const parts = domain.toLowerCase().split('.');
  if (parts.length <= 2) return domain;
  const tld = parts[parts.length - 1];
  const sld = parts[parts.length - 2];
  if (tld === 'br' && parts.length >= 3 && sld && sld.length <= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
};

export const googleIndexUrl = (domain: string): string =>
  `https://www.google.com/search?q=${encodeURIComponent(`site:${domain}`)}`;

