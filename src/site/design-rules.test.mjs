import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const srcDir = resolve(import.meta.dirname, '..');
const stylesheetPaths = ['site/LandingPage.css', 'index.css'];
const reducedMotion = '(prefers-reduced-motion: reduce)';
const reducedTransparency = '(prefers-reduced-transparency: reduce)';
const progressiveSupport = '(interpolate-size: allow-keywords)';

const layoutProperty =
  /^(?:width|height|min-width|max-width|min-height|max-height|block-size|inline-size|top|right|bottom|left|gap|row-gap|column-gap|flex-basis|inset(?:-[a-z-]+)?|margin(?:-[a-z-]+)?|padding(?:-[a-z-]+)?|grid-template-(?:columns|rows|areas))$/;

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parse(css) {
  const nodes = [];
  let depth = 0;
  let bodyStart = 0;
  let preludeStart = 0;
  let prelude = '';
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      if (depth === 0) {
        prelude = css.slice(preludeStart, i).trim();
        bodyStart = i + 1;
      }
      depth++;
    } else if (css[i] === '}') {
      depth--;
      if (depth === 0) {
        const body = css.slice(bodyStart, i);
        nodes.push({ prelude, body, children: body.includes('{') ? parse(body) : [] });
        preludeStart = i + 1;
      }
    }
  }
  return nodes;
}

function leaves(nodes, context = []) {
  return nodes.flatMap((node) =>
    node.children.length > 0
      ? leaves(node.children, [...context, node.prelude])
      : [{ selector: node.prelude, body: node.body, context }],
  );
}

