import { CASE_STUDIES, CONTACT, PROFILE, SITE_URL } from './config';
import { FAQ_ITEMS, type FaqItem } from './faq';
import {
  FAQ_PUBLICAR_LOVABLE,
  META_PUBLICAR_LOVABLE,
  SERVICO_PUBLICACAO,
  URL_PUBLICAR_LOVABLE,
} from './publicarLovable';
import { SERVICES } from './services';

const SITE_ID = `${SITE_URL}/#site`;
const PAGE_ID = `${SITE_URL}/#pagina`;
const PERSON_ID = `${PROFILE.portfolio}/#pedro-satin`;
const BUSINESS_ID = `${SITE_URL}/#servico`;

const SITE_NAME = 'Pedro Satin: Engenharia Web e Deploy para Projetos com IA';

const PAGE_DESCRIPTION =
  'Coloco no ar apps feitos com IA (Lovable, Cursor, v0, Bolt): domínio próprio, banco, segurança e deploy. Orçamento pelo WhatsApp.';

const DESCRIPTION =
  'Engenharia web e deploy sob demanda para projetos criados com IA (Cursor, Lovable, v0, Bolt). Também crio sites para clínicas, lojas e escritórios sem site ou com site antigo para refazer ou corrigir. Publicação com domínio próprio, correção de bugs, banco de dados, pagamentos e SEO técnico. Sem mensalidade, código 100% seu.';

function buildServicesCatalog(providerId: string) {
  return {
    '@type': 'OfferCatalog',
    name: 'O que eu resolvo',
    itemListElement: SERVICES.map((service) => ({
      '@type': 'Offer',
      priceSpecification: {
        '@type': 'PriceSpecification',
        minPrice: service.precoInicial,
        priceCurrency: 'BRL',
      },
      itemOffered: {
        '@type': 'Service',
        name: service.title,
        description: service.short,
        provider: { '@id': providerId },
        areaServed: { '@type': 'Country', name: 'Brasil' },
      },
    })),
  };
}

function buildFaqEntity(items: FaqItem[]) {
  return items.map((item) => ({
    '@type': 'Question',
    name: item.q,
    acceptedAnswer: { '@type': 'Answer', text: item.a.join(' ') },
  }));
}

function buildCaseStudiesList() {
  return CASE_STUDIES.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.name,
    url: `https://${item.domain}`,
  }));
}

const buildSiteNode = () => ({
  '@type': 'WebSite',
  '@id': SITE_ID,
  url: `${SITE_URL}/`,
  name: SITE_NAME,
  inLanguage: 'pt-BR',
  publisher: { '@id': PERSON_ID },
});

const buildPersonNode = () => ({
  '@type': 'Person',
  '@id': PERSON_ID,
  name: CONTACT.name,
  jobTitle: 'Engenheiro de Software e Professor Universitário',
  url: PROFILE.portfolio,
  image: `${SITE_URL}${PROFILE.photo}`,
  knowsAbout: [
    'Engenharia de software',
    'Desenvolvimento web',
    'Deploy de aplicações de IA',
    'Cursor, v0, Lovable e Bolt.new',
    'Otimização de desempenho web',
    'Core Web Vitals',
    'SEO técnico',
    'Integração de banco de dados e Supabase',
    'Integração de pagamentos (Stripe, Asaas)',
    'Configuração de DNS e domínio próprio',
    'Tecnologias Emergentes',
    'Inteligência Artificial',
  ],
  sameAs: [PROFILE.linkedin, PROFILE.github, PROFILE.portfolio],
});

export const buildStructuredData = (): string =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      buildSiteNode(),
      buildPersonNode(),
      {
        '@type': 'ProfessionalService',
        '@id': BUSINESS_ID,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        image: `${SITE_URL}/imagens/compartilhamento.png`,
        description: DESCRIPTION,
        inLanguage: 'pt-BR',
        availableLanguage: 'pt-BR',
        telephone: `+${CONTACT.whatsapp}`,
        areaServed: { '@type': 'Country', name: 'Brasil' },
        provider: { '@id': PERSON_ID },
        founder: { '@id': PERSON_ID },
        hasOfferCatalog: buildServicesCatalog(PERSON_ID),
      },
      {
        '@type': 'WebPage',
        '@id': PAGE_ID,
        url: `${SITE_URL}/`,
        name: 'Publicar app de IA: domínio, banco, deploy | Pedro Satin',
        description: PAGE_DESCRIPTION,
        inLanguage: 'pt-BR',
        isPartOf: { '@id': SITE_ID },
        about: { '@id': BUSINESS_ID },
        primaryImageOfPage: `${SITE_URL}/imagens/compartilhamento.png`,
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_URL}/#perguntas`,
        isPartOf: { '@id': PAGE_ID },
        mainEntity: buildFaqEntity(FAQ_ITEMS),
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/#trabalhos`,
        name: 'Clientes e projetos próprios',
        itemListElement: buildCaseStudiesList(),
      },
    ],
  }).replace(/</g, '\\u003c');

export const buildPublicarLovableStructuredData = (): string => {
  const pageId = `${URL_PUBLICAR_LOVABLE}#pagina`;
  const serviceId = `${URL_PUBLICAR_LOVABLE}#servico`;
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      buildSiteNode(),
      buildPersonNode(),
      {
        '@type': 'WebPage',
        '@id': pageId,
        url: URL_PUBLICAR_LOVABLE,
        name: META_PUBLICAR_LOVABLE.title,
        description: META_PUBLICAR_LOVABLE.description,
        inLanguage: 'pt-BR',
        isPartOf: { '@id': SITE_ID },
        about: { '@id': serviceId },
        breadcrumb: { '@id': `${URL_PUBLICAR_LOVABLE}#trilha` },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${URL_PUBLICAR_LOVABLE}#trilha`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Publicar app do Lovable', item: URL_PUBLICAR_LOVABLE },
        ],
      },
      {
        '@type': 'Service',
        '@id': serviceId,
        name: SERVICO_PUBLICACAO.title,
        description: META_PUBLICAR_LOVABLE.description,
        provider: { '@id': PERSON_ID },
        areaServed: { '@type': 'Country', name: 'Brasil' },
        offers: {
          '@type': 'Offer',
          priceSpecification: {
            '@type': 'PriceSpecification',
            minPrice: SERVICO_PUBLICACAO.precoInicial,
            priceCurrency: 'BRL',
          },
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${URL_PUBLICAR_LOVABLE}#perguntas`,
        isPartOf: { '@id': pageId },
        mainEntity: buildFaqEntity(FAQ_PUBLICAR_LOVABLE),
      },
    ],
  }).replace(/</g, '\\u003c');
};
