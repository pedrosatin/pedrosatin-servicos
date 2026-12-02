import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const mouseOnly = '(hover: hover) and (pointer: fine)';

function unguardedHovers(rules, guarded = false) {
  const selectors = [];
  for (const rule of rules) {
    if (!guarded && /:hover\b/i.test(rule.selectorText ?? '')) {
      selectors.push(rule.selectorText);
    }
    if (rule.cssRules) {
      const mouseMedia = rule.type === CSSRule.MEDIA_RULE && rule.conditionText === mouseOnly;
      selectors.push(...unguardedHovers(rule.cssRules, guarded || mouseMedia));
    }
  }
  return selectors;
}

test('restricts hover in the landing and global styles to a fine pointer that can hover', () => {
  const violations = ['LandingPage.css', '../index.css'].flatMap((file) => {
    const style = document.createElement('style');
    style.textContent = readFileSync(resolve(import.meta.dirname, file), 'utf8');
    document.head.append(style);
    try {
      return unguardedHovers(style.sheet.cssRules).map((selector) => `${file}: ${selector}`);
    } finally {
      style.remove();
    }
  });

  expect(violations).toEqual([]);
});
