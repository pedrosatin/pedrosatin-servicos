import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';

const BLOQUEADOS = [
  'Amazonbot',
  'Applebot-Extended',
  'Bytespider',
  'CCBot',
  'ClaudeBot',
  'Diffbot',
  'Google-Extended',
  'GPTBot',
  'omgili',
  'anthropic-ai',
  'Claude-Web',
  'cohere-ai',
  'MistralAI-Training',
  'meta-externalagent',
  'GoogleOther',
  'Baiduspider',
  'PetalBot',
  'AwarioSmartBot',
  'AwarioRssBot',
  'Google-CloudVertexBot',
  'QualifiedBot',
  'Cotoyogi',
  'ICC-Crawler',
  'atlassian-bot',
  'FishBot',
  'BorderxBot',
  'NavuBot',
  'SemrushBot-SWA',
  'WARDBot',
  'magpie-crawler',
  'KimiBot',
  'CitibotSiteCrawler',
];

const LIBERADOS = [
  'Googlebot',
  'Bingbot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
];

const robots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');

function lerGrupos(texto) {
  const grupos = [];
  let atual = null;
  for (const linha of texto.split('\n')) {
    const [, nome, valor] = /^([\w-]+)\s*:\s*(.*)$/.exec(linha.replace(/#.*/, '').trim()) ?? [];
    const campo = nome?.toLowerCase();
    if (!campo || campo === 'sitemap') continue;
    if (campo === 'user-agent') {
      if (!atual || atual.regras.length > 0) grupos.push((atual = { agentes: [], regras: [] }));
      atual.agentes.push(valor.toLowerCase());
    } else atual.regras.push(`${campo}: ${valor}`);
  }
  return grupos;
}

const grupos = lerGrupos(robots);
const gruposDe = (agente) => grupos.filter((grupo) => grupo.agentes.includes(agente.toLowerCase()));

test.each(BLOQUEADOS)('%s, de treino, fica bloqueado no site inteiro e em um grupo só', (agente) => {
  expect(gruposDe(agente).map((grupo) => grupo.regras)).toEqual([['disallow: /']]);
});

test.each(LIBERADOS)('%s, de busca ou a pedido do usuário, segue a regra geral', (agente) => {
  expect(gruposDe(agente)).toEqual([]);
});

test('a regra geral libera o site, recusa treino e o sitemap é anunciado', () => {
  expect(gruposDe('*').map((grupo) => grupo.regras)).toEqual([
    ['content-signal: search=yes,ai-train=no,use=reference', 'allow: /'],
  ]);
  expect(robots).toContain('\nSitemap: https://servicos.pedrosatin.com/sitemap.xml\n');
});

test('só os agentes da lista têm grupo próprio', () => {
  const proprios = grupos.flatMap((grupo) => grupo.agentes).filter((agente) => agente !== '*');
  expect(new Set(proprios)).toEqual(new Set(BLOQUEADOS.map((agente) => agente.toLowerCase())));
});
