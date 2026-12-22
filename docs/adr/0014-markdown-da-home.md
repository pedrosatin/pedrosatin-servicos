# Markdown da home gerado no build

Crawlers de IA leem Markdown melhor que HTML, e o `llms-full.txt` mantido à mão já divergiu da página (celular real em vez de simulado, "uma semana" que a página não diz).

**Decisão:** `scripts/prerender.mjs` converte o mesmo HTML pré-renderizado da home em `dist/index.md` (`scripts/homeMarkdown.mjs`, com jsdom e turndown), removendo só o que é interface (formulário, botões, análise, foto, numerações). A home ganha `<link rel="alternate" type="text/markdown">`; o `llms.txt` aponta para o arquivo; `public/_headers` manda o `/index.md` declarar a home como canônica. O teste confere preços, prazos, FAQ e casos contra os módulos de dados e todo título e parágrafo visível contra o HTML.

**Alternativas rejeitadas:**
- `Accept: text/markdown` com `Vary` por Pages Function: poria uma Function no caminho de toda visita à home e gastaria a cota diária, para servir poucos crawlers que enviam esse cabeçalho.
- Markdown for Agents da Cloudflare: exige plano pago.
- Manter a paráfrase manual: segue divergindo do HTML, que é o que o Google e o cliente veem.

**Consequências:** só chega a quem segue o link do alternate, do `llms.txt` ou da URL direta. Texto novo na home entra no Markdown sozinho; seção só de interface nova precisa de seletor em `SELETORES_SOMENTE_INTERFACE`.
