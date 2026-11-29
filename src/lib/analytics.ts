import { AUDIT_ENDPOINT } from './config';

export type WhatsAppEvent = 'whatsapp_result_click' | 'whatsapp_form_click';

export const countWhatsAppClick = (event: WhatsAppEvent): void => {
  if (event !== 'whatsapp_result_click' && event !== 'whatsapp_form_click') return;
  try {
    void fetch(`${AUDIT_ENDPOINT.replace(/\/$/, '')}/events`, {
      method: 'POST',
      body: event,
      keepalive: true,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }).catch(() => {});
  } catch {
  }
};
