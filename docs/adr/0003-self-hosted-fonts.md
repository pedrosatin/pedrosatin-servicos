
# Fontes self-hosted com `font-display: swap`

Google Fonts acrescentava duas conexões de terceiros antes do primeiro caractere e uma requisição que o visitante não escolheu.

**Decisão:** Inter (variável, recorte `latin`, SIL OFL) sai de `src/fontes/` no mesmo origin, com cache permanente em `/assets/`. A folha usa eixos 400–700; `font-display: swap` evita o flash de texto invisível. O preload no prerender e o hash do CSS embutido (`inlineStyles`) usam os mesmos bytes autorizados pela CSP.

O chrome monoespaçado (status bar, marca e rótulos) usa a stack de sistema `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`. JetBrains Mono saiu do `@font-face` e do preload crítico: um chunk sob demanda só para identidade mono abaixo da dobra não compensava o custo de rede na primeira visita (~31 KB). O arquivo `jetbrains-mono-latin.woff2` permanece em `src/fontes/` com a licença, fora do bundle, caso a face volte a ser necessária.

**Consequências:** atualizar Inter é commit + rebuild; não há fallback automático a um CDN externo. O prerender só emite preload de arquivos `inter*.woff2`.
