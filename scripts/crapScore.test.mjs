import { describe, expect, it } from 'vitest';
import {
  coverageOf,
  crapScore,
  lineCoverage,
  parseLcov,
  renderReport,
  scoreFunctions,
  toFunction,
} from './crapScore.mjs';

const lcov = parseLcov(
  [
    'TN:',
    'SF:a.ts',
    'FN:1,outer',
    'FN:2,inner',
    'FNDA:3,outer',
    'FNDA:0,inner',
    'DA:1,3',
    'DA:2,3',
    'DA:3,0',
    'DA:5,3',
    'end_of_record',
  ].join('\n'),
);

const fn = (line, endLine, extra = {}) => ({
  file: 'a.ts',
  name: 'f',
  complexity: 4,
  line,
  endLine,
  start: line * 100,
  end: endLine * 100 + 99,
  ...extra,
});

describe('crapScore', () => {
  it('aplica a fórmula nos extremos e no meio', () => {
    expect(crapScore(5, 1)).toBe(5);
    expect(crapScore(5, 0)).toBe(30);
    expect(crapScore(4, 0.5)).toBe(6);
  });
});

describe('coverageOf', () => {
  const outer = fn(1, 6);
  const inner = fn(2, 4);

  it('não conta o miolo de função aninhada na função de fora', () => {
    expect(coverageOf(outer, [outer, inner], lcov.get('a.ts'))).toBe(1);
  });

  it('zera a função declarada que nunca foi chamada', () => {
    expect(coverageOf(inner, [outer, inner], lcov.get('a.ts'))).toBe(0);
  });

  it('usa a fração de linhas executadas', () => {
    expect(coverageOf(fn(3, 5), [], lcov.get('a.ts'))).toBe(0.5);
  });

  it('zera arquivo ausente do LCOV', () => {
    expect(coverageOf(outer, [outer], undefined)).toBe(0);
  });
});

describe('toFunction', () => {
  it('converte o offset em bytes para as linhas e acha o nome da arrow', () => {
    const source = Buffer.from('// é\nconst soma = async (a) => {\n  return a;\n};\n');
    const offset = source.indexOf('async');
    const diagnostic = {
      filename: 'a.ts',
      message: 'function has a complexity of 1. Maximum allowed is 0.',
      labels: [{ span: { offset, length: source.lastIndexOf('}') + 1 - offset, line: 2 } }],
    };
    expect(toFunction(diagnostic, source)).toMatchObject({
      name: 'soma',
      complexity: 1,
      line: 2,
      endLine: 4,
    });
  });
});

describe('relatório', () => {
  it('ordena pelo CRAP e marca o que passa de 30', () => {
    const scored = scoreFunctions(
      [fn(5, 5, { name: 'ok' }), fn(3, 3, { name: 'ruim', complexity: 8 })],
      lcov,
    );
    const report = renderReport(scored, lineCoverage(lcov, ['a.ts']));
    expect(scored.map(({ name }) => name)).toEqual(['ruim', 'ok']);
    expect(report).toContain('Cobertura de linhas: 75.0%. CRAP > 30: 1.');
    expect(report).toContain('| ⚠️ 72.0 | 8 | 0.0% | `ruim` | a.ts:3 |');
  });
});
