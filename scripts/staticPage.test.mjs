import { describe, expect, test } from 'vitest';
import { buildStaticPageHtml } from './staticPage.mjs';

const SHELL = `<!doctype html>
<html lang="pt-BR">
  <head>
    <title>Título da home | Pedro Satin</title>
    <meta
      name="description"
      content="Descrição da home."
    />
    <link rel="canonical" href="https://servicos.pedrosatin.com/" />
    <meta property="og:url" content="https://servicos.pedrosatin.com/" />
    <meta
      property="og:title"
      content="Título da home | Pedro Satin"
    />
    <meta property="og:description" content="Descrição da home." />
    <meta name="twitter:title" content="Título da home | Pedro Satin" />
    <meta name="twitter:description" content="Descrição da home." />
    <link rel="alternate" type="application/json+oembed" href="https://servicos.pedrosatin.com/oembed.json" />
    <script type="module" crossorigin src="/assets/index-abc.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/vendor-abc.js">
    <style>.lp{}</style>
  </head>
  <body>
    <div id="root"></div>
    <noscript><p>Aviso JS</p></noscript>
  </body>
</html>`;

const META = {
  title: 'Título "novo" da página',
  description: 'Descrição nova & completa.',
  url: 'https://servicos.pedrosatin.com/pagina/',
  body: '<main><h1>Olá</h1></main>',
};

describe('buildStaticPageHtml', () => {
  const html = buildStaticPageHtml(SHELL, META);

  test('troca title, description, canonical e metas sociais, inclusive as quebradas em linhas', () => {
    expect(html).toContain('<title>Título &quot;novo&quot; da página</title>');
    expect(html).toContain('content="Descrição nova &amp; completa."');
    expect(html).toContain('<link rel="canonical" href="https://servicos.pedrosatin.com/pagina/"');
    expect(html).toContain('property="og:url" content="https://servicos.pedrosatin.com/pagina/"');
    expect(html).toMatch(/property="og:title"\s+content="Título &quot;novo&quot; da página"/);
    expect(html).toContain('name="twitter:description" content="Descrição nova &amp; completa."');
    expect(html).not.toContain('da home');
  });

  test('não carrega o bundle, o preload, o oEmbed da home nem o aviso de JavaScript', () => {
    expect(html).not.toContain('type="module"');
    expect(html).not.toContain('modulepreload');
    expect(html).not.toContain('oembed');
    expect(html).not.toContain('<noscript>');
  });

  test('coloca o corpo no #root e mantém o CSS embutido', () => {
    expect(html).toContain('<div id="root"><main><h1>Olá</h1></main></div>');
    expect(html).toContain('<style>.lp{}</style>');
  });

  test('recusa um shell sem o marcador do root', () => {
    expect(() => buildStaticPageHtml('<html></html>', META)).toThrow(/Marcador/);
  });
});
