// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { comportamentoDaRolagem } from './rolagem';

describe('comportamentoDaRolagem', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('rola suave quando o navegador não informa preferência', () => {
    vi.stubGlobal('matchMedia', undefined);

    expect(comportamentoDaRolagem()).toBe('smooth');
  });

  test('rola suave quando o movimento não está reduzido', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));

    expect(comportamentoDaRolagem()).toBe('smooth');
  });

  test('rola sem animação quando o sistema pede movimento reduzido', () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', matchMedia);

    expect(comportamentoDaRolagem()).toBe('auto');
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });
});
