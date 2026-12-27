// @vitest-environment jsdom
import { useState, StrictMode } from 'react';
import type React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as sources from '../lib/sources';
import * as useAudit from '../lib/useAudit';
import type { AuditPhase } from '../lib/useAudit';
import type { AuditResult, Finding, PageSpeedReport } from '../lib/types';
import { useAnaliseDaLanding } from './useAnaliseDaLanding';

const definirBusca = (busca: string): void => {
  window.history.pushState({}, '', busca ? `/${busca.startsWith('?') ? busca : `?${busca}`}` : '/');
};

vi.mock('../lib/sources', () => ({
  fetchPageSpeed: vi.fn(),
}));

const pagespeed = (strategy: 'mobile' | 'desktop'): PageSpeedReport => ({
  strategy,
  scores: { performance: 50, seo: 50, accessibility: 50, bestPractices: 50 },
  lab: {
    lcpMs: 1000,
    serverResponseMs: 100,
    totalBytes: 1000,
  },
  field: {
    available: false,
    origin: true,
    lcp: { p75: 100 },
    cls: { p75: 0 },
    inp: { p75: 0 },
  },
  screenshot: null,
  fetchedAt: '2026-11-14T12:00:00.000Z',
});

const achados: Finding[] = [
  { id: '1', severity: 'critical', title: '1', evidence: '', action: '', area: 'seguranca' },
  { id: '2', severity: 'good', title: '2', evidence: '', action: '', area: 'desempenho' },
  { id: '3', severity: 'warning', title: '3', evidence: '', action: '', area: 'seguranca' },
];

const resultado = (domain: string, comPagespeed: boolean): AuditResult => ({
  domain,
  dns: null,
  email: null,
  registration: null,
  content: null,
  pagespeed: comPagespeed ? pagespeed('mobile') : null,
  pagespeedError: null,
  contentError: null,
  verdict: { kind: 'scored', value: 100, label: 'Bem resolvido' },
  findings: achados,
});

let pendentes: Array<() => void> = [];
let comPagespeed = true;
const iniciadas: string[] = [];

const useAuditFalso = (): useAudit.UseAuditReturn => {
  const [state, setState] = useState<{
    phase: AuditPhase;
    result: AuditResult | null;
    domain: string;
  }>({ phase: 'idle', result: null, domain: '' });

  const start = (input: string): Promise<AuditResult | null> => {
    iniciadas.push(input);
    setState({ phase: 'running', result: null, domain: input });
    return new Promise((resolve) => {
      pendentes.push(() => {
        const result = resultado(input, comPagespeed);
        setState({ phase: 'done', result, domain: input });
        resolve(result);
      });
    });
  };

  return { ...state, steps: [], error: null, start, reset: () => {} } as useAudit.UseAuditReturn;
};

const terminar = async (): Promise<void> => {
  const proximo = pendentes.shift();
  await act(async () => {
    proximo?.();
  });
};

const evento = { preventDefault: vi.fn() } as unknown as React.SubmitEvent<HTMLFormElement>;