function declarationsOf(body) {
  return [...body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map(([, property, value]) => ({
    property,
    value: value.replace(/\s+/g, ' ').trim(),
  }));
}

function rulesOf(css) {
  return leaves(parse(stripComments(css))).map((rule) => ({
    ...rule,
    declarations: declarationsOf(rule.body),
  }));
}

function splitList(value) {
  return value.split(/,(?![^(]*\))/).map((part) => part.trim());
}

function label(rule, extra) {
  return [...rule.context, rule.selector, extra].join(' › ');
}

function ruleDeclarations(css, match) {
  return rulesOf(css).flatMap((rule) =>
    rule.declarations.filter(match).map((declaration) => ({ rule, declaration })),
  );
}

const transitionLists = (declaration) => /^transition(?:-property)?$/.test(declaration.property);

function transitionsAll(css) {
  return ruleDeclarations(css, transitionLists)
    .filter(({ declaration }) =>
      splitList(declaration.value).some((part) => part.split(/\s+/)[0] === 'all'),
    )
    .map(({ rule, declaration }) => label(rule, `${declaration.property}: ${declaration.value}`));
}

function easesIn(css) {
  const pureEaseIn = /(?<![\w-])ease-in(?![\w-])/;
  return ruleDeclarations(
    css,
    ({ property }) =>
      /^(?:transition|animation)(?:-timing-function)?$/.test(property) || /^--ease/.test(property),
  )
    .filter(({ declaration }) => pureEaseIn.test(declaration.value))
    .map(({ rule, declaration }) => label(rule, `${declaration.property}: ${declaration.value}`));
}

function scalesFromZero(css) {
  const fromZero = /\bscale(?:3d)?\(\s*0(?:\.0+)?\s*[,)]/;
  return ruleDeclarations(
    css,
    ({ property, value }) =>
      fromZero.test(value) || (property === 'scale' && /^0(?:\.0+)?(?:\s|$)/.test(value)),
  ).map(({ rule, declaration }) => label(rule, `${declaration.property}: ${declaration.value}`));
}

function layoutTransitions(css) {
  const found = ruleDeclarations(css, transitionLists).flatMap(({ rule, declaration }) =>
    splitList(declaration.value)
      .map((part) => part.split(/\s+/)[0])
      .filter((name) => layoutProperty.test(name))
      .map((name) => label(rule, name)),
  );
  const keyframes = rulesOf(css)
    .filter((rule) => rule.context.some((context) => context.startsWith('@keyframes')))
    .flatMap((rule) =>
      rule.declarations
        .filter(({ property }) => layoutProperty.test(property))
        .map(({ property }) => label(rule, property)),
    );
  return [...found, ...keyframes];
}

function movingKeyframeNames(css) {
  return [
    ...new Set(
      rulesOf(css)
        .filter((rule) => rule.context.some((context) => context.startsWith('@keyframes')))
        .filter((rule) =>
          rule.declarations.some(
            ({ property, value }) =>
              /^(?:transform|translate|scale|rotate)$/.test(property) && value !== 'none',
          ),
        )
        .map(
          (rule) =>
            rule.context.find((context) => context.startsWith('@keyframes')).split(/\s+/)[1],
        ),
    ),
  ];
}

function unpairedMovingAnimations(css) {
  const rules = rulesOf(css);
  const movingKeyframes = new Set(movingKeyframeNames(css));
  const animations = rules.filter(
    (rule) => !rule.context.some((context) => context.startsWith('@keyframes')),
  );
  const usesMoving = (rule) =>
    rule.declarations.some(
      ({ property, value }) =>
        /^animation(?:-name)?$/.test(property) &&
        value.split(/[\s,]+/).some((word) => movingKeyframes.has(word)),
    );
  const insideReduced = (rule) => rule.context.includes(`@media ${reducedMotion}`);
  const neutralised = new Set(
    animations
      .filter(insideReduced)
      .filter((rule) => !usesMoving(rule))
      .filter((rule) =>
        rule.declarations.some(({ property }) => /^animation(?:-name)?$/.test(property)),
      )
      .flatMap((rule) => splitList(rule.selector)),
  );
  return animations
    .filter((rule) => !insideReduced(rule) && usesMoving(rule))
    .flatMap((rule) => splitList(rule.selector))
    .filter((selector) => !neutralised.has(selector));
}

function viewportHeightWithoutFallback(css) {
  return rulesOf(css).flatMap((rule) =>
    rule.declarations.flatMap(({ property, value }, index) => {
      if (!/(?<![\w.-])100vh\b/.test(value)) return [];
      const next = rule.declarations[index + 1];
      const hasFallback = next?.property === property && /\b100dvh\b/.test(next.value);
      return hasFallback ? [] : [label(rule, `${property}: ${value}`)];
    }),
  );
}

function postTargetOutsideSupport(css) {
  const guarded = (rule) =>
    rule.context.some(
      (context) => context.startsWith('@supports') && context.includes(progressiveSupport),
    );
  return rulesOf(css)
    .filter(
      (rule) =>
        /::details-content/.test(rule.selector) ||
        rule.declarations.some(({ property }) => property === 'interpolate-size'),
    )
    .filter((rule) => !guarded(rule))
    .map((rule) => label(rule));
}

function hasSelector(css) {
  return rulesOf(css)
    .filter((rule) => /:has\(/.test(rule.selector))
    .map((rule) => label(rule));
}

function longDurations(css) {
  const toMs = (amount, unit) => Number(amount) * (unit === 's' ? 1000 : 1);
  const time = /(?<![\w.-])(\d*\.?\d+)(ms|s)\b/;
  return ruleDeclarations(css, ({ property }) =>
    /^(?:transition|animation)(?:-duration)?$|^--dur-/.test(property),
  ).flatMap(({ rule, declaration }) =>
    splitList(declaration.value)
      .filter((part) => !/\binfinite\b/.test(part))
      .map((part) => ({ part, found: part.match(time) }))
      .filter(({ found }) => found && toMs(found[1], found[2]) > 300)
      .map(({ part }) => label(rule, `${declaration.property}: ${part}`)),
  );
}

function pressesOtherThanScale(css) {
  return ruleDeclarations(css, ({ property }) => property === 'transform')
    .filter(({ rule }) => /:active/.test(rule.selector))
    .filter(({ declaration }) => !/^(?:scale\(0\.97\)|none)$/.test(declaration.value))
    .map(({ rule, declaration }) => label(rule, `transform: ${declaration.value}`));
}

function pressesWithoutReducedPair(css) {
  const rules = rulesOf(css);
  const insideReduced = (rule) => rule.context.includes(`@media ${reducedMotion}`);
  const neutralised = new Set(
    rules
      .filter(insideReduced)
      .filter(
        (rule) =>
          rule.declarations.some(({ property, value }) => property === 'transform' && value === 'none') &&
          rule.declarations.some(({ property, value }) => property === 'opacity' && value === '0.85'),
      )
      .flatMap((rule) => splitList(rule.selector)),
  );
  return rules
    .filter((rule) => !insideReduced(rule) && /:active/.test(rule.selector))
    .filter((rule) =>
      rule.declarations.some(
        ({ property, value }) => property === 'transform' && /scale\(/.test(value),
      ),
    )
    .flatMap((rule) => splitList(rule.selector))
    .filter((selector) => !neutralised.has(selector));
}

function blurWithoutOpaquePair(css) {
  const rules = rulesOf(css);
  const insideTransparency = (rule) => rule.context.includes(`@media ${reducedTransparency}`);
  const opaque = new Set(
    rules
      .filter(insideTransparency)
      .filter(
        (rule) =>
          rule.declarations.some(
            ({ property, value }) => property === 'backdrop-filter' && value === 'none',
          ) &&
          rule.declarations.some(
            ({ property, value }) => property === 'background' && /^rgb\(/.test(value),
          ),
      )
      .flatMap((rule) => splitList(rule.selector)),
  );
  return rules
    .filter((rule) => !insideTransparency(rule))
    .filter((rule) =>
      rule.declarations.some(
        ({ property, value }) =>
          /^(?:-webkit-)?backdrop-filter$/.test(property) && value !== 'none',
      ),
    )
    .flatMap((rule) => splitList(rule.selector))
    .filter((selector) => !opaque.has(selector));
}

function pressedSummaries(css) {
  return rulesOf(css)
    .filter((rule) => /(?<![\w.-])summary(?![\w-])[^,{]*:active|:active[^,{]*(?<![\w.-])summary(?![\w-])/.test(rule.selector))
    .map((rule) => label(rule));
}

function coarseSixteen(css) {
  return rulesOf(css)
    .filter((rule) => rule.context.includes('@media (pointer: coarse)'))
    .filter((rule) =>
      rule.declarations.some(({ property, value }) => property === 'font-size' && value === '16px'),
    )
    .flatMap((rule) => splitList(rule.selector));
}

const touchControls = [
  '.lp-btn',
  '.lp-need',
  '.lp-prompt-input',
  '.lp-prompt-run',
  '.lp-presets button',
  '.lp-work-actions button',
  '.lp-field input',
  '.lp-field textarea',
];

function coarseTouchTargets(css) {
  return rulesOf(css)
    .filter((rule) => rule.context.includes('@media (pointer: coarse)'))
    .filter((rule) =>
      rule.declarations.some(({ property, value }) => property === 'min-height' && value === '44px'),
    )
    .flatMap((rule) => splitList(rule.selector));
}

function touchControlsBelow44(css) {
  return ruleDeclarations(css, ({ property }) => property === 'min-height')
    .filter(({ rule }) =>
      splitList(rule.selector).some((part) =>
        touchControls.some((control) => part === control || part.endsWith(` ${control}`)),
      ),
    )
    .filter(({ declaration }) => {
      const px = declaration.value.match(/^(\d*\.?\d+)px$/);
      return px && Number(px[1]) < 44;
    })
    .map(({ rule, declaration }) => label(rule, `min-height: ${declaration.value}`));
}

function sourceFiles() {
  return readdirSync(srcDir, { recursive: true })
    .filter((path) => /\.(?:ts|tsx)$/.test(path) && !/\.test\.tsx?$/.test(path))
    .map((path) => ({ path, code: readFileSync(resolve(srcDir, path), 'utf8') }));
}

function stylesheetOffenders(check) {
  return stylesheetPaths.flatMap((path) =>
    check(readFileSync(resolve(srcDir, path), 'utf8')).map((hit) => `${path}: ${hit}`),
  );
}

test('encontra as folhas e os arquivos de código que as regras leem', () => {
  expect(
    stylesheetPaths.every(
      (path) => rulesOf(readFileSync(resolve(srcDir, path), 'utf8')).length > 0,
    ),
  ).toBe(true);
  expect(
    rulesOf(readFileSync(resolve(srcDir, 'site/LandingPage.css'), 'utf8')).length,
  ).toBeGreaterThan(300);
  expect(sourceFiles().length).toBeGreaterThan(40);
});

test('reconhece cada violação numa amostra, para a regra não apodrecer em silêncio', () => {
  expect(transitionsAll('.a { transition: all 1s; }')).toHaveLength(1);
  expect(transitionsAll('.a { transition: opacity 1s, ALL 1s; }')).toHaveLength(0);
  expect(transitionsAll('.a { transition-property: color, all; }')).toHaveLength(1);
  expect(transitionsAll('.a { transition: opacity 1s, transform 1s; }')).toEqual([]);
  expect(easesIn('.a { transition: opacity 1s ease-in; }')).toHaveLength(1);
  expect(easesIn('.a { animation: x 1s ease-in infinite; }')).toHaveLength(1);
  expect(easesIn('.a { transition-timing-function: ease-in; }')).toHaveLength(1);
  expect(easesIn('.a { --ease-pop: ease-in; }')).toHaveLength(1);
  expect(easesIn('.a { transition: opacity 1s ease-in-out; animation: x 1s ease-out; }')).toEqual(
    [],
  );
  expect(scalesFromZero('.a { transform: scale(0); }')).toHaveLength(1);
  expect(scalesFromZero('.a { transform: scale( 0 , 0 ); }')).toHaveLength(1);
  expect(scalesFromZero('.a { scale: 0; }')).toHaveLength(1);
  expect(scalesFromZero('.a { transform: scale(0.97); scale: 0.5; }')).toEqual([]);
  expect(layoutTransitions('.a { transition: width 1s, opacity 1s; }')).toHaveLength(1);
  expect(layoutTransitions('.a { transition-property: margin-left; }')).toHaveLength(1);
  expect(layoutTransitions('@keyframes k { from { height: 0; } }')).toHaveLength(1);
  expect(layoutTransitions('.a { transition: transform 1s, color 1s, background 1s; }')).toEqual(
    [],
  );
  expect(viewportHeightWithoutFallback('.a { min-height: 100vh; }')).toHaveLength(1);
  expect(viewportHeightWithoutFallback('.a { min-height: 100vh; min-height: 100dvh; }')).toEqual(
    [],
  );
  expect(
    viewportHeightWithoutFallback(
      '.a { max-height: calc(100vh - 2rem); max-height: calc(100dvh - 2rem); }',
    ),
  ).toEqual([]);
  expect(postTargetOutsideSupport('.a::details-content { opacity: 1; }')).toHaveLength(1);
  expect(postTargetOutsideSupport('.a { interpolate-size: allow-keywords; }')).toHaveLength(1);
  expect(
    postTargetOutsideSupport(
      '@supports (interpolate-size: allow-keywords) { .a::details-content { opacity: 1; } }',
    ),
  ).toEqual([]);
  expect(hasSelector('.a:has(b) { color: red; }')).toHaveLength(1);
  expect(hasSelector('.a b { color: red; }')).toEqual([]);
  expect(longDurations('.a { transition: opacity 301ms; }')).toHaveLength(1);
  expect(longDurations('.a { animation: x 0.5s ease-out both; }')).toHaveLength(1);
  expect(longDurations('.a { transition-duration: 500ms; }')).toHaveLength(1);
  expect(longDurations('.a { animation-duration: 2s; }')).toHaveLength(1);
  expect(longDurations('.a { transition: opacity 300ms, color 1s; }')).toHaveLength(1);
  expect(longDurations('.a { animation: x 2.4s ease-in-out infinite; }')).toEqual([]);
  expect(longDurations('.a { transition: opacity var(--dur-ui) var(--ease-out); }')).toEqual([]);
  expect(pressesOtherThanScale('.a:active { transform: scale(0.95); }')).toHaveLength(1);
  expect(pressesOtherThanScale('.a:active { transform: scale(0.97); }')).toEqual([]);
  expect(pressesOtherThanScale('.a:active { transform: none; }')).toEqual([]);
  expect(
    pressesWithoutReducedPair('.a:active { transform: scale(0.97); } .b { transform: scale(2); }'),
  ).toEqual(['.a:active']);
  expect(
    pressesWithoutReducedPair(
      `.a:active { transform: scale(0.97); } @media ${reducedMotion} { .a:active { transform: none; opacity: 0.85; } }`,
    ),
  ).toEqual([]);
  expect(
    pressesWithoutReducedPair(
      `.a:active { transform: scale(0.97); } @media ${reducedMotion} { .a:active { transform: scale(0.97); } }`,
    ),
  ).toEqual(['.a:active']);
  expect(
    pressesWithoutReducedPair(
      `.a:active { transform: scale(0.97); } @media ${reducedMotion} { .a:active { transform: none; } }`,
    ),
  ).toEqual(['.a:active']);
  expect(blurWithoutOpaquePair('.a { backdrop-filter: blur(8px); }')).toEqual(['.a']);
  expect(blurWithoutOpaquePair('.a { -webkit-backdrop-filter: blur(8px); }')).toEqual(['.a']);
  expect(blurWithoutOpaquePair('.a { backdrop-filter: none; }')).toEqual([]);
  expect(
    blurWithoutOpaquePair(
      `.a { backdrop-filter: blur(8px); } @media ${reducedTransparency} { .a { background: rgb(1, 2, 3); backdrop-filter: none; } }`,
    ),
  ).toEqual([]);
  expect(
    blurWithoutOpaquePair(
      `.a { backdrop-filter: blur(8px); } @media ${reducedTransparency} { .a { background: rgba(1, 2, 3, 0.9); backdrop-filter: none; } }`,
    ),
  ).toEqual(['.a']);
  expect(
    blurWithoutOpaquePair(
      `.a { backdrop-filter: blur(8px); } @media ${reducedTransparency} { .a { background: rgb(1, 2, 3); } }`,
    ),
  ).toEqual(['.a']);
  expect(pressedSummaries('.lp-faq-item summary:active { transform: scale(0.97); }')).toHaveLength(
    1,
  );
  expect(pressedSummaries('.lp-btn:active { transform: scale(0.97); }')).toEqual([]);
  expect(pressedSummaries('.lp-terminal-summary-link:active { transform: scale(0.97); }')).toEqual(
    [],
  );
  expect(coarseSixteen('@media (pointer: coarse) { .a, .b input { font-size: 16px; } }')).toEqual([
    '.a',
    '.b input',
  ]);
  expect(
    coarseTouchTargets('@media (pointer: coarse) { .a, .b button { min-height: 44px; } }'),
  ).toEqual(['.a', '.b button']);
  expect(coarseTouchTargets('.a { min-height: 44px; }')).toEqual([]);
  expect(
    touchControlsBelow44('@media (max-width: 560px) { .lp-btn { min-height: 40px; } }'),
  ).toHaveLength(1);
  expect(touchControlsBelow44('.lp-prompt-run { min-height: 43.5px; }')).toHaveLength(1);
  expect(
    touchControlsBelow44('@media (max-width: 560px) { .lp-header-actions .lp-btn { min-height: 40px; } }'),
  ).toHaveLength(1);
  expect(
    touchControlsBelow44('.lp-btn { min-height: 44px; } .outro { min-height: 20px; }'),
  ).toEqual([]);
  expect(longDurations('.a { --dur-lenta: 400ms; }')).toHaveLength(1);
  expect(longDurations('.a { --ciclo-status: 2.4s; --dur-ui: 200ms; }')).toEqual([]);
});

test('reconhece animação com deslocamento sem par no movimento reduzido', () => {
  const keyframes =
    '@keyframes sobe { from { transform: translateY(8px); } } @keyframes acende { from { opacity: 0; } }';
  const reduced = `@media ${reducedMotion} { .entra { animation: acende 1s both; } }`;
  expect(unpairedMovingAnimations(`${keyframes} .entra { animation: sobe 1s both; }`)).toEqual([
    '.entra',
  ]);
  expect(
    unpairedMovingAnimations(`${keyframes} .entra { animation: sobe 1s both; } ${reduced}`),
  ).toEqual([]);
  expect(
    unpairedMovingAnimations(
      `${keyframes} .entra { animation: sobe 1s both; } @media ${reducedMotion} { .entra { animation: sobe 1s both; } }`,
    ),
  ).toEqual(['.entra']);
  expect(unpairedMovingAnimations(`${keyframes} .entra { animation: acende 1s both; }`)).toEqual(
    [],
  );
});

test('nenhuma transição usa all: cada uma lista as propriedades', () => {
  expect(stylesheetOffenders(transitionsAll)).toEqual([]);
});

test('nenhuma curva é ease-in puro; ease-in-out e ease-out ficam', () => {
  expect(stylesheetOffenders(easesIn)).toEqual([]);
});

test('nenhuma escala parte de zero', () => {
  expect(stylesheetOffenders(scalesFromZero)).toEqual([]);
});

test('só a altura da resposta do FAQ transiciona uma propriedade de layout', () => {
  expect(stylesheetOffenders(layoutTransitions)).toEqual([
    'site/LandingPage.css: @supports (interpolate-size: allow-keywords) › .lp-faq-item::details-content › block-size',
  ]);
});

test('toda animação com deslocamento ou escala tem par no bloco de movimento reduzido', () => {
  const landing = readFileSync(resolve(srcDir, 'site/LandingPage.css'), 'utf8');
  expect(movingKeyframeNames(landing)).toEqual(
    expect.arrayContaining(['lp-bounce', 'lp-entrada-resumo', 'lp-entrada-veredito']),
  );
  expect(stylesheetOffenders(unpairedMovingAnimations)).toEqual([]);
});

test('nenhuma transição passa de 300 ms, e só o indicador contínuo (infinite) fica de fora', () => {
  expect(stylesheetOffenders(longDurations)).toEqual([]);
});

test('a pressão é scale(0.97), e o summary do FAQ não tem :active', () => {
  expect(stylesheetOffenders(pressesOtherThanScale)).toEqual([]);
  expect(stylesheetOffenders(pressedSummaries)).toEqual([]);
});

test('toda pressão com escala tem par no bloco de movimento reduzido, que só deixa a opacidade', () => {
  expect(stylesheetOffenders(pressesWithoutReducedPair)).toEqual([]);
});

test('todo backdrop-filter tem par opaco e sem desfoque em prefers-reduced-transparency', () => {
  expect(stylesheetOffenders(blurWithoutOpaquePair)).toEqual([]);
});

test('toda altura de viewport em 100vh traz o par em 100dvh logo depois', () => {
  expect(stylesheetOffenders(viewportHeightWithoutFallback)).toEqual([]);
});

test('recurso de CSS posterior a 2021 só entra dentro do @supports do interpolate-size', () => {
  expect(stylesheetOffenders(postTargetOutsideSupport)).toEqual([]);
  expect(stylesheetOffenders(hasSelector)).toEqual([]);
});

test('campos de texto chegam a 16 px em ponteiro grosso', () => {
  const covered = stylesheetOffenders(coarseSixteen).map((hit) => hit.replace(/^[^:]+: /, ''));
  expect(covered).toEqual(
    expect.arrayContaining(['.lp-prompt-input', '.lp-field input', '.lp-field textarea']),
  );
});

test('todo controle tocável chega a 44 px de altura em ponteiro grosso, e nenhum fixa menos', () => {
  const covered = stylesheetOffenders(coarseTouchTargets).map((hit) => hit.replace(/^[^:]+: /, ''));
  expect(covered).toEqual(expect.arrayContaining(touchControls));
  expect(stylesheetOffenders(touchControlsBelow44)).toEqual([]);
});

test('o código não usa Intl.PluralRules nem "(s)" em texto, porque o zero vai no plural', () => {
  const offenders = sourceFiles().flatMap(({ path, code }) => [
    ...(/Intl\.PluralRules/.test(code) ? [`${path}: Intl.PluralRules`] : []),
    ...[...code.matchAll(/[\p{L}]\(s\)/gu)].map(([hit]) => `${path}: ${hit}`),
  ]);
  expect(offenders).toEqual([]);
});

test('o código não usa o atributo style, que a CSP do HTML embutido não deixa passar', () => {
  const offenders = sourceFiles().flatMap(({ path, code }) =>
    [...code.matchAll(/\bstyle=\{/g)].map(() => `${path}: style={`),
  );
  expect(offenders).toEqual([]);
});

test('todo input e textarea declara name', () => {
  const tags = sourceFiles().flatMap(({ path, code }) =>
    [...code.matchAll(/<(?:input|textarea)\b[\s\S]*?(?:\/>|<\/textarea>)/g)].map(([tag]) => ({ path, tag })),
  );
  expect(tags.length).toBeGreaterThanOrEqual(5);
  expect(tags.filter(({ tag }) => !/\bname=/.test(tag)).map(({ path }) => path)).toEqual([]);
});

test('o pacote não traz biblioteca de animação nem de toast', () => {
  const manifest = JSON.parse(readFileSync(resolve(srcDir, '../package.json'), 'utf8'));
  const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  const banned = ['motion', 'framer-motion', '@base-ui/react', '@number-flow/react', 'sonner'];
  expect(names.filter((name) => banned.includes(name))).toEqual([]);
});

test('a largura das media queries vem em em, para acompanhar a fonte padrão do navegador', () => {
  const pxQueries = (css) => [...css.matchAll(/\((?:max|min)-width:\s*[\d.]+px\)/g)].map(([query]) => query);
  expect(pxQueries('@media (max-width: 900px) { .a { color: red; } }')).toEqual(['(max-width: 900px)']);
  expect(pxQueries('@media (max-width: 56.25em) { .a { max-width: 900px; } }')).toEqual([]);
  expect(stylesheetOffenders(pxQueries)).toEqual([]);
  const media = sourceFiles().flatMap(({ path, code }) => pxQueries(code).map((query) => `${path}: ${query}`));
  expect(media).toEqual([]);
});
