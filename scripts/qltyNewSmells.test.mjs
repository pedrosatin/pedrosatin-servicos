import { describe, expect, it } from 'vitest';
import { parseRenames } from './gitBase.mjs';
import { findNewSmells } from './qltyNewSmells.mjs';

const smell = (ruleId, uri, text, properties) => ({
  ruleId,
  message: { text },
  locations: [{ physicalLocation: { artifactLocation: { uri }, region: { startLine: 1 } } }],
  ...(properties ? { properties } : {}),
});

const complexa = (uri, count) =>
  smell('qlty:function-complexity', uri, `Function with high complexity (count = ${count}): f`);

describe('findNewSmells', () => {
  it('deixa passar smell que melhorou ou manteve a contagem, e acusa piora', () => {
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('a.ts', 18)])).toEqual([]);
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('a.ts', 19)])).toEqual([]);
    const pior = complexa('a.ts', 25);
    expect(findNewSmells([complexa('a.ts', 19)], [pior])).toEqual([pior]);
  });

  it('acusa smell em arquivo que não o tinha', () => {
    const novo = complexa('b.ts', 19);
    expect(findNewSmells([complexa('a.ts', 19)], [complexa('a.ts', 19), novo])).toEqual([novo]);
  });

  it('acusa bloco duplicado a mais no mesmo arquivo', () => {
    const copia = smell('qlty:similar-code', 'a.ts', 'Found 18 lines of similar code', {
      structural_hash: 'hash-a',
    });
    expect(findNewSmells([copia], [copia, copia])).toHaveLength(1);
  });

  it('acusa bloco duplicado novo mesmo quando substitui um antigo no mesmo arquivo', () => {
    const antigo = smell('qlty:similar-code', 'a.ts', 'Found 18 lines of similar code', {
      structural_hash: 'hash-old',
    });
    const novo = smell('qlty:similar-code', 'a.ts', 'Found 18 lines of similar code', {
      structural_hash: 'hash-new',
    });
    expect(findNewSmells([antigo], [novo])).toEqual([novo]);
  });

  it('trata arquivo renomeado (inclusive com espaço no nome) como o mesmo arquivo', () => {
    const renames = parseRenames('R100\0old name.ts\0new name.ts\0M\0c.ts\0');
    expect(
      findNewSmells([complexa('old%20name.ts', 19)], [complexa('new%20name.ts', 19)], renames),
    ).toEqual([]);
  });
});
