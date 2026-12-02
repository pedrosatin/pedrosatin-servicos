# Motion com CSS posterior ao alvo entra como melhoria progressiva

O FAQ, o menu móvel e outros estados que surgem do nada só animam bem com `@starting-style`, `::details-content` e `interpolate-size`, que chegaram depois do alvo de 2021 (ADR 0012) e não existem no iOS 15.

**Decisão:** esses recursos entram só como melhoria progressiva, sem polyfill nem JS de animação. A regra que depende deles fica num `@starting-style` ou num `@supports (interpolate-size: allow-keywords)`; onde o navegador não os tem, a regra é descartada e a interface continua instantânea e completa, como antes. Os `@keyframes`, que rodam em todo o alvo, continuam sendo a ferramenta para entrada de elemento que nasce depois da carga.

**Consequências:** no iOS 15 e nos navegadores sem suporte, FAQ e menu abrem sem transição. Animação nova que use esses recursos não pode esconder conteúdo no estado inicial fora do bloco que testa o suporte.
