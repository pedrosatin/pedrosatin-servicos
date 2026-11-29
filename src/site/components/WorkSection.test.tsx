import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CASE_STUDIES } from '../../lib/config';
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

    expect(screen.getByRole('heading', { level: 3, name: 'Palpitae' })).toBeInTheDocument();
    expect(screen.queryByText(/Palpitaê/)).toBeNull();
  });
});
