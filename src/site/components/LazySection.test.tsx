// @vitest-environment jsdom
import { lazy } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { LazySection } from './LazySection';

test('exibe o fallback reservado enquanto o chunk da seção ainda carrega', () => {
  const Pending = lazy(() => new Promise<never>(() => {}));
  render(
    <LazySection fallback={<section aria-busy="true">Carregando seção</section>}>
      <Pending />
    </LazySection>,
  );

  expect(screen.getByText('Carregando seção')).toBeVisible();
});

test('a rejeição do chunk preserva o conteúdo ao redor da seção', async () => {
  const failedImport = lazy(() => Promise.reject(new Error('Chunk indisponível')));
  const Failed = failedImport;
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    render(<><h1>Página preservada</h1><LazySection><Failed /></LazySection></>);
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Página preservada' })).toBeVisible();
  } finally {
    consoleError.mockRestore();
  }
});
