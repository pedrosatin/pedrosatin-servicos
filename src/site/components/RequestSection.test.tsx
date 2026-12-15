// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Briefing } from '../../lib/message';
import { FAQ_ITEMS } from '../../lib/faq';
import {
  ETAPAS_DEPOIS,
  PRAZO_DEPLOY,
  PRAZO_RESPOSTA,
  TEXTO_NOTA_FORMULARIO,
  TEXTO_PRAZO_LEVANTAMENTO,
} from '../../lib/prazos';
import { NEEDS } from '../../lib/services';
import {
  ID_CAMPO_ATIVIDADE,
  ID_CAMPO_LINK,
  ID_CAMPO_NOME,
  ID_CAMPO_NOTAS,
} from '../fieldIds';
import { RequestSection } from './RequestSection';

const Formulario = () => {
  const [briefing, setBriefing] = useState<Briefing>({
    name: '',
    activity: '',
    need: '',
    currentSite: '',
    notes: '',
  });
  return <RequestSection briefing={briefing} onChange={setBriefing} result={null} />;
};

describe('RequestSection: necessidades', () => {
  test('agrupa as opções sob o título do passo', () => {
    render(<Formulario />);

    const grupo = screen.getByRole('group', { name: 'Do que você precisa' });
    expect(grupo.querySelectorAll('button[aria-pressed]')).toHaveLength(9);
  });

  test('"Quero que meu site apareça no Google" vem antes de "Ainda não sei", que fica por último', () => {
    render(<Formulario />);

    const grupo = screen.getByRole('group', { name: 'Do que você precisa' });
    const textos = Array.from(grupo.querySelectorAll('button')).map((b) => b.textContent);

    expect(textos.slice(-2)).toEqual([NEEDS.google, NEEDS.naoSei]);
  });

  test.each([
    'Ainda não tenho site',
    'Tenho um site antigo e quero refazer ou corrigir',
  ])('permite escolher "%s" e abrir o WhatsApp sem informar um link', (necessidade) => {
    render(<Formulario />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome' }), { target: { value: 'Ana' } });

    const opcao = screen.getByRole('button', { name: necessidade });
    fireEvent.click(opcao);

    expect(opcao).toHaveAttribute('aria-pressed', 'true');
    const link = screen.getByRole('link', { name: 'Abrir WhatsApp com esta mensagem' });
    const mensagem = new URL(link.getAttribute('href')!).searchParams.get('text');
    expect(mensagem).toContain(`Necessidade: ${necessidade}.`);
    expect(mensagem).not.toContain('Link / Site atual:');
    expect(mensagem).not.toContain('projetos com IA');
  });

  test('aria-pressed acompanha a opção escolhida', () => {
    render(<Formulario />);
    const bugs = screen.getByRole('button', { name: /está com bugs/ });
    const lento = screen.getByRole('button', { name: /lento ou quebrado/ });

    expect(bugs).toHaveAttribute('aria-pressed', 'false');
    expect(lento).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(bugs);
    expect(bugs).toHaveAttribute('aria-pressed', 'true');
    expect(lento).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(lento);
    expect(bugs).toHaveAttribute('aria-pressed', 'false');
    expect(lento).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('RequestSection: o que acontece depois', () => {
  const etapas = () => {
    render(<Formulario />);
    const lista = screen.getByRole('list');
    return within(lista).getAllByRole('listitem');
  };

  test('mantém os 3 passos numa lista ordenada', () => {
    const itens = etapas();

    expect(screen.getByRole('list').tagName).toBe('OL');
    expect(itens).toHaveLength(3);
  });

  test.each([
    [
      0,
      'Levantamento',
      TEXTO_PRAZO_LEVANTAMENTO,
      'manda o link ou descreve o projeto',
    ],
    [1, 'Orçamento', 'junto com o levantamento', 'aprova o escopo escrito e o valor'],
    [
      2,
      'Execução e entrega',
      `deploy em ${PRAZO_DEPLOY}; demais serviços, o prazo do orçamento`,
      'cria as contas no seu nome (domínio, hospedagem) e me dá acesso',
    ],
  ])('passo %i (%s) mostra o prazo e o que o cliente faz', (indice, titulo, prazo, voceFaz) => {
    const item = etapas()[indice]!;

    expect(within(item).getByText(titulo)).toBeInTheDocument();
    expect(within(item).getByText('Prazo').nextElementSibling).toHaveTextContent(prazo);
    expect(within(item).getByText('Você faz').nextElementSibling).toHaveTextContent(voceFaz);
  });

  test('renderiza dois termos e duas definições no primeiro passo', () => {
    const item = etapas()[0]!;

    expect(item.querySelectorAll('dt')).toHaveLength(2);
    expect(item.querySelectorAll('dd')).toHaveLength(2);
  });

  test('a nota do formulário, as etapas e o FAQ leem a mesma fonte de prazos', () => {
    const itens = etapas();
    const faq = FAQ_ITEMS.find((item) => item.q.startsWith('Em quanto tempo'))!;
    const textoFaq = faq.a.join(' ');

    expect(screen.getByText(TEXTO_NOTA_FORMULARIO)).toBeInTheDocument();
    expect(TEXTO_NOTA_FORMULARIO).toContain(PRAZO_RESPOSTA);
    expect(ETAPAS_DEPOIS[0]!.prazo).toBe(TEXTO_PRAZO_LEVANTAMENTO);
    expect(TEXTO_PRAZO_LEVANTAMENTO).toContain(PRAZO_RESPOSTA);
    expect(screen.getByText(TEXTO_PRAZO_LEVANTAMENTO)).toBeInTheDocument();
    expect(textoFaq).toContain(PRAZO_RESPOSTA);
    expect(textoFaq).toContain(PRAZO_DEPLOY);
    expect(itens[2]!).toHaveTextContent(PRAZO_DEPLOY);
  });
});

describe('RequestSection: campo de atividade', () => {
  test('o exemplo do campo evita sigla técnica', () => {
    render(<Formulario />);

    const campo = screen.getByRole('textbox', { name: 'Atividade ou projeto' });
    expect(campo).toHaveAttribute('placeholder', 'app feito com IA, sistema, clínica, loja virtual');
  });
});

describe('RequestSection: atributos dos campos para celular e preenchimento', () => {
  test('Link do projeto pede teclado de endereço sem capitalização nem corretor', () => {
    render(<Formulario />);

    const campo = screen.getByRole('textbox', { name: 'Link do projeto ou site atual (opcional)' });
    expect(campo).toHaveAttribute('name', 'link');
    expect(campo).toHaveAttribute('inputmode', 'url');
    expect(campo).toHaveAttribute('autocapitalize', 'off');
    expect(campo).toHaveAttribute('autocorrect', 'off');
    expect(campo).toHaveAttribute('spellcheck', 'false');
    expect(campo).toHaveAttribute('autocomplete', 'url');
  });

  test('todos os quatro campos têm name e autocomplete adequado', () => {
    render(<Formulario />);

    const nome = screen.getByRole('textbox', { name: 'Nome' });
    const atividade = screen.getByRole('textbox', { name: 'Atividade ou projeto' });
    const link = screen.getByRole('textbox', { name: 'Link do projeto ou site atual (opcional)' });
    const notas = screen.getByRole('textbox', { name: 'Algo que eu deva saber antes' });

    expect(nome).toHaveAttribute('name', 'nome');
    expect(nome).toHaveAttribute('autocomplete', 'name');
    expect(atividade).toHaveAttribute('name', 'atividade');
    expect(atividade).toHaveAttribute('autocomplete', 'off');
    expect(link).toHaveAttribute('name', 'link');
    expect(link).toHaveAttribute('autocomplete', 'url');
    expect(notas).toHaveAttribute('name', 'notas');
    expect(notas).toHaveAttribute('autocomplete', 'off');
  });

  test('todos os quatro campos têm id estável para rótulo e foco programático', () => {
    render(<Formulario />);

    expect(screen.getByRole('textbox', { name: 'Nome' })).toHaveAttribute('id', ID_CAMPO_NOME);
    expect(screen.getByRole('textbox', { name: 'Atividade ou projeto' })).toHaveAttribute(
      'id',
      ID_CAMPO_ATIVIDADE,
    );
    expect(
      screen.getByRole('textbox', { name: 'Link do projeto ou site atual (opcional)' }),
    ).toHaveAttribute('id', ID_CAMPO_LINK);
    expect(screen.getByRole('textbox', { name: 'Algo que eu deva saber antes' })).toHaveAttribute(
      'id',
      ID_CAMPO_NOTAS,
    );
  });
});


afterEach(() => vi.unstubAllGlobals());

test('clique do formulário não envia os dados preenchidos nem impede o WhatsApp', () => {
  const fetch = vi.fn().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetch);
  render(<Formulario />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Nome' }), { target: { value: 'Ana' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ainda não tenho site' }));
  const link = screen.getByRole('link', { name: 'Abrir WhatsApp com esta mensagem' });
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  fireEvent(link, click);
  expect(click.defaultPrevented).toBe(false);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.getAttribute('href')).toMatch(/^https:\/\/wa.me\//);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]?.[1]).toEqual({
    method: 'POST', body: 'whatsapp_form_click', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
  });
});

test('link genérico de WhatsApp na lateral não conta como clique do formulário', () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  render(<Formulario />);
  const sidebarLink = screen.getByRole('link', { name: /\+55/ });
  fireEvent.click(sidebarLink);
  expect(fetch).not.toHaveBeenCalled();
});
