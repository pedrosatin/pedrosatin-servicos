
export const CONTACT = {
  whatsapp: '554491658870',
  whatsappDisplay: '+55 44 9165-8870',
  name: 'Pedro Satin',
  handle: '@pedrosatin',
};

export const SITE_URL = 'https://servicos.pedrosatin.com';

export const PROFILE = {
  photo: '/imagens/pedro-satin-linkedin.webp',
  photoSquare: '/imagens/pedro-satin-linkedin-quadrado.webp',
  photoSmall: '/imagens/pedro-satin-linkedin-298.webp',
  photoSquareSmall: '/imagens/pedro-satin-linkedin-quadrado-168.webp',
  photoAlt: 'Pedro Satin, engenheiro de software e professor',
  linkedin: 'https://www.linkedin.com/in/pedro-satin',
  github: 'https://www.github.com/pedrosatin',
  portfolio: 'https://pedrosatin.com',
  role: 'Engenheiro de software e professor',
};

export const GUIA_LOVABLE_URL = `${PROFILE.portfolio}/pt-br/blog/publish-lovable-app-custom-domain/`;

export const AUDIT_ENDPOINT: string =
  import.meta.env.VITE_AUDIT_ENDPOINT ?? 'http://localhost:8787';

type CaseStudyKind = 'cliente' | 'proprio';

interface CaseStudyEvidence {
  text: string;
  measuredAt: string;
}

export interface CaseStudy {
  domain: string;
  name: string;
  segment: string;
  summary: string;
  kind: CaseStudyKind;
  evidence: CaseStudyEvidence;
}

export const CASE_STUDY_GROUPS = [
  { kind: 'cliente' as const, label: 'Clientes' },
  { kind: 'proprio' as const, label: 'Projetos próprios' },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    domain: 'silvasatin.adv.br',
    name: 'Silva Satin Advocacia',
    segment: 'Site institucional',
    summary:
      'Domínio .adv.br próprio, HTML estático e mapa do Google só sob demanda.',
    kind: 'cliente',
    evidence: {
      text: 'Nota 100 do Google no celular, com o conteúdo na tela em 0,8 s. Medido aqui em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
  {
    domain: 'trincaconstrutora.com.br',
    name: 'Trinca Engenharia',
    segment: 'Landing page de construtora',
    summary:
      'Construtora de Maringá com simulador de financiamento Caixa (MCMV e SBPE) e página pré-renderizada.',
    kind: 'cliente',
    evidence: {
      text: 'Nota 98 do Google no celular, com o conteúdo na tela em 1,4 s. Medido aqui em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
  {
    domain: 'servicos.pedrosatin.com',
    name: 'Pedro Satin: Serviços',
    segment: 'Esta própria página',
    summary: 'Auditoria técnica em tempo real, sem scripts de terceiros bloqueantes e HTML pré-renderizado.',
    kind: 'proprio',
    evidence: {
      text: 'Nota 99 do Google no celular, com o conteúdo na tela em 1,7 s. Medido aqui em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
  {
    domain: 'pedrosatin.com',
    name: 'Pedro Satin',
    segment: 'Portfólio de engenharia',
    summary: 'Site pessoal em Astro, HTML estático servido por CDN e indexado no Google.',
    kind: 'proprio',
    evidence: {
      text: 'Nota 94 do Google no celular, com o conteúdo na tela em 2,7 s. Medido aqui em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
  {
    domain: 'palpitae.com.br',
    name: 'Palpitae',
    segment: 'Aplicação web',
    summary: 'Plataforma de bolões de futebol em Vite e Cloudflare com domínio próprio.',
    kind: 'proprio',
    evidence: {
      text: 'Jogos e placares atualizados sozinhos durante o dia. Conferido em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
  {
    domain: 'kpopquiz.online',
    name: 'K-pop Quiz',
    segment: 'Jogos web',
    summary: 'Site bilíngue de jogos diários e perguntas em Astro e Preact com domínio próprio.',
    kind: 'proprio',
    evidence: {
      text: 'Desafios publicados todo dia a partir de Wikipedia e Wikidata. Conferido em 29/11/2026.',
      measuredAt: '2026-11-29',
    },
  },
];

export interface DomainExtension {
  suffix: string;
  audience: string;
}

export const DOMAIN_EXTENSIONS: DomainExtension[] = [
  { suffix: '.com.br', audience: 'Empresas, startups e comércio em geral' },
  { suffix: '.app.br', audience: 'Aplicativos, MVPs e produtos digitais' },
  { suffix: '.dev.br', audience: 'Desenvolvedores e projetos de tecnologia' },
  { suffix: '.adv.br', audience: 'Advogados e escritórios de advocacia' },
  { suffix: '.med.br', audience: 'Médicos e clínicas de saúde' },
  { suffix: '.srv.br', audience: 'Prestadores de serviços em geral' },
];

export const REGISTRO_BR_URL = 'https://registro.br/dominio/categorias/';

export const buildWhatsAppUrl = (message: string): string =>
  `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(message)}`;
