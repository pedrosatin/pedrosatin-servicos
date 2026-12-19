// @vitest-environment node
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, test } from 'vitest';
import { render } from '../src/entry-server.tsx';
import { CASE_STUDIES, CONTACT, DOMAIN_EXTENSIONS, PROFILE, SITE_URL } from '../src/lib/config.ts';
import { FAQ_ITEMS } from '../src/lib/faq.ts';
import { ETAPAS_DEPOIS, TEXTO_NOTA_FORMULARIO } from '../src/lib/prazos.ts';
import { NOTA_DOS_PRECOS, SERVICES, textoDoPreco } from '../src/lib/services.ts';
import { buildHomeMarkdown } from './homeMarkdown.mjs';

const URL_DA_HOME = `${SITE_URL}/`;
let html;
let markdown;
let plano;

const planificar = (texto) =>
  texto
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(https?:[^>]+)>/g, '$1')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ');

const normalizar = (texto) => texto.replace(/\s+/g, ' ').trim();

const FORA_DO_MARKDOWN = [
  'form',
  'button',
  'script',
  '[aria-hidden="true"]',
  '#analise',
  '.lp-hero-photo',
  '.lp-service-index',
  '.lp-flow-num',
  '.lp-service-cta',
  '.lp-google-check a',
  '.lp-request > .lp-wrap > .lp-h2-sub',
  '.lp-field-step',
  '.lp-request-action',
].join(',');

function mainDaPagina() {
  const main = new JSDOM(html).window.document.querySelector('main');
  for (const no of main.querySelectorAll(FORA_DO_MARKDOWN)) no.remove();
  return main;
}

function textosDaPagina() {
  const main = mainDaPagina();
  const nos = main.ownerDocument.createTreeWalker(main, 4);
  const textos = [];
  while (nos.nextNode()) textos.push(normalizar(nos.currentNode.data));
  return textos.filter(Boolean);
}

function ausentesNaOrdem(textos) {
  let desde = 0;
  return textos.filter((texto) => {
    const posicao = plano.indexOf(texto, desde);
    if (posicao >= 0) desde = posicao + texto.length;
    return posicao < 0;
  });
}

beforeAll(() => {
  html = render();
  markdown = buildHomeMarkdown(html, { url: URL_DA_HOME });
  plano = planificar(markdown);
});

describe('buildHomeMarkdown sobre o render real da home', () => {
  test('abre com a URL canônica e um único h1', () => {
    expect(markdown.startsWith(`URL canônica: ${URL_DA_HOME}\n`)).toBe(true);
    expect(markdown.match(/^# /gm)).toHaveLength(1);
  });

  test('traz título, corpo e preço exato de cada serviço na própria seção', () => {
    const secoes = markdown.split(/\n(?=#{1,4} )/).map((secao) => secao.trim());
    for (const { title, body, precoInicial } of SERVICES) {
      expect(secoes).toContain(`### ${title}\n\n${body}\n\na partir de **${textoDoPreco(precoInicial)}**`);
    }
    expect(markdown).toContain(NOTA_DOS_PRECOS);
  });

  test('traz cada pergunta como heading e cada parágrafo da resposta', () => {
    for (const item of FAQ_ITEMS) {
      expect(markdown).toContain(`### ${item.q}\n`);
      for (const paragrafo of item.a) expect(plano).toContain(planificar(paragrafo));
    }
  });

  test('traz nome, resumo, evidência e endereço de cada caso', () => {
    for (const caso of CASE_STUDIES) {
      expect(markdown).toContain(caso.name);
      expect(markdown).toContain(caso.summary);
      expect(markdown).toContain(caso.evidence.text);
      expect(markdown).toContain(`https://${caso.domain}`);
    }
  });

  test('traz extensões de domínio com seu público', () => {
    for (const ext of DOMAIN_EXTENSIONS) expect(markdown).toContain(`\`${ext.suffix}\`: ${ext.audience}`);
  });

  test('traz as etapas com prazo e o que o cliente faz, sem colar textos', () => {
    for (const etapa of ETAPAS_DEPOIS) {
      expect(markdown).toContain(`**${etapa.etapa}**: `);
      expect(markdown).toContain(`Prazo: ${etapa.prazo}`);
      expect(markdown).toContain(`Você faz: ${etapa.voceFaz}`);
    }
    expect(markdown).toContain(TEXTO_NOTA_FORMULARIO);
  });

  test('traz o telefone com link absoluto e não deixa links relativos nem âncoras internas', () => {
    expect(markdown).toContain(`[${CONTACT.whatsappDisplay}](https://wa.me/${CONTACT.whatsapp}`);
    expect(markdown).not.toMatch(/\]\((?!https?:)/);
    expect(markdown).not.toContain(`](${URL_DA_HOME}#atendimento`);
    expect(markdown).toContain(`(${URL_DA_HOME}#analise)`);
  });

  test('todo texto das seções mantidas aparece no Markdown, na ordem da página', () => {
    expect(ausentesNaOrdem(textosDaPagina())).toEqual([]);
  });

  test('todo link externo da página mantém o destino completo', () => {
    const destinos = [...mainDaPagina().querySelectorAll('a[href^="http"]')].map((link) => link.getAttribute('href'));
    expect(destinos).toContain(PROFILE.linkedin);
    for (const destino of destinos) expect(markdown).toMatch(new RegExp(`[(<]${RegExp.escape(destino)}[)>]`));
  });

  test('não vaza texto de formulário, botão ou rótulo decorativo', () => {
    for (const intruso of ['analisar este', 'Quero resolver isso', '01 //', 'Preencha', 'Quem é você', 'seusite.com.br, link']) {
      expect(markdown).not.toContain(intruso);
    }
    expect(markdown).not.toMatch(/\n{3,}/);
  });

  test('falha sem main ou sem h1', () => {
    expect(() => buildHomeMarkdown('<div></div>', { url: URL_DA_HOME })).toThrow(/main/);
    expect(() => buildHomeMarkdown('<main><p>x</p></main>', { url: URL_DA_HOME })).toThrow(/h1/);
  });
});
