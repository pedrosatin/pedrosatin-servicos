import { afterEach, expect, it, vi } from 'vitest';
import { AUDIT_ENDPOINT } from './config';
import { countWhatsAppClick, type WhatsAppEvent } from './analytics';

afterEach(() => vi.unstubAllGlobals());

it.each(['whatsapp_result_click', 'whatsapp_form_click'] as const)('envia somente %s sem credenciais nem referrer', (event) => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  countWhatsAppClick(event);
  expect(fetch.mock.calls).toEqual([[`${AUDIT_ENDPOINT}/events`, {
    method: 'POST', body: event, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
  }]]);
});

it('recusa evento inválido mesmo fora do TypeScript', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  countWhatsAppClick('audit_started' as WhatsAppEvent);
  expect(fetch).not.toHaveBeenCalled();
});

it('tolera falha síncrona e rejeição de rede', async () => {
  vi.stubGlobal('fetch', () => { throw new Error('offline'); });
  expect(() => countWhatsAppClick('whatsapp_form_click')).not.toThrow();
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  expect(() => countWhatsAppClick('whatsapp_result_click')).not.toThrow();
  await Promise.resolve();
});
