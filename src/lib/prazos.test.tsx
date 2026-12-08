// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FAQ_ITEMS } from './faq';
import {
  ETAPAS_DEPOIS,
  PRAZO_DEPLOY,
  PRAZO_RESPOSTA,
  TEXTO_NOTA_FORMULARIO,
  TEXTO_PRAZO_LEVANTAMENTO,
} from './prazos';
import { TermsSection } from '../site/components/TermsSection';
import { RequestSection } from '../site/components/RequestSection';

describe('prazos', () => {
  test('nenhum texto de prazo na landing promete horário comercial', () => {
    const textos = [
      PRAZO_RESPOSTA,
      TEXTO_NOTA_FORMULARIO,
      TEXTO_PRAZO_LEVANTAMENTO,
      PRAZO_DEPLOY,
      ...ETAPAS_DEPOIS.flatMap((etapa) => [etapa.etapa, etapa.prazo, etapa.voceFaz]),
      ...FAQ_ITEMS.flatMap((item) => [item.q, ...item.a]),
    ].join('\n');

    expect(textos.toLowerCase()).not.toContain('horário comercial');

    const { container } = render(
      <>
        <TermsSection />
        <RequestSection
          briefing={{ name: '', activity: '', need: '', currentSite: '', notes: '' }}
          onChange={() => {}}
          result={null}
        />
      </>,
    );
    expect((container.textContent ?? '').toLowerCase()).not.toContain('horário comercial');
  });

  test('formulário, etapas e FAQ leem a mesma fonte nos trechos compartilhados', () => {
    const faq = FAQ_ITEMS.find((item) => item.q.startsWith('Em quanto tempo'));
    expect(faq).toBeDefined();
    const textoFaq = faq!.a.join(' ');

    expect(TEXTO_NOTA_FORMULARIO).toContain(PRAZO_RESPOSTA);
    expect(TEXTO_PRAZO_LEVANTAMENTO).toContain(PRAZO_RESPOSTA);
    expect(ETAPAS_DEPOIS[0]!.prazo).toBe(TEXTO_PRAZO_LEVANTAMENTO);
    expect(textoFaq).toContain(PRAZO_RESPOSTA);
    expect(textoFaq).toContain(PRAZO_DEPLOY);
  });
});
