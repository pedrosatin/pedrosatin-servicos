// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { GUIA_LOVABLE_URL } from '../lib/config';
import {
  FAQ_PUBLICAR_LOVABLE,
  META_PUBLICAR_LOVABLE,
  SERVICO_BANCO,
  SERVICO_PUBLICACAO,
  URL_PUBLICAR_LOVABLE,
} from '../lib/publicarLovable';
import { NOTA_DOS_PRECOS, textoDoPreco } from '../lib/services';
import { buildPublicarLovableStructuredData } from '../lib/structuredData';
import { PublicarLovablePage } from './PublicarLovablePage';

const html = renderToString(<PublicarLovablePage />);
const documento = new DOMParser().parseFromString(html, 'text/html');
documento.querySelectorAll('script').forEach((script) => script.remove());
const texto = (documento.body.textContent ?? '').replace(/\s+/g, ' ');
const grafo = (): Array<Record<string, unknown>> =>
  (JSON.parse(buildPublicarLovableStructuredData()) as { '@graph': Array<Record<string, unknown>> })['@graph'];

describe('página Publicar app do Lovable', () => {
  test('traz o H1 e a resposta direta no HTML renderizado', () => {
    expect(html).toContain(`<h1 class="lp-title">${META_PUBLICAR_LOVABLE.heading}</h1>`);
    expect(texto).toContain('O caminho mais curto é ficar no Lovable');
  });

  test('cobre as duas rotas, o ponto do backend e o checklist de segurança', () => {
    expect(texto).toContain('Rota 1: ficar no Lovable e ligar o domínio');
    expect(texto).toContain('Rota 2: sair do Lovable');
    expect(texto).toContain('o backend não vem no repositório');
    expect(texto).toContain('Supabase gerenciado');
    expect(texto).toContain('Supabase auto-hospedado');
    expect(texto).toContain('RLS (Row Level Security) ligado em todas as tabelas');
    expect(texto).toContain('Security Advisor');
    expect(texto).toContain('LGPD');
  });

  test('o tutorial do blog cobre a hospedagem da Rota 2, sem o banco', () => {
    const proximoPasso = (documento.querySelector('#proximo-passo')?.textContent ?? '').replace(/\s+/g, ' ');
    expect(proximoPasso).toContain('cobre a hospedagem da Rota 2, sem a migração do banco');
    expect(proximoPasso).not.toContain('Rota 1');
  });

  test('o custo entra na comparação e a troca de hospedagem não promete levar o banco', () => {
    const rota2 = (documento.querySelector('#rota-2')?.textContent ?? '').replace(/\s+/g, ' ');
    expect(rota2).toContain('no Lovable o domínio próprio exige plano pago');
    expect(rota2).toContain('Trocar a hospedagem não leva o banco junto');
    expect(texto).toContain('A migração do banco não está incluída');
  });

  test('os valores iniciais e a nota de preços vêm de services.ts', () => {
    expect(texto).toContain(`a partir de ${textoDoPreco(SERVICO_PUBLICACAO.precoInicial)}`);
    expect(texto).toContain(`a partir de ${textoDoPreco(SERVICO_BANCO.precoInicial)}`);
    expect(texto).toContain(NOTA_DOS_PRECOS);
  });

  test('não carrega script de hidratação nem JavaScript executável', () => {
    expect(html).not.toContain('type="module"');
    const scripts = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script')];
    expect(scripts.map((script) => script.type)).toEqual(['application/ld+json']);
  });

  test('linka a home, o formulário e o guia do blog', () => {
    expect(html).toContain('href="/#atendimento"');
    expect(html).toContain('href="/"');
    expect(html).toContain(`href="${GUIA_LOVABLE_URL}"`);
  });

  test('o JSON-LD parseia, tem FAQPage com as respostas visíveis e o canonical da página', () => {
    const nos = grafo();
    const faq = nos.find((no) => no['@type'] === 'FAQPage') as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    const pagina = nos.find((no) => no['@type'] === 'WebPage');

    expect(pagina?.url).toBe(URL_PUBLICAR_LOVABLE);
    expect(faq.mainEntity).toHaveLength(FAQ_PUBLICAR_LOVABLE.length);
    for (const { name, acceptedAnswer } of faq.mainEntity) {
      expect(texto).toContain(name);
      expect(texto).toContain(acceptedAnswer.text);
    }
  });

  test('o Service do JSON-LD usa o preço inicial de services.ts e o mesmo provedor da home', () => {
    const servico = grafo().find((no) => no['@type'] === 'Service') as {
      description: string;
      offers: { priceSpecification: { minPrice: number } };
      provider: { '@id': string };
    };
    const pessoa = grafo().find((no) => no['@type'] === 'Person');

    expect(servico.offers.priceSpecification.minPrice).toBe(SERVICO_PUBLICACAO.precoInicial);
    expect(servico.description).toBe(SERVICO_PUBLICACAO.short);
    expect(servico.provider['@id']).toBe(pessoa?.['@id']);
  });
});
