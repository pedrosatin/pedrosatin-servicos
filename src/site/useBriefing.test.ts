// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import { briefingWhatsAppUrl } from '../lib/message';
import { useBriefing } from './useBriefing';

const iniciar = () => renderHook((site: string | undefined) => useBriefing(site), {
  initialProps: 'a.example',
});

test('leva o segundo site e seu diagnóstico para o WhatsApp', () => {
  const { result, rerender } = iniciar();
  rerender(undefined);
  rerender('b.example');
  const url = briefingWhatsAppUrl(result.current[0], {
    domain: 'b.example', findings: [], verdict: { kind: 'scored', value: 100, label: 'Bem resolvido' },
    dns: null, email: null, registration: null, content: null, pagespeed: null,
    pagespeedError: null, contentError: null,
  });
  const texto = new URL(url).searchParams.get('text');
  expect(texto).toContain('Site atual: b.example');
  expect(texto).toContain('Resultado do diagnóstico: 100/100');
});

test('preserva o endereço digitado mesmo se uma análise intermediária coincide com ele', () => {
  const { result, rerender } = iniciar();
  act(() => result.current[1]({ ...result.current[0], currentSite: 'manual.example' }));
  rerender('manual.example');
  rerender('b.example');
  expect(result.current[0].currentSite).toBe('manual.example');
});
