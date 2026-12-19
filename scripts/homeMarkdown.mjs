import { JSDOM } from 'jsdom';
import TurndownService from 'turndown';

export const SELETORES_SOMENTE_INTERFACE = [
  'form',
  'input',
  'select',
  'textarea',
  'button',
  'img',
  'picture',
  'svg',
  'script',
  'style',
  '[aria-hidden="true"]',
  '[hidden]',
  '.lp-sr-only',
  '#analise',
  '.lp-hero-photo',
  '.lp-device-col',
  '.lp-service-index',
  '.lp-flow-num',
  '.lp-step-badge',
  '.lp-field-step',
  '.lp-request-action',
  '.lp-request > .lp-wrap > .lp-h2-sub',
  '.lp-google-check a',
].join(',');

const LINK_DA_ANALISE = '#analise';

function absolutizar(link, url) {
  const href = link.getAttribute('href');
  if (!/^https?:\/\//.test(href)) link.setAttribute('href', new URL(href, url).href);
}

function prepararLinks(main, url) {
  for (const link of main.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (href === LINK_DA_ANALISE) absolutizar(link, url);
    else if (href.startsWith('#')) link.remove();
    else absolutizar(link, url);
  }
}

function paragrafo(documento, no) {
  const p = documento.createElement('p');
  no.replaceWith(p);
  p.append(no);
}

function separarLinksSoltos(main) {
  const documento = main.ownerDocument;
  for (const contato of main.querySelectorAll('.lp-request-contact')) {
    const p = documento.createElement('p');
    p.append(contato.querySelector('span').textContent, ': ', contato.querySelector('a'));
    contato.replaceWith(p);
  }
  for (const link of main.querySelectorAll('div > a')) paragrafo(documento, link);
}

function trocarTag(no, tag) {
  const novo = no.ownerDocument.createElement(tag);
  novo.append(...no.childNodes);
  no.replaceWith(novo);
  return novo;
}

function juntarRotuloEValor(main) {
  const documento = main.ownerDocument;
  for (const titulo of main.querySelectorAll('li > h3')) trocarTag(titulo, 'strong');
  for (const item of main.querySelectorAll('li')) {
    const rotulo = item.firstElementChild;
    const valor = rotulo?.nextElementSibling;
    if (!['STRONG', 'CODE'].includes(rotulo?.tagName)) continue;
    if (!['SPAN', 'P'].includes(valor?.tagName)) continue;
    rotulo.after(documento.createTextNode(': '));
    if (valor.tagName === 'P') trocarTag(valor, 'span');
  }
}

function listarDefinicoes(main) {
  const documento = main.ownerDocument;
  for (const lista of main.querySelectorAll('dl')) {
    const ul = documento.createElement('ul');
    for (const par of lista.querySelectorAll(':scope > div')) {
      const li = documento.createElement('li');
      const termo = par.querySelector('dt')?.textContent.trim();
      const definicao = par.querySelector('dd')?.textContent.trim();
      li.textContent = `${termo}: ${definicao}`;
      ul.append(li);
    }
    lista.replaceWith(ul);
  }
}

function abrirPerguntas(main) {
  const documento = main.ownerDocument;
  for (const detalhe of main.querySelectorAll('details')) {
    const pergunta = documento.createElement('h3');
    pergunta.textContent = detalhe.querySelector('summary').textContent.trim();
    detalhe.querySelector('summary').remove();
    detalhe.replaceWith(pergunta, ...detalhe.querySelectorAll(':scope > div > *'));
  }
}

function prepararMain(main, url) {
  prepararLinks(main, url);
  for (const no of main.querySelectorAll(SELETORES_SOMENTE_INTERFACE)) no.remove();
  juntarRotuloEValor(main);
  listarDefinicoes(main);
  abrirPerguntas(main);
  separarLinksSoltos(main);
}

function criarConversor() {
  const conversor = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    linkStyle: 'inlined',
  });
  conversor.addRule('linkIgualAoTexto', {
    filter: (no) => no.nodeName === 'A' && no.getAttribute('href') === no.textContent.trim(),
    replacement: (_texto, no) => `<${no.getAttribute('href')}>`,
  });
  return conversor;
}

export function buildHomeMarkdown(body, { url }) {
  const { document } = new JSDOM(`<body>${body}</body>`).window;
  const main = document.querySelector('main');
  if (!main) throw new Error('Markdown da home: <main> não encontrado no HTML renderizado.');
  if (!main.querySelector('h1')) throw new Error('Markdown da home: <h1> não encontrado em <main>.');
  prepararMain(main, url);
  const corpo = criarConversor().turndown(main.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
  return `URL canônica: ${url}\n\n${corpo}\n`;
}
