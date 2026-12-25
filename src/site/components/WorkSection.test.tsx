// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CASE_STUDIES, CASE_STUDY_GROUPS } from '../../lib/config';
import { WorkSection } from './WorkSection';

describe('WorkSection', () => {
  test('cada "analisar este" diz ao leitor de tela qual site analisa', () => {
    render(<WorkSection onAnalyze={vi.fn()} />);

    const botoes = screen.getAllByRole('button', { name: /^analisar este/ });
    expect(botoes).toHaveLength(CASE_STUDIES.length);
    expect(botoes.map((botao) => botao.getAttribute('aria-label'))).toEqual(
      CASE_STUDIES.map((item) => `analisar este: ${item.domain}`),
    );
    for (const botao of botoes) expect(botao).toHaveTextContent(/^analisar este$/);
  });

  test('o botão pelo nome acessível analisa o site do cartão', () => {
    const onAnalyze = vi.fn();
    render(<WorkSection onAnalyze={onAnalyze} />);

    fireEvent.click(screen.getByRole('button', { name: 'analisar este: palpitae.com.br' }));

    expect(onAnalyze).toHaveBeenCalledWith('palpitae.com.br');
  });

  test('mostra o projeto como Palpitae', () => {
    render(<WorkSection onAnalyze={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 4, name: 'Palpitae' })).toBeInTheDocument();
    expect(screen.queryByText(/Palpitaê/)).toBeNull();
  });

  test('separa visualmente Clientes de Projetos próprios', () => {
    render(<WorkSection onAnalyze={vi.fn()} />);

    const clientes = screen.getByRole('heading', { level: 3, name: 'Clientes' });
    const proprios = screen.getByRole('heading', { level: 3, name: 'Projetos próprios' });
    expect(clientes).toBeInTheDocument();
    expect(proprios).toBeInTheDocument();

    const grupos = document.querySelectorAll('.lp-work-group');
    expect(grupos).toHaveLength(CASE_STUDY_GROUPS.length);

    const grupoClientes = within(grupos[0] as HTMLElement);
    expect(grupoClientes.getByRole('heading', { level: 3, name: 'Clientes' })).toBeInTheDocument();
    expect(
      grupoClientes.getByRole('heading', { level: 4, name: 'Silva Satin Advocacia' }),
    ).toBeInTheDocument();
    expect(
      grupoClientes.getByRole('heading', { level: 4, name: 'Trinca Engenharia' }),
    ).toBeInTheDocument();
    expect(grupoClientes.queryByRole('heading', { level: 4, name: 'Palpitae' })).toBeNull();

    const grupoProprios = within(grupos[1] as HTMLElement);
    expect(
      grupoProprios.getByRole('heading', { level: 3, name: 'Projetos próprios' }),
    ).toBeInTheDocument();
    expect(
      grupoProprios.getByRole('heading', { level: 4, name: 'Pedro Satin: Serviços' }),
    ).toBeInTheDocument();
    expect(grupoProprios.getByRole('heading', { level: 4, name: 'Pedro Satin' })).toBeInTheDocument();
    expect(grupoProprios.getByRole('heading', { level: 4, name: 'Palpitae' })).toBeInTheDocument();
    expect(grupoProprios.getByRole('heading', { level: 4, name: 'K-pop Quiz' })).toBeInTheDocument();
    expect(
      grupoProprios.queryByRole('heading', { level: 4, name: 'Silva Satin Advocacia' }),
    ).toBeNull();
  });

  test('exibe métricas ou fatos verificáveis com data nos cases', () => {
    render(<WorkSection onAnalyze={vi.fn()} />);

    expect(
      screen.getByText(
        'Nota 100 do Google no celular, com o conteúdo na tela em 0,8 s. Medido aqui em 29/11/2026.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nota 98 do Google no celular, com o conteúdo na tela em 1,4 s. Medido aqui em 29/11/2026.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nota 99 do Google no celular, com o conteúdo na tela em 1,7 s. Medido aqui em 29/11/2026.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nota 94 do Google no celular, com o conteúdo na tela em 2,7 s. Medido aqui em 29/11/2026.',
      ),
    ).toBeInTheDocument();

    for (const study of CASE_STUDIES) {
      expect(screen.getByText(study.evidence.text)).toBeInTheDocument();
      expect(study.evidence.measuredAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(study.evidence.text).toMatch(/\d{1,2}\/\d{1,2}\/\d{4}|\d{2}\/\d{4}/);
    }

    expect(screen.queryByText(/em breve/i)).toBeNull();
    expect(screen.queryByText(/depoimento/i)).toBeNull();
  });
});
