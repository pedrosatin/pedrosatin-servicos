// @vitest-environment node
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, test } from 'vitest';
import { render } from '../src/entry-server.tsx';
import { CASE_STUDIES, CONTACT, DOMAIN_EXTENSIONS, SITE_URL } from '../src/lib/config.ts';
import { FAQ_ITEMS } from '../src/lib/faq.ts';
import { ETAPAS_DEPOIS, TEXTO_NOTA_FORMULARIO } from '../src/lib/prazos.ts';
import { NOTA_DOS_PRECOS, SERVICES, textoDoPreco } from '../src/lib/services.ts';
import { buildHomeMarkdown, SELETORES_SOMENTE_INTERFACE } from './homeMarkdown.mjs';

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

function textosVisiveis(corpo) {
  const { document } = new JSDOM(`<body>${corpo}</body>`).window;
  const main = document.querySelector('main');
  for (const no of main.querySelectorAll(SELETORES_SOMENTE_INTERFACE)) no.remove();
  return [...main.querySelectorAll('h1, h2, h3, h4, p')].map((no) => normalizar(no.textContent)).filter(Boolean);
}

function posicoesEmOrdem(textos) {
  let desde = 0;
  return textos.map((texto) => {
    const posicao = plano.indexOf(texto, desde);
    if (posicao >= 0) desde = posicao;
    return posicao;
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

  test('traz título, corpo e preço de cada serviço, na ordem', () => {
    const textos = SERVICES.flatMap((s) => [s.title, s.body, `a partir de ${textoDoPreco(s.precoInicial)}`]);
    const posicoes = posicoesEmOrdem(textos.map(planificar));
    expect(textos.filter((_, i) => !plano.includes(planificar(textos[i])))).toEqual([]);
    expect(posicoes).toEqual(posicoes.toSorted((a, b) => a - b));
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

  test('todo título e parágrafo visível das seções mantidas aparece no Markdown', () => {
    const faltando = textosVisiveis(html).filter((texto) => !plano.includes(texto));
    expect(faltando).toEqual([]);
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
