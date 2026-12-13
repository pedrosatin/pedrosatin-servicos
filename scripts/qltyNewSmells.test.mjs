import { describe, expect, it } from 'vitest';
import { findNewSmells, parseRenames } from './qltyNewSmells.mjs';

const smell = (ruleId, uri, text) => ({
  ruleId,
  message: { text },
  locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: 1 } } }],
});

const complexa = (uri, count) =>
  smell('qlty:function-complexity', uri, `Function with high complexity (count = ${count}): f`);

describe('findNewSmells', () => {
  it('ignora smell que já existia, mesmo com outra contagem', () => {
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('a.ts', 25)])).toEqual([]);
  });

  it('acusa smell em arquivo que não o tinha', () => {
    const novo = complexa('b.ts', 19);
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('a.ts', 19), novo])).toEqual([novo]);
  });

  it('acusa bloco duplicado a mais no mesmo arquivo', () => {
    const copia = smell('qlty:similar-code', 'a.ts', 'Found 18 lines of similar code');
    expect(findNewSmells([copia], [copia, copia])).toHaveLength(1);
  });

  it('trata arquivo renomeado como o mesmo arquivo', () => {
    const renames = parseRenames('R100\ta.ts\tb.ts\nM\tc.ts');
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('b.ts', 19)], renames)).toEqual([]);
  });
});
