# DESIGN

Regras de motion, toque e texto da landing (`src/site/`). Cada regra traz o porquê e a origem num comentário com a data. Os tokens de curva e duração moram no bloco `.lp` de `src/site/LandingPage.css`. Regra com "Check" falha num teste quando o código a quebra; regra sem "Check" depende de quem escreve e de quem revisa.

## Motion

- **Só `transform` e `opacity` se movem. Layout (altura, largura, margem, `padding`, posição) nunca transiciona; a única exceção é a altura da resposta do FAQ (`block-size`, com o `content-visibility` que a acompanha, em `::details-content`, 200 ms). Troca de cor (hover, botão do formulário que fica pronto) é transição de cor, com `ease`, e fica fora desta regra.**
  Why: da skill `animate`, adotada pelo operador para esta rodada: `transform` e `opacity` "skip layout and paint and run on the GPU"; `height` "is tolerated only for accordions, where there's no transform equivalent".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "só `transform` e `opacity` (salvo exceção justificada na skill)"; spec do polimento: "A única exceção é a altura do FAQ, a 200 ms"; skill `review-animations`, STANDARDS.md: "Hover / color change → `ease`"; spec, ticket 07: "200 ms com `ease`, que é a curva de troca de cor" -->
- **`transition` lista as propriedades. `transition: all` nunca.**
  Why: da skill `animation-performance`, adotada pelo operador para esta rodada: "`all` animates whatever changes next, including layout properties nobody intended to animate."
  <!-- 2026-12-01: skill `animation-performance`, regra 4 ("Never `transition: all`"), no passo animation-performance do workflow "Fix an Existing App" de DECISOES.md, regras comuns; ticket 09 do polimento lista "nenhum `transition: all`" como candidato a check -->
- **Entrada e saída usam `--ease-out`; movimento que fica na tela (hambúrguer que vira X, sinal do FAQ) usa `--ease-in-out`; troca de cor usa `ease`. `ease-in` nunca.**
  Why: da skill `animate`, adotada pelo operador para esta rodada: `ease-in` "starts slow, delaying the exact moment the user is watching".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`ease-out` em entrada e saída"; spec, ticket 02: "O hambúrguer que vira X e o sinal do FAQ usam `--ease-in-out` com `--dur-ui`"; skill `review-animations`, STANDARDS.md, Easing; spec, Restrições: "Entrada e saída com `ease-out` forte; nunca `ease-in`" -->
- **Nenhuma animação parte de `scale(0)`.**
  Why: da skill `animate`, adotada pelo operador para esta rodada: "Nothing in the real world appears from nothing."
  <!-- 2026-12-01: DECISOES.md, regras comuns: "nunca `scale(0)`"; skill `review-animations`, STANDARDS.md; porquê da skill `animate` -->
- **Curva e duração saem dos tokens do bloco `.lp`: `--ease-out` `cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out` `cubic-bezier(0.77, 0, 0.175, 1)`, `--dur-hover` 150 ms, `--dur-press` 160 ms, `--dur-ui` 200 ms, `--dur-entrada` 300 ms, `--dur-solta` 100 ms (soltura da pressão), `--dur-resumo` 250 ms (resumo da onda), `--atraso-veredito` 60 ms e os ciclos `--ciclo-status` 2,4 s (ponto da barra de status) e `--ciclo-carga` 1,1 s (glyph e pontos de carregamento), com `--atraso-carga` 150 ms entre um ponto e o seguinte. Duração, atraso e ciclo nunca vão escritos no uso: o valor novo ganha token no mesmo bloco. Valor que não está na STANDARDS.md do `review-animations` não se inventa: a PR registra e o operador decide.**
  Why: o spec manda que os valores venham da STANDARDS.md, "e não de gosto do agente".
  <!-- 2026-12-01: spec do polimento, Base (ticket 01) e Outras notas: "Valores de curva e duração vêm da STANDARDS.md do review-animations, e não de gosto do agente. Quem precisar de um valor que não está lá registra na PR e o 09 decide se vira regra." -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S6 da #249: criar um token de motion para cada valor escrito no uso (soltura 100 ms, resumo 250 ms, atraso 60 ms, ciclos 1,1 s e 2,4 s), com os valores de antes -->
