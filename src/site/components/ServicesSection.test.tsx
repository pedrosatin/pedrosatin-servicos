// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, describe, test, vi } from 'vitest';
import { ServicesSection } from './ServicesSection';
import { NEEDS, NEED_OPTIONS, NOTA_DOS_PRECOS, SERVICES } from '../../lib/services';

describe('ServicesSection', () => {
  test('renders the section with correct id and headers', () => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);
    const section = container.querySelector('section');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('id')).toBe('resolvo');
    expect(section?.className).toBe('lp-services');

    const h2 = container.querySelector('h2');
    expect(h2?.textContent).toBe('O que eu resolvo');
    expect(container.querySelector('.lp-h2-sub')).toBeNull();
  });

  test('renders the correct number of service articles based on SERVICES constant', () => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);
    const articles = container.querySelectorAll('article');
    expect(articles).toHaveLength(SERVICES.length);
  });

  test('renders article content correctly with padded index', () => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);
    const articles = container.querySelectorAll('article');

    const firstArticle = articles[0];
    expect(firstArticle?.querySelector('.lp-service-index')?.textContent).toBe('01');
    expect(firstArticle?.querySelector('h3')?.textContent).toBe(SERVICES[0]?.title);
    expect(firstArticle?.querySelector('p')?.textContent).toBe(SERVICES[0]?.body);
  });

  test('cada card traz o link "Quero resolver isso" para o formulário', () => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);

    const links = container.querySelectorAll('article a.lp-service-cta');
    expect(links).toHaveLength(6);
    links.forEach((link) => {
      expect(link).toHaveAttribute('href', '#atendimento');
      expect(link).toHaveTextContent('Quero resolver isso');
    });
  });

  test.each(SERVICES.map((service) => [service.title, service.need]))(
    'o card "%s" marca a necessidade "%s" e não segue o href',
    (title, need) => {
      const onQueroResolver = vi.fn();
      render(<ServicesSection onQueroResolver={onQueroResolver} />);

      const link = screen.getByRole('link', { name: `Quero resolver isso: ${title}` });
      const seguiuHref = fireEvent.click(link);

      expect(seguiuHref).toBe(false);
      expect(onQueroResolver).toHaveBeenCalledExactlyOnceWith(need);
    },
  );

  test('mapeia os 6 cards para necessidades que o formulário oferece', () => {
    expect(SERVICES.map((service) => service.need)).toEqual([
      NEEDS.publicar,
      NEEDS.bugs,
      NEEDS.integrar,
      NEEDS.integrar,
      NEEDS.lento,
      NEEDS.google,
    ]);
    SERVICES.forEach((service) => expect(NEED_OPTIONS).toContain(service.need));
  });

  test('os títulos dos cards usam linguagem comum', () => {
    render(<ServicesSection onQueroResolver={vi.fn()} />);

    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Colocar seu site no ar com endereço próprio',
      'Consertar o que quebrou',
      'Guardar dados e ter login de usuários',
      'Receber pagamentos por Pix e cartão',
      'Site rápido no celular',
      'Aparecer no Google',
    ]);
  });

  test('cada card mostra o valor inicial aprovado, e a nota separa domínio e hospedagem', () => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);

    const precos = [...container.querySelectorAll('article')].map((card) => [
      card.querySelector('h3')?.textContent,
      card.querySelector('.lp-service-price')?.textContent,
    ]);
    expect(precos).toEqual([
      ['Colocar seu site no ar com endereço próprio', 'a partir de R$ 450'],
      ['Consertar o que quebrou', 'a partir de R$ 600'],
      ['Guardar dados e ter login de usuários', 'a partir de R$ 1.500'],
      ['Receber pagamentos por Pix e cartão', 'a partir de R$ 1.500'],
      ['Site rápido no celular', 'a partir de R$ 900'],
      ['Aparecer no Google', 'a partir de R$ 900'],
    ]);
    expect(screen.getByText(NOTA_DOS_PRECOS)).toHaveTextContent('Domínio e hospedagem ficam à parte');
  });

  test.each([
    [0, ['Deploy', 'DNS', 'SSL']],
    [1, ['TypeScript', 'React']],
    [2, ['PostgreSQL', 'Supabase']],
    [3, ['Stripe', 'Mercado Pago', 'webhooks']],
    [4, ['Core Web Vitals']],
    [5, ['SEO técnico', 'Sitemap', 'Open Graph']],
  ] as Array<[number, string[]]>)('o corpo do card %i mantém o detalhe técnico', (indice, termos) => {
    const { container } = render(<ServicesSection onQueroResolver={vi.fn()} />);

    const corpo = container.querySelectorAll('article')[indice]?.querySelector('p')?.textContent ?? '';
    termos.forEach((termo) => expect(corpo).toContain(termo));
  });
});

