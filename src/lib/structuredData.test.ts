import { describe, it, expect, vi } from 'vitest';
import { buildStructuredData } from './structuredData';

vi.mock('./config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./config')>();
  return {
    ...actual,
    CASE_STUDIES: [
      {
        domain: 'example.com',
        name: 'Test <script>alert(1)</script>',
        segment: 'Test',
        summary: 'Test summary',
        kind: 'proprio',
        evidence: { text: 'Fato de teste em 29/11/2026', measuredAt: '2026-11-29' },
      },
    ],
  };
});

interface JsonLdOffer {
  priceSpecification: { minPrice: number; priceCurrency: string };
  price?: unknown;
}

interface JsonLdNode {
  '@type': string;
  description?: string;
  hasOfferCatalog?: { itemListElement: JsonLdOffer[] };
}

interface JsonLdDocument {
  '@context': string;
  '@graph': JsonLdNode[];
}

const parseStructuredData = (): JsonLdDocument => JSON.parse(buildStructuredData()) as JsonLdDocument;

describe('buildStructuredData', () => {
  it('should generate valid JSON-LD structure with all required nodes', () => {
    const data = parseStructuredData();

    expect(data['@context']).toBe('https://schema.org');
    expect(data['@graph']).toBeInstanceOf(Array);

    const types = data['@graph'].map((node) => node['@type']);

    expect(types).toContain('WebSite');
    expect(types).toContain('Person');
    expect(types).toContain('ProfessionalService');
    expect(types).toContain('WebPage');
    expect(types).toContain('FAQPage');
    expect(types).toContain('ItemList');
  });

  it('inclui a oferta para negócios sem site ou com site antigo no ProfessionalService', () => {
    const data = parseStructuredData();
    const node = data['@graph'].find((item) => item['@type'] === 'ProfessionalService');

    expect(node?.description).toContain('projetos criados com IA (Cursor, Lovable, v0, Bolt)');
    expect(node?.description).toContain(
      'Também crio sites para clínicas, lojas e escritórios sem site ou com site antigo para refazer ou corrigir.',
    );
  });

  it('usa no WebPage a mesma description da meta tag', () => {
    const data = parseStructuredData();
    const node = data['@graph'].find((item) => item['@type'] === 'WebPage');

    expect(node?.description).toBe(
      'Coloco no ar apps feitos com IA (Lovable, Cursor, v0, Bolt): domínio próprio, banco, segurança e deploy. Orçamento pelo WhatsApp.',
    );
  });

  it('declara o valor inicial de cada oferta como preço mínimo em reais', () => {
    const data = parseStructuredData();
    const negocio = data['@graph'].find((item) => item['@type'] === 'ProfessionalService');
    const ofertas = negocio?.hasOfferCatalog?.itemListElement ?? [];

    expect(ofertas.map((oferta) => oferta.priceSpecification.minPrice))
      .toEqual([450, 600, 1500, 1500, 900, 900]);
    for (const oferta of ofertas) {
      expect(oferta.priceSpecification.priceCurrency).toBe('BRL');
      expect(oferta).not.toHaveProperty('price');
    }
  });

  it('should correctly escape < characters to prevent XSS in JSON-LD', () => {
    const rawData = buildStructuredData();

    expect(rawData).not.toContain('<');

    expect(rawData).toContain('\\u003cscript>alert(1)\\u003c/script>');
  });
});