describe('useAnaliseDaLanding', () => {
  beforeEach(() => {
    pendentes = [];
    comPagespeed = true;
    iniciadas.length = 0;
    definirBusca('');
    vi.clearAllMocks();
    vi.spyOn(useAudit, 'useAudit').mockImplementation(useAuditFalso);
  });

  afterEach(() => {
    definirBusca('');
    vi.restoreAllMocks();
  });

  test('descarta a medição atrasada depois de concluir o site enfileirado', async () => {
    let concluir!: (report: PageSpeedReport) => void;
    const atrasada = new Promise<PageSpeedReport>((resolve) => { concluir = resolve; });
    const atual = pagespeed('desktop');
    vi.mocked(sources.fetchPageSpeed).mockReturnValueOnce(atrasada).mockResolvedValueOnce(atual);
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.runFor('a.example.com'));
    await waitFor(() => expect(sources.fetchPageSpeed).toHaveBeenCalledTimes(1));
    act(() => result.current.runFor('b.example.com'));
    await terminar();
    await terminar();
    await waitFor(() => expect(result.current.desktop.status).toBe('done'));
    await act(async () => concluir({ ...atual, screenshot: 'anterior' }));
    expect(result.current.desktop).toEqual({ status: 'done', report: atual });
  });

  test('não analisa com o campo vazio', () => {
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.setInput('   '));
    act(() => result.current.submit(evento));

    expect(evento.preventDefault).toHaveBeenCalled();
    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
  });

  test('mede o computador junto da auditoria e expõe contagem e grupos', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.setInput('example.com'));
    act(() => result.current.submit(evento));

    await waitFor(() => expect(result.current.desktop.status).toBe('loading'));
    expect(sources.fetchPageSpeed).toHaveBeenCalledWith('example.com', 'desktop');
    expect(result.current.counts).toBeNull();
    expect(result.current.grouped).toEqual([]);
    expect(result.current.mobile).toBeNull();

    await terminar();

    await waitFor(() => expect(result.current.desktop).toMatchObject({ report: { strategy: 'desktop' } }));
    expect(result.current.desktop.status).toBe('done');
    expect(result.current.mobile?.strategy).toBe('mobile');
    expect(result.current.counts).toEqual({ critical: 1, warning: 1, info: 0, good: 1 });
    expect(result.current.grouped.map(([area]) => area)).toEqual(['seguranca', 'desempenho']);
  });

  test('marca a medição em computador como falha quando ela rejeita', async () => {
    vi.mocked(sources.fetchPageSpeed).mockRejectedValue(new Error('PageSpeed Failed'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.runFor('https://example.com/'));
    await terminar();

    await waitFor(() => expect(result.current.desktop.status).toBe('failed'));
  });

  test('descarta a medição em computador quando a móvel não veio', async () => {
    comPagespeed = false;
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.runFor('example.com'));
    await waitFor(() => expect(result.current.desktop.status).toBe('loading'));
    await terminar();

    await waitFor(() => expect(result.current.phase).toBe('done'));
    expect(result.current.desktop.status).toBe('idle');
  });

  test('endereço fora do formato avisa no campo, mantém o texto e não inicia a análise', () => {
    const campo = document.createElement('input');
    document.body.append(campo);
    const { result } = renderHook(() => useAnaliseDaLanding());
    result.current.inputRef.current = campo;

    act(() => result.current.setInput('abc xyz'));
    act(() => result.current.submit(evento));

    expect(result.current.avisoFormato).toBe('Confira o endereço. Use o formato exemplo.com.br');
    expect(result.current.input).toBe('abc xyz');
    expect(document.activeElement).toBe(campo);
    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
    expect(result.current.desktop.status).toBe('idle');
    campo.remove();
  });

  test('corrigir o endereço tira o aviso e inicia a análise', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.setInput('abc xyz'));
    act(() => result.current.submit(evento));
    act(() => result.current.setInput('abcxyz.com.br'));
    act(() => result.current.submit(evento));

    expect(result.current.avisoFormato).toBeNull();
    expect(iniciadas).toEqual(['abcxyz.com.br']);
    await terminar();
  });

  test('guarda o domínio pedido durante uma análise e o roda ao fim dela', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.runFor('primeiro.com.br'));
    await waitFor(() => expect(result.current.phase).toBe('running'));

    act(() => result.current.runFor('segundo.com.br'));
    act(() => result.current.submit(evento));

    expect(result.current.input).toBe('segundo.com.br');
    expect(iniciadas).toEqual(['primeiro.com.br']);

    await terminar();

    await waitFor(() => expect(iniciadas).toEqual(['primeiro.com.br', 'segundo.com.br']));
    await terminar();
    await waitFor(() => expect(result.current.domain).toBe('segundo.com.br'));
  });

  test('foca o campo sem rolar e leva a página até a análise', () => {
    const secao = document.createElement('section');
    secao.id = 'analise';
    secao.scrollIntoView = vi.fn();
    document.body.appendChild(secao);
    const campo = document.createElement('input');
    const focar = vi.spyOn(campo, 'focus');

    const { result } = renderHook(() => useAnaliseDaLanding());
    result.current.inputRef.current = campo;

    act(() => result.current.runFor('example.com'));

    expect(secao.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(focar).toHaveBeenCalledWith({ preventScroll: true });
    secao.remove();
  });

  test('o link de pular leva a página até a análise sem rolagem animada e põe o foco no campo', () => {
    const secao = document.createElement('section');
    secao.id = 'analise';
    secao.scrollIntoView = vi.fn();
    document.body.appendChild(secao);
    const campo = document.createElement('input');
    const focar = vi.spyOn(campo, 'focus');
    const clique = { preventDefault: vi.fn() } as unknown as React.MouseEvent;

    const { result } = renderHook(() => useAnaliseDaLanding());
    result.current.inputRef.current = campo;

    act(() => result.current.pularParaAnalise(clique));

    expect(clique.preventDefault).toHaveBeenCalled();
    expect(secao.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'start' });
    expect(focar).toHaveBeenCalledWith({ preventScroll: true });
    expect(iniciadas).toEqual([]);
    secao.remove();
  });

  test('com o campo desabilitado, o link de pular foca o bloco da análise', () => {
    const secao = document.createElement('section');
    secao.id = 'analise';
    secao.scrollIntoView = vi.fn();
    const focarSecao = vi.spyOn(secao, 'focus');
    document.body.appendChild(secao);
    const campo = document.createElement('input');
    campo.disabled = true;
    const focarCampo = vi.spyOn(campo, 'focus');
    const clique = { preventDefault: vi.fn() } as unknown as React.MouseEvent;

    const { result } = renderHook(() => useAnaliseDaLanding());
    result.current.inputRef.current = campo;

    act(() => result.current.pularParaAnalise(clique));

    expect(focarCampo).not.toHaveBeenCalled();
    expect(focarSecao).toHaveBeenCalledWith({ preventScroll: true });
    secao.remove();
  });

  test('rola o registro da análise até a última linha', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const registro = document.createElement('div');
    vi.spyOn(registro, 'scrollHeight', 'get').mockReturnValue(480);

    const { result } = renderHook(() => useAnaliseDaLanding());
    result.current.logRef.current = registro;

    act(() => result.current.runFor('exemplo.com.br'));

    await waitFor(() => expect(registro.scrollTop).toBe(480));
  });

  test.each([
    'instagram.com/padariadobairro',
    'https://www.instagram.com/padariadobairro/',
    'instagr.am/padariadobairro',
    '@padariadobairro',
  ])('avisa e não gasta cota da API quando recebe o perfil %s', (perfil) => {
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.setInput(perfil));
    act(() => result.current.submit(evento));

    expect(result.current.avisoRedeSocial).toMatch(/^Esse endereço é de um perfil/);
    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
    expect(result.current.desktop.status).toBe('idle');
  });

  test('o aviso some quando o visitante analisa um site próprio', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    const { result } = renderHook(() => useAnaliseDaLanding());

    act(() => result.current.runFor('instagram.com/padariadobairro'));
    expect(result.current.avisoRedeSocial).not.toBeNull();

    act(() => result.current.runFor('padariadobairro.com.br'));
    expect(result.current.avisoRedeSocial).toBeNull();
    expect(iniciadas).toEqual(['padariadobairro.com.br']);
    await terminar();
  });

  test('com ?site= válido preenche o campo normalizado e inicia a análise', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    definirBusca('?site=https://www.Example.com.br/cardapio');

    const { result } = renderHook(() => useAnaliseDaLanding());

    await waitFor(() => expect(result.current.input).toBe('example.com.br'));
    await waitFor(() => expect(iniciadas).toEqual(['example.com.br']));
    await terminar();
  });

  test('com ?site= ausente não inicia análise sozinho', async () => {
    definirBusca('');
    const { result } = renderHook(() => useAnaliseDaLanding());

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(result.current.input).toBe('');
    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
  });

  test('com ?site= inválido preenche o campo e não chama a API', async () => {
    definirBusca('?site=localhost');
    const { result } = renderHook(() => useAnaliseDaLanding());

    await waitFor(() => expect(result.current.input).toBe('localhost'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
    expect(result.current.avisoRedeSocial).toBeNull();
    expect(result.current.avisoFormato).toBe('Confira o endereço. Use o formato exemplo.com.br');
  });

  test.each([
    ['?site=instagram.com/padaria', 'instagram.com/padaria'],
    ['?site=%40padaria', '@padaria'],
    ['?site=https://www.tiktok.com/@loja', 'https://www.tiktok.com/@loja'],
  ])('com %s bloqueia rede social sem chamar a API', async (busca, entrada) => {
    definirBusca(busca);
    const { result } = renderHook(() => useAnaliseDaLanding());

    await waitFor(() => expect(result.current.input).toBe(entrada));
    await waitFor(() =>
      expect(result.current.avisoRedeSocial).toMatch(/^Esse endereço é de um perfil/),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(iniciadas).toEqual([]);
    expect(sources.fetchPageSpeed).not.toHaveBeenCalled();
  });

  test('StrictMode não dispara a análise do ?site= duas vezes', async () => {
    vi.mocked(sources.fetchPageSpeed).mockResolvedValue(pagespeed('desktop'));
    definirBusca('?site=exemplo.com.br');

    const { result } = renderHook(() => useAnaliseDaLanding(), {
      wrapper: StrictMode,
    });

    await waitFor(() => expect(result.current.input).toBe('exemplo.com.br'));
    await waitFor(() => expect(iniciadas).toEqual(['exemplo.com.br']));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(iniciadas).toEqual(['exemplo.com.br']);
    await terminar();
  });
});
