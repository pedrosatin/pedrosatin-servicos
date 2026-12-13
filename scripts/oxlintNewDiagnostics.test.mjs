import { describe, expect, it } from 'vitest';
import { findNewDiagnostics, parseReport } from './oxlintNewDiagnostics.mjs';

const diagnostic = (code, filename, message, line = 1) => ({
  code,
  filename,
  message,
  severity: 'warning',
  labels: [{ span: { line } }],
});

const assercao = (filename, line) =>
  diagnostic('typescript(no-unnecessary-type-assertion)', filename, 'Asserção desnecessária.', line);

const longa = (lines, name = 'extrai') =>
  diagnostic(
    'eslint(max-lines-per-function)',
    'a.ts',
    `The function \`${name}\` has too many lines (${lines}). Maximum allowed is 80.`,
  );

describe('findNewDiagnostics', () => {
  it('ignora aviso antigo que só mudou de linha', () => {
    expect(findNewDiagnostics([assercao('a.ts', 3)], [assercao('a.ts', 30)])).toEqual([]);
  });

  it('acusa aviso novo mesmo quando outro, de outro arquivo, foi corrigido', () => {
    const novo = assercao('b.ts');
    expect(findNewDiagnostics([assercao('a.ts')], [novo])).toEqual([novo]);
  });

  it('acusa ocorrência a mais no mesmo arquivo', () => {
    expect(
      findNewDiagnostics([assercao('a.ts')], [assercao('a.ts'), assercao('a.ts', 9)]),
    ).toHaveLength(1);
  });

  it('deixa passar métrica que melhorou ou ficou igual', () => {
    expect(findNewDiagnostics([longa(120)], [longa(95)])).toEqual([]);
    expect(findNewDiagnostics([longa(120)], [longa(120)])).toEqual([]);
  });

  it('acusa métrica que piorou', () => {
    const pior = longa(121);
    expect(findNewDiagnostics([longa(120)], [pior])).toEqual([pior]);
  });

  it('compara cada função anônima com um valor próprio da base', () => {
    expect(findNewDiagnostics([longa(200), longa(90)], [longa(130), longa(89)])).toEqual([]);
    expect(findNewDiagnostics([longa(200), longa(90)], [longa(201), longa(80)])).toHaveLength(1);
  });

  it('não confunde número no nome da função com a medida', () => {
    const novo = longa(90, 'passo2');
    expect(findNewDiagnostics([longa(90, 'passo1')], [novo])).toEqual([novo]);
  });

  it('trata arquivo renomeado como o mesmo arquivo', () => {
    const renames = new Map([['b.ts', 'a.ts']]);
    expect(findNewDiagnostics([assercao('a.ts')], [assercao('b.ts')], renames)).toEqual([]);
  });
});

describe('parseReport', () => {
  it('falha quando o Oxlint não analisou arquivo algum', () => {
    expect(() => parseReport('{"diagnostics":[],"number_of_files":0}')).toThrow('nenhum arquivo');
  });
});
