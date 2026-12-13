import { describe, expect, it } from 'vitest';
import {
  extractCssComments,
  extractJsComments,
  extractTomlComments,
  isException,
} from './check-comments.mjs';

describe('commentExtractors', () => {
  it('extrai comentários de linha e bloco em JS ignorando strings e regex', () => {
    const sample = [
      'const url = "https://example.com//not-a-comment";',
      'const re = /foo\\/\\*bar\\*\\//g;',
      'const a = 1; // linha',
      '/* bloco',
      '   duas linhas */',
    ].join('\n');

    const comments = extractJsComments(sample);

    expect(comments).toHaveLength(2);
    expect(comments[0]).toMatchObject({ start: 3, end: 3, kind: 'line', text: '// linha', lines: 1 });
    expect(comments[1]).toMatchObject({ start: 4, end: 5, kind: 'block', lines: 2 });
  });

  it('extrai comentários dentro de interpolações de template literal', () => {
    const sample = ['const x = `texto // nao eh $', '{/* dentro */ a + `// tambem nao`}`;'].join('');

    const comments = extractJsComments(sample);

    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ kind: 'block', text: '/* dentro */' });
  });

  it('extrai comentários CSS ignorando strings', () => {
    const sample = '.a { content: "/* falso */"; } /* real */';

    const comments = extractCssComments(sample);

    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ kind: 'block', text: '/* real */' });
  });

  it('extrai comentários TOML ignorando # dentro de strings', () => {
    const sample = ['url = "https://site/#ancora"', 'name = "ok" # real'].join('\n');

    const comments = extractTomlComments(sample);

    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ start: 2, kind: 'line', text: '# real' });
  });

  it('classifica exceções permitidas vs comentários acionáveis', () => {
    expect(isException('#!/usr/bin/env node', 1)).toBe(true);
    expect(isException('// @vitest-environment jsdom', 1)).toBe(true);
    expect(isException('/** @param {string} x */', 10)).toBe(true);
    expect(isException('// SPDX-License-Identifier: MIT', 2)).toBe(true);
    expect(isException('// comentário comum', 10)).toBe(false);
  });
});