- **Cada animação e cada transição dura até 300 ms. A onda do resultado soma 360 ms porque cada elemento dura até 300 ms e o último começa 60 ms depois dos outros. Só o indicador contínuo (`infinite`) passa disso.**
  Why: da skill `review-animations` (STANDARDS.md), adotada pelo operador para esta rodada: "A 180ms dropdown feels more responsive than a 400ms one."
  <!-- 2026-12-01: DECISOES.md, regras comuns: "UI abaixo de 300 ms, modal e drawer até 300 ms"; spec, Resultado em uma onda: tabela com início, duração e movimento; PR #244: "A regra de UI abaixo de 300 ms vale para transições, e este é um indicador contínuo." -->
- **O pulso é indicador de estado e só roda enquanto o estado existe: o ponto da barra de status pulsa só com a análise em `running`, e o glyph pulsa só na linha em `running`. Nos `@keyframes` de opacidade em loop, o `ease-in-out` nativo fica.**
  Why: "pulso verde da barra de status pisca o tempo todo sem significar nada"; o operador quer o pulso "só enquanto há análise rodando". Com a curva forte, o loop de opacidade "ficaria quase todo o tempo nos extremos e piscaria" (PR #244, aprovada no review).
  <!-- 2026-12-01: DECISOES.md, pedrosatin-servicos 3: "Pulso verde da barra de status: só enquanto há análise rodando; parado no resto."; spec, Problem Statement e história 19: "para que o pulso signifique alguma coisa"; PR #244, review-animations: "Mantive o `ease-in-out` embutido dos keyframes que já existiam"; PR #248, tabela do inventário -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S1 da #249: o `ease-in-out` nativo fica, com o porquê da PR #244 confirmado -->
- **Ação de teclado nunca anima: "Pular para a análise" rola com `behavior: 'instant'`, nunca `'auto'`, que herda o `scroll-behavior: smooth` do `html`. Presets, âncoras e "ver resultado" rolam com `comportamentoDaRolagem()`, suave fora do movimento reduzido.** Check: `useAnaliseDaLanding.test.tsx` › "o link de pular leva a página até a análise sem rolagem animada e põe o foco no campo".
  Why: da skill `review-animations` (STANDARDS.md), adotada pelo operador para esta rodada: ações de teclado "repeat hundreds of times daily; animation makes them feel slow and disconnected".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "nada animado em ação de teclado ou de alta frequência"; spec, ticket 02: "`behavior: 'instant'`, porque `'auto'` herda o `scroll-behavior: smooth` do `html`. Presets e 'ver resultado' continuam suaves fora do movimento reduzido"; spec, história 18 -->
- **Nada no hero começa invisível nem anima na carga. Entrada anima só elemento que nasce depois da auditoria (resumo, captura, veredito), e nenhuma classe `lp-entrada-*` sai no HTML pré-renderizado.** Check: `entry-server.test.tsx` › "nenhuma classe de entrada do resultado sai pré-renderizada, para não atrasar o LCP".
  Why: o LCP é o `p.lp-lede`, e "começar em `opacity: 0` atrasa o LCP e arrisca o 97" do PageSpeed mobile em produção.
  <!-- 2026-12-01: spec do polimento, Restrições de todo ticket: "Nada no hero começa invisível nem anima na carga, porque o LCP é o `p.lp-lede`"; Out of Scope, "Entrada animada no hero" -->
- **O CSS vai embutido no HTML com hash na CSP, então o atributo `style` não existe: atraso e variação vêm de classe ou de `:nth-child`, nunca de `style="--delay"`.**
  Why: com o CSS embutido sob hash na CSP, "o atributo `style` não passa".
  <!-- 2026-12-01: spec do polimento, Restrições de todo ticket: "O CSS vai embutido no HTML com hash na CSP, e o atributo `style` não passa. Atrasos e variações vêm de classes ou de `:nth-child`, nunca de `style="--delay"`" -->
- **Movimento reduzido tira escala e deslocamento e mantém opacidade e cor, sem zerar o feedback. Uma animação com `transform`, `translate`, `scale` ou `rotate` num `@keyframes` tem par no bloco `@media (prefers-reduced-motion: reduce)` do fim de `LandingPage.css`, que a troca por uma de só opacidade ou a desliga. A pressão vira `opacity: 0.85` sem escala.**
  Why: da skill `animate`, adotada pelo operador para esta rodada: "Reduced motion means fewer and gentler animations, not zero."
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`prefers-reduced-motion` respeitado em tudo que entrar"; spec, história 20: "só mudanças de opacidade e cor: nada desliza, escala, cresce ou pulsa"; spec, ticket 03: "No movimento reduzido, a pressão não escala: o controle pressionado só fica com `opacity: 0.85`" -->
- **Recurso de CSS posterior ao alvo de 2021 entra só como melhoria progressiva: `::details-content` e `interpolate-size` ficam dentro de `@supports (interpolate-size: allow-keywords)`, e `@starting-style` só traz o estado de partida da entrada, de modo que onde ele falta o elemento já nasce visível. Onde o navegador não tem o recurso, a regra cai e a interface fica instantânea e completa, sem polyfill nem JS de animação. `:has()` nunca.**
  Why: o iOS 15 faz parte do público e não tem esses recursos; "animação nova que use esses recursos não pode esconder conteúdo no estado inicial fora do bloco que testa o suporte".
  <!-- 2026-12-01: ADR 0013, Decisão e Consequências; ADR 0012: "`vite.config.ts` fixa o target em navegadores de 2021 em diante (inclui iOS 15)"; ADR 0010: "rodapé usa classe derivada da contagem de seções em vez de `:has()`"; spec, Restrições: "sem `:has()` (ADR 0010)" -->
- **Uma entrada por contêiner. Dado que o visitante lê (achados, comparação, log do terminal, itens do menu) não ganha entrada própria nem stagger.**
  Why: achados e comparação "são dados lidos, abaixo da dobra"; no terminal, "a identidade do terminal é a resposta instantânea, e o log é dado que o visitante lê".
  <!-- 2026-12-01: spec do polimento, Out of Scope: "Stagger em achados e na comparação: são dados lidos, abaixo da dobra; o choreograph pede uma entrada por contêiner." e "Log do terminal animado"; spec, ticket 07: "os itens entram sem stagger (uma entrada por contêiner)" -->
- **Hover muda só cor e borda. Escala e elevação no hover de cartão nunca.**
  Why: da skill `review-animations` (STANDARDS.md), adotada pelo operador para esta rodada: hover é "tens of times/day" e pede "Remove or drastically reduce".
  <!-- 2026-12-01: spec do polimento, Out of Scope: "Escala ou elevação no hover dos cards: o remove-animations reprova; ficam só borda e cor."; skill `review-animations`, STANDARDS.md, tabela de frequência -->
- **Nenhuma biblioteca de animação nem de toast: sem `motion`, Base UI, NumberFlow nem Sonner. O React só liga e desliga classes e conta segundos.**
  Why: custariam JS no bundle de entrada, "que já carrega 37 KiB de React aceitos"; tudo cabe em CSS.
  <!-- 2026-12-01: spec do polimento, Restrições e Out of Scope, "Dependência nova"; DECISOES.md, regras comuns: "Nada no caminho crítico de LCP no portfolio e no serviços"; STATUS, 2026-11-21: "lh-01 aceita ~37 KiB de React DOM não usado" -->

## Interação

- **Hover só em `@media (hover: hover) and (pointer: fine)`.**
  Why: sem isso, depois do toque "a pergunta do FAQ continua verde e a seta do CTA continua deslocada". Da skill `animate`, adotada pelo operador para esta rodada: "touch fires false hovers on tap".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "hover só em `@media (hover: hover) and (pointer: fine)`"; spec, Problem Statement e história 11; PR #242 -->
- **Todo controle pressionável afunda com `:active` em `transform: scale(0.97)`, `--dur-press` e `--ease-out`, e solta em `--dur-solta` (100 ms). Controle desabilitado não reage. O `summary` do FAQ e os links de texto ficam de fora.**
  Why: o `summary` "ocupa a largura toda e encolheria dezenas de pixels" (3% viram dezenas de pixels). Da skill `mobile-native`, adotada pelo operador para esta rodada: botão que só muda no `click` "responds when your finger leaves, which reads as lag even at 0ms".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`:active` com `scale(0.97)` em botões"; spec, ticket 03: "Ficam de fora o `summary` do FAQ, que ocupa a largura toda e encolheria dezenas de pixels, e os links de texto"; spec, Out of Scope: "3% viram dezenas de pixels"; skill `mobile-native`, §5; PR #246: "a soltura retorna em `100ms` com `var(--ease-out)`" -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S2 da #249: a soltura fica em 100 ms -->
- **Toda pressão com escala tem par no bloco `@media (prefers-reduced-motion: reduce)`: o controle pressionado não escala e fica com `opacity: 0.85`.**
  Why: movimento reduzido "mantém opacidade e cor" e tira deslocamento e escala. Da skill `apple-design`, adotada pelo operador para esta rodada: "Reduced motion doesn't mean *no* feedback".
  <!-- 2026-12-02: spec do polimento, Correções do toque (ticket 03): "No movimento reduzido, a pressão não escala: o controle pressionado só fica com `opacity: 0.85`"; ticket 08: "`prefers-reduced-motion` respeitado em todo o inventário"; skill `apple-design`, §14 -->
- **`-webkit-tap-highlight-color: transparent` no `html` só existe junto da pressão. `user-select: none` e `touch-action: manipulation` ficam nos controles, nunca no corpo do texto.**
  Why: da skill `mobile-native`, adotada pelo operador para esta rodada: o realce do toque "fights whatever press feedback you designed"; `user-select: none` "on body text is a defect, on a button it's correct".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`-webkit-tap-highlight-color: transparent` com estado próprio de pressão"; spec, ticket 03: "`-webkit-tap-highlight-color: transparent` no `html`, sempre junto com a pressão (regra de DECISOES). `user-select: none` e `touch-action: manipulation` nos mesmos controles."; skill `mobile-native`, §2 e regra 1 -->
- **Campo de texto chega a 16 px sob `(pointer: coarse)`, além da regra por largura até 900 px.**
  Why: com tela de toque acima de 900 px (iPad em paisagem) "os campos ficam abaixo de 16 px e podem dar zoom". Da skill `mobile-native`, adotada pelo operador para esta rodada: o iOS dá zoom ao focar campo abaixo de 16 px "and it does not zoom back out on blur".
  <!-- 2026-12-01: DECISOES.md, regras comuns: "inputs com 16 px em `pointer: coarse`"; spec, Problem Statement e história 13 -->
- **Todo campo declara `name`. O campo de endereço do projeto declara `inputMode="url"`, `autoCapitalize="off"`, `autoCorrect="off"` e `autoComplete="url"`; atividade e notas declaram `autoComplete="off"`.** Check: `RequestSection.test.tsx` › "Link do projeto pede teclado de endereço sem capitalização nem corretor".
  Why: o campo "capitaliza o endereço que vai para a mensagem do WhatsApp", e os campos sem `name` geravam o aviso de console registrado no STATUS.
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`inputmode` e `autocomplete` certos"; spec, Problem Statement e história 14; spec, ticket 03: "Os quatro campos sem `id` nem `name` [...] ganham `name`, o que fecha o aviso do console registrado no STATUS"; STATUS, perguntas abertas: "a11y: o console de produção avisa que 4 campos de formulário não têm `id` nem `name`" -->
- **Altura de viewport em `100vh` vem seguida, na mesma regra, do par em `100dvh`. `100vh` sozinho nunca.**
  Why: da skill `mobile-native`, adotada pelo operador para esta rodada: `dvh` "resizes as the URL bar collapses", e o `100vh` fica só como fallback "if the project's support matrix demands it"; o alvo da página é de 2021 em diante.
  <!-- 2026-12-01: DECISOES.md, regras comuns: "`100dvh` no lugar de `100vh`"; spec, ticket 03: "`.lp` com `min-height: 100vh` seguido de `min-height: 100dvh` (regra de DECISOES)"; ADR 0012 -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S5 da #249: o par `100vh` + `100dvh` fica -->
- **No celular, todo controle tocável tem 44 px de altura mínima: os botões (WhatsApp e Menu do cabeçalho, "executar", exemplos, "analisar este", "ver resultado", as opções de necessidade do formulário), os links com cara de botão (`.lp-btn`) e os campos de texto. Os botões sobem até 560 px de largura e em qualquer ponteiro grosso (`(pointer: coarse)`); os campos, só em ponteiro grosso. O desktop com mouse não incha à toa. Link de texto (corpo, rodapé, redes) e o logotipo ficam de fora.**
  Why: "executar" é "a ação principal da ferramenta" e os alvos antigos mediam 27 e 28 px.
  <!-- 2026-12-01: ux-licoes-trinca, ticket 09: "Alvos de toque: altura mínima de 40 px para 'executar', os botões de exemplo e 'analisar este' no celular. O desktop não deve inchar à toa."; spec do polimento, Resultado em uma onda: "botão secundário de largura total, com alvo de 44 px" -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S3 da #249: tudo com 44 px no celular, inclusive os controles do terminal, que tinham 40 px -->
- **Superfície translúcida tem par opaco em `@media (prefers-reduced-transparency: reduce)`: cabeçalho e fundo do menu ficam em `rgb()` do mesmo tom, sem `backdrop-filter`. O desfoque de 8 px do cabeçalho fixo fica enquanto o trace não lhe atribuir quadros longos na rolagem.**
  Why: da skill `apple-design`, adotada pelo operador para esta rodada: com transparência reduzida, "raise background opacity, drop the blur". Na PR do ticket 08, com CPU 4× e 10 rodadas intercaladas por lado, o desfoque não somou quadros acima de 50 ms na rolagem; custou menos de 0,5 ms de GPU por quadro (GPU Intel) e cerca de 1 ms de composição por software.
  <!-- 2026-12-02: ticket 08 do polimento: "`backdrop-filter: blur(8px)` do cabeçalho: sai só se o trace atribuir a ele quadros longos na rolagem" e "`@media (prefers-reduced-transparency: reduce)`: cabeçalho e fundo do menu opacos, sem `backdrop-filter`"; skill `apple-design`, §12 e §14 -->

## Texto

- **Plural explícito: singular só para 1, e o zero vai no plural ("0 críticos"). Use `plural()` de `src/lib/format.ts`. Nunca `Intl.PluralRules('pt-BR')` nem "(s)" no texto. "a corrigir" não varia.** Check: `format.test.ts` › "usa o singular só para 1 e o plural no zero e acima de 1" e `HeroAnalysisSection.test.tsx` › "com contagens em 1, usa o singular".
  Why: `Intl.PluralRules('pt-BR')` "põe o 0 na categoria `one` e escreveria '0 crítico', por isso não serve sem tratar o zero".
  <!-- 2026-12-01: spec do polimento, Dados extremos (ticket 04): "O plural é explícito: singular só para 1; o zero vai no plural ("0 críticos")"; spec, história 9: "quero ler '1 observação', '1 crítico' e '1 já correto'; com zero, quero ler '0 críticos'" -->
- **A tabela "Celular e computador" mantém o rótulo "Computador" em todos os tamanhos, nunca "PC" nem "Desktop". No celular, as colunas de valor têm 74 px e o `gap` é 0.4rem.**
  Why: o rótulo mede "~71 px sem espaçamento numa coluna de 66 px"; a saída aprovada foi alargar as colunas, e o texto fica.
  <!-- 2026-12-01: ux-licoes-trinca, ticket 09: "decisão do operador, 2026-11-14: manter o rótulo 'Computador' em todos os tamanhos e corrigir no celular só com `letter-spacing` e padding. Nada de trocar o texto por 'PC' ou 'Desktop'"; STATUS, 2026-11-21: "ux-09 aprovado com colunas de 74 px e gap de 0.4rem, mantendo o rótulo 'Computador'" -->
  <!-- 2026-12-02: resposta do operador por Q&A ao item S4 da #249: fica só o motivo de layout, sem motivo de texto -->

- **Sem rótulo acima do título, numeração decorativa ("01", "01 //"), caixa alta nem "/", "·" ou "|" entre rótulos. Número só em sequência real: os passos do orçamento, as etapas do atendimento e o caminho até o Google.** Check: `TituloDaSecao.test.tsx` e `landingCss.test.mjs`.
  Why: o rótulo repetia o título logo abaixo, e esses enfeites são marca de página gerada por IA.
  <!-- 2026-12-24: pedido do operador: aplicar o post deslop-ui; resposta por Q&A: remover o rótulo `NN // palavra`, que ele tinha pedido em 2026-11-14 -->
- **Fonte monoespaçada só no terminal da análise, em comando, endereço de site e extensão de domínio, e na marca "ps".**
  Why: em rótulo, preço, telefone e botão ela é enfeite.
  <!-- 2026-12-24: pedido do operador: aplicar o post deslop-ui -->

## Layout

- **Caixa dentro de caixa não leva borda, e nenhuma caixa tem lateral ou topo colorido. A gravidade do achado aparece só no selo.** Check: `landingCss.test.mjs`.
  Why: borda aninhada e faixa colorida pesam na tela sem informar nada que o selo já não diga.
  <!-- 2026-12-24: pedido do operador: aplicar o post deslop-ui -->
- **O reset de margem do parágrafo fica em `:where(.lp) p`, sem especificidade de classe.** Check: `landingCss.test.mjs`.
  Why: `.lp p` vencia a margem de cada classe, e os subtítulos ficavam colados nos títulos em produção.
  <!-- 2026-12-24: medido em produção: `.lp-h2-sub` com `margin-top` de 0 px, contra 0.7rem no CSS -->
- **Texto que vem de dado (domínio, comando do log, evidência de achado, legenda da captura) quebra com `overflow-wrap: anywhere` dentro de um pai flexível com `min-width: 0`. O título da barra do terminal trunca com reticências e leva o domínio completo em `title`, e o estado ("em andamento", "concluída") não encolhe. Nenhuma tela rola na horizontal a 320 px.**
  Why: com um domínio longo a 320 px, o corpo do terminal tinha "435 px de conteúdo em 270" e o documento chegava a 532 px.
  <!-- 2026-12-01: spec do polimento, Dados extremos (ticket 04): "O título da barra do terminal trunca no fim com reticências e leva o domínio completo em `title`; o estado [...] não encolhe. Os comandos do log, a legenda da captura e a evidência dos achados quebram com `overflow-wrap: anywhere`"; PR #243, relatório do break-ui, itens 1 a 5 -->
- **Breakpoint de largura vai em `em` (`56.25em` é 900 px na fonte padrão de 16 px), no CSS, no `matchMedia` e no `media` do `<picture>`. `max-width` do contêiner vai em `rem`. Com 16 px nada muda; com a fonte do navegador em 20 ou 24 px, o cabeçalho troca para o menu antes de o botão do WhatsApp sair da tela.**
  Why: da skill `break-ui`, adotada pelo operador para esta rodada: "Browser zoom 200% / large text setting" quebra "fixed heights that clip growing text". Com a fonte do Chrome em "Grande" (20 px), o cabeçalho a 1.280 px passava 30 px da tela e cortava o "Falar no WhatsApp".
  <!-- 2026-12-04: passada de fechamento do "Polish Your Product", break-ui, achado 1 -->
