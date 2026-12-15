import { describe, expect, test } from 'vitest';
import { FAQ_ITEMS } from './faq';
import {
  FAQ_PUBLICAR_LOVABLE,
  META_PUBLICAR_LOVABLE,
  PATH_PUBLICAR_LOVABLE,
  URL_PUBLICAR_LOVABLE,
} from './publicarLovable';

describe('metadados da página Publicar app do Lovable', () => {
  test('title cabe em 60 caracteres e description em 155', () => {
    expect(META_PUBLICAR_LOVABLE.title.length).toBeLessThanOrEqual(60);
    expect(META_PUBLICAR_LOVABLE.description.length).toBeLessThanOrEqual(155);
  });

  test('o canonical tem barra final, como o Cloudflare Pages serve a pasta', () => {
    expect(PATH_PUBLICAR_LOVABLE).toBe('/publicar-app-lovable/');
    expect(URL_PUBLICAR_LOVABLE).toBe('https://servicos.pedrosatin.com/publicar-app-lovable/');
  });

  test('o FAQ da página tem de 4 a 5 perguntas, nenhuma repetida da home', () => {
    expect(FAQ_PUBLICAR_LOVABLE.length).toBeGreaterThanOrEqual(4);
    expect(FAQ_PUBLICAR_LOVABLE.length).toBeLessThanOrEqual(5);
    const perguntasDaHome = new Set(FAQ_ITEMS.map((item) => item.q));
    for (const item of FAQ_PUBLICAR_LOVABLE) {
      expect(perguntasDaHome.has(item.q)).toBe(false);
    }
  });

  test('o FAQ da home aponta para a página', () => {
    const respostas = FAQ_ITEMS.flatMap((item) => item.a);
    expect(respostas.some((r) => r.includes(URL_PUBLICAR_LOVABLE))).toBe(true);
  });
});
