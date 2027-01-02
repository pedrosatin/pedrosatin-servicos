// @vitest-environment jsdom
import type React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { AuditResult, AuditStep, PageSpeedReport, StepStatus } from '../../lib/types';
import type { AuditPhase } from '../../lib/useAudit';
import { HeroAnalysisSection } from './HeroAnalysisSection';

const resultado = (parcial: Partial<AuditResult>): AuditResult => ({
  domain: 'exemplo.com.br',
  dns: null,
  email: null,
  registration: null,
  content: null,
  pagespeed: null,
  pagespeedError: null,
  contentError: null,
  findings: [],
  verdict: { kind: 'incomplete', missing: [] },
  ...parcial,
});

type Props = React.ComponentProps<typeof HeroAnalysisSection>;

const propsDoHero = (
  phase: AuditPhase,
  result: AuditResult | null = null,
  error: string | null = null,
  extra: Partial<Props> = {},
): Props => ({
  phase,
  steps: [],
  result,
  error,
  domain: 'exemplo.com.br',
  input: 'exemplo.com.br',
  onInputChange: vi.fn(),
  onSubmit: vi.fn(),
  onAnalyze: vi.fn(),
  inputRef: { current: null },
  logRef: { current: null },
  mobile: null,
  deviceTime: '--:--',
  counts: result ? { critical: 0, warning: 0, info: 0, good: 0 } : null,
  ...extra,
});

const renderizar = (...args: Parameters<typeof propsDoHero>) =>
  render(<HeroAnalysisSection {...propsDoHero(...args)} />);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HeroAnalysisSection: anúncios para leitor de tela', () => {
  test('as regiões de status e de alerta já existem, vazias, antes da análise', () => {
    renderizar('idle');

    expect(screen.getByRole('status')).toHaveTextContent(/^$/);
    expect(screen.getByRole('alert')).toHaveTextContent(/^$/);
  });

  test('anuncia o início sem ler as linhas do terminal', () => {
    renderizar('running');

    expect(screen.getByRole('status')).toHaveTextContent('Análise de exemplo.com.br iniciada.');
  });

  test('anuncia a nota ao concluir', () => {
    renderizar('done', resultado({ verdict: { kind: 'scored', value: 74, label: 'Ajustes pontuais' } }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Análise de exemplo.com.br concluída. Nota 74 de 100: ajustes pontuais.',
    );
  });

  test('anuncia "sem nota" e nenhum número quando a cobertura é incompleta', () => {
    renderizar(
      'done',
      resultado({
        verdict: { kind: 'incomplete', missing: ['medição do Google (PageSpeed)'] },
      }),
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(
      'Análise de exemplo.com.br concluída. Sem nota: cobertura incompleta. ' +
        'Não foi possível concluir medição do Google (PageSpeed).',
    );
    expect(status.textContent).not.toMatch(/\d/);
  });

  test('põe o erro na região de alerta e deixa o status vazio', () => {
    renderizar('error', null, 'Não foi possível concluir a análise.');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível concluir a análise.',
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^$/);
  });
});

describe('HeroAnalysisSection: terminal', () => {
  test('um exemplo da lista pede a análise daquele domínio', () => {
    const onAnalyze = vi.fn();
    renderizar('idle', null, null, { onAnalyze });

    fireEvent.click(screen.getByRole('button', { name: 'pedrosatin.com' }));

    expect(onAnalyze).toHaveBeenCalledWith('pedrosatin.com');
  });

  test('mostra cada etapa no terminal, com tempo e detalhe quando houver', () => {
    renderizar('running', null, null, {
      steps: [
        {
          id: 'dns',
          label: 'DNS',
          command: 'dig exemplo.com.br',
          status: 'done',
          detail: '1 registro A',
          durationMs: 8,
        },
        {
          id: 'pagespeed',
          label: 'PageSpeed',
          command: 'pagespeed exemplo.com.br',
          status: 'running',
          detail: null,
          durationMs: null,
        },
      ],
    });

    const linhas = screen.getAllByRole('listitem');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent('dig exemplo.com.br');
    expect(linhas[0]).toHaveTextContent('1 registro A');
    expect(linhas[1]).toHaveTextContent('pagespeed exemplo.com.br');
    expect(linhas[1]?.querySelector('.lp-log-detail')).toBeEmptyDOMElement();
    expect(screen.getByRole('status')).toHaveTextContent('Análise de exemplo.com.br iniciada.');
  });

  test('a barra leva o domínio completo em title, para quando o título for cortado', () => {
    const dominio = 'clinicaodontologicadrafernandaalbuquerque.com.br';
    const { container } = renderizar('running', null, null, { domain: dominio });

    expect(container.querySelector('.lp-terminal-title')).toHaveAttribute('title', dominio);
  });
});

describe('HeroAnalysisSection: problema no endereço ou na análise', () => {
  const aviso = 'Confira o endereço. Use o formato exemplo.com.br';
  const campo = () => screen.getByRole('textbox', { name: 'Endereço do site a analisar' });

  test('o aviso de formato fica após a saída do terminal, ligado ao campo, sem etapas nem "pronta"', () => {
    const { container } = renderizar('idle', null, null, {
      avisoFormato: aviso,
      domain: '',
      input: 'abc xyz',
    });

    expect(screen.getByRole('alert')).toHaveTextContent(aviso);
    expect(container.querySelector('.lp-terminal-output')?.nextElementSibling).toBe(
      screen.getByRole('alert'),
    );
    expect(campo()).toHaveValue('abc xyz');
    expect(campo()).toBeInvalid();
    expect(campo()).toHaveAccessibleDescription(aviso);
    expect(container.querySelector('.lp-log')).toBeNull();
    expect(container.querySelector('.lp-terminal-meta')).toHaveTextContent('confira o endereço');
  });

  test('perfil de rede social também marca o campo', () => {
    const { container } = renderizar('idle', null, null, { avisoRedeSocial: 'Esse endereço é de um perfil.' });

    expect(campo()).toBeInvalid();
    expect(container.querySelector('.lp-terminal-meta')).toHaveTextContent('confira o endereço');
  });

  test('sem aviso, o campo não é marcado como inválido', () => {
    const { container } = renderizar('idle');

    expect(campo()).toBeValid();
    expect(campo()).not.toHaveAttribute('aria-describedby');
    expect(container.querySelector('.lp-terminal-meta')).toHaveTextContent('pronta');
  });

  test('falha de rede preserva as etapas reais e não culpa o endereço', () => {
    const { container } = renderizar('error', null, 'Não foi possível concluir a análise.', {
      steps: [
        { id: 'dns', label: 'DNS', command: 'dig exemplo.com.br', status: 'done', detail: '1 registro A', durationMs: 8 },
        { id: 'conteudo', label: 'HTML', command: 'curl exemplo.com.br', status: 'failed', detail: 'sem resposta', durationMs: 900 },
      ],
    });

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível concluir a análise.');
    expect(campo()).toBeValid();
    expect(container.querySelector('.lp-terminal-meta')).toHaveTextContent('interrompida');
  });
});

describe('HeroAnalysisSection: tempo da etapa em execução', () => {
  const etapas = (pagespeed: StepStatus, durationMs: number | null = null): AuditStep[] => [
    {
      id: 'dns',
      label: 'DNS',
      command: 'dig exemplo.com.br',
      status: pagespeed === 'pending' ? 'running' : 'done',
      detail: null,
      durationMs: pagespeed === 'pending' ? null : 8,
    } as AuditStep,
    {
      id: 'pagespeed',
      label: 'PageSpeed',
      command: 'pagespeed exemplo.com.br',
      status: pagespeed,
      detail: null,
      durationMs,
    } as AuditStep,
  ];

  const tempoDoPageSpeed = () => screen.getAllByRole('listitem')[1]?.querySelector('.lp-log-time')?.textContent;

  const passar = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('mostra os segundos a partir de 5 s e troca pela duração final quando a etapa termina', () => {
    const { rerender } = renderizar('running', null, null, { steps: etapas('running') });

    passar(4999);
    expect(tempoDoPageSpeed()).toBe('');

    passar(1);
    expect(tempoDoPageSpeed()).toBe('5 s');

    passar(7000);
    expect(tempoDoPageSpeed()).toBe('12 s');

    rerender(
      <HeroAnalysisSection
        {...propsDoHero('running')}
        steps={etapas('done', 12_340)}
      />,
    );
    expect(tempoDoPageSpeed()).toBe('12.34 s');
    expect(screen.queryByText('12 s')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('o contador fica fora das regiões anunciadas e não muda o anúncio', () => {
    renderizar('running', null, null, { steps: etapas('running') });

    passar(6000);

    const contador = screen.getByText('6 s');
    expect(contador.closest('[role="status"], [role="alert"], [aria-live]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/^Análise de exemplo\.com\.br iniciada\.$/);
    expect(screen.getByRole('alert')).toHaveTextContent(/^$/);
  });

  test('uma segunda análise começa o contador do zero', () => {
    const { rerender } = renderizar('running', null, null, { steps: etapas('running') });
    passar(9000);
    rerender(<HeroAnalysisSection {...propsDoHero('done')} steps={etapas('done', 9_040)} />);

    rerender(<HeroAnalysisSection {...propsDoHero('running')} steps={etapas('pending')} />);
    rerender(<HeroAnalysisSection {...propsDoHero('running')} steps={etapas('running')} />);
    expect(tempoDoPageSpeed()).toBe('');

    passar(4000);
    expect(tempoDoPageSpeed()).toBe('');

    passar(1000);
    expect(tempoDoPageSpeed()).toBe('5 s');
  });

  test('para de contar quando o terminal sai da tela', () => {
    const { unmount } = renderizar('running', null, null, { steps: etapas('running') });
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('HeroAnalysisSection: contagens do veredito', () => {
  const contagens = (container: HTMLElement) =>
    [...container.querySelectorAll('.lp-count')].map((contagem) =>
      [...contagem.children].map((parte) => parte.textContent).join(' '),
    );

  test('com contagens em 1, usa o singular', () => {
    const { container } = renderizar('done', resultado({}), null, {
      counts: { critical: 1, warning: 1, info: 1, good: 1 },
    });

    expect(contagens(container)).toEqual(['1 crítico', '1 a corrigir', '1 observação', '1 já correto']);
  });

  test('com zero, mantém o plural', () => {
    const { container } = renderizar('done', resultado({}));

    expect(contagens(container)).toEqual(['0 críticos', '0 a corrigir', '0 observações', '0 já corretos']);
  });
});

describe('HeroAnalysisSection: screenshot do celular', () => {
  const captura = (screenshot: string | null): PageSpeedReport =>
    ({ screenshot, fetchedAt: '2026-11-14T12:00:00.000Z' }) as PageSpeedReport;
  const placeholder = 'A captura do seu site aparece aqui';

  test.each(['data:image/jpeg;base64,/9j/4AAQ', 'data:image/webp;base64,UklGRg=='])(
    'renderiza %s',
    (screenshot) => {
      const { container } = renderizar('done', resultado({}), null, { mobile: captura(screenshot) });

      expect(container.querySelector('.lp-device-screen img')).toHaveAttribute('src', screenshot);
    },
  );

  test.each([
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zy8+',
    'data:text/html;base64,PHNjcmlwdD4=',
    'https://exemplo.com.br/captura.jpg',
    'DATA:IMAGE/JPEG;base64,AAAA',
    ' data:image/jpeg;base64,AAAA',
  ])('não renderiza %s e mantém o placeholder', (screenshot) => {
    const { container } = renderizar('done', resultado({}), null, { mobile: captura(screenshot) });

    expect(container.querySelector('.lp-device-screen img')).toBeNull();
    expect(screen.getByText(placeholder)).toBeInTheDocument();
  });

  test('sem screenshot, mantém o placeholder', () => {
    const { container } = renderizar('done', resultado({}), null, { mobile: captura(null) });

    expect(container.querySelector('.lp-device-screen img')).toBeNull();
    expect(screen.getByText(placeholder)).toBeInTheDocument();
  });
});

describe('HeroAnalysisSection: resumo ao concluir', () => {
  test.each(['idle', 'running', 'error'] as AuditPhase[])(
    'não aparece na fase %s',
    (phase) => {
      const { container } = renderizar(phase);

      expect(container.querySelector('.lp-terminal-summary')).toBeNull();
      expect(screen.queryByRole('link', { name: 'ver resultado' })).toBeNull();
    },
  );

  test('mostra a nota ao concluir com score e oferece o link para o veredito', () => {
    const { container } = renderizar(
      'done',
      resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }),
    );

    const resumo = container.querySelector('.lp-terminal-summary');
    expect(resumo).not.toBeNull();
    expect(resumo).toHaveTextContent('Nota 92 de 100: bem resolvido');
    expect(screen.getByText('Nota 92 de 100: bem resolvido')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.getByRole('link', { name: 'ver resultado' })).toHaveAttribute(
      'href',
      '#resultado',
    );
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  test('mostra "sem nota" e nenhum dígito quando a cobertura é incompleta', () => {
    const { container } = renderizar(
      'done',
      resultado({
        verdict: { kind: 'incomplete', missing: ['medição do Google (PageSpeed)'] },
      }),
    );

    const resumo = container.querySelector('.lp-terminal-summary');
    expect(resumo).not.toBeNull();
    expect(resumo).toHaveClass('no-score');
    expect(resumo).toHaveTextContent('Sem nota: cobertura incompleta');
    expect(resumo?.textContent).not.toMatch(/\d/);
  });

  test('some quando uma nova análise começa', () => {
    const propsBase: Props = {
      phase: 'done',
      steps: [],
      result: resultado({ verdict: { kind: 'scored', value: 88, label: 'Bem resolvido' } }),
      error: null,
      domain: 'exemplo.com.br',
      input: 'exemplo.com.br',
      onInputChange: vi.fn(),
      onSubmit: vi.fn(),
      onAnalyze: vi.fn(),
      inputRef: { current: null },
      logRef: { current: null },
      mobile: null,
      deviceTime: '--:--',
      counts: { critical: 0, warning: 0, info: 0, good: 0 },
    };
    const { container, rerender } = render(<HeroAnalysisSection {...propsBase} />);

    expect(container.querySelector('.lp-terminal-summary')).not.toBeNull();

    rerender(<HeroAnalysisSection {...propsBase} phase="running" result={null} counts={null} />);

    expect(container.querySelector('.lp-terminal-summary')).toBeNull();
  });

  test('clicar em "ver resultado" rola suave até o veredito e põe o foco nele', () => {
    const { container } = renderizar(
      'done',
      resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }),
    );
    const veredito = container.querySelector('#resultado') as HTMLElement;
    expect(veredito).not.toBeNull();
    expect(veredito).toHaveAttribute('tabindex', '-1');

    const rolar = vi.fn();
    veredito.scrollIntoView = rolar;
    const focar = vi.spyOn(veredito, 'focus');

    const link = screen.getByRole('link', { name: 'ver resultado' });
    const seguiuHref = fireEvent.click(link);

    expect(seguiuHref).toBe(false);
    expect(rolar).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(focar).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(veredito);
  });

  test('clicar em "ver resultado" com movimento reduzido rola sem animação', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    const { container } = renderizar(
      'done',
      resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }),
    );
    const veredito = container.querySelector('#resultado') as HTMLElement;
    const rolar = vi.fn();
    veredito.scrollIntoView = rolar;

    fireEvent.click(screen.getByRole('link', { name: 'ver resultado' }));

    expect(rolar).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
  });

  test('clicar em "ver resultado" quando o veredito não está no DOM não lança erro', () => {
    renderizar('done', resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }), null, {
      counts: null,
    });

    const link = screen.getByRole('link', { name: 'ver resultado' });
    expect(() => fireEvent.click(link)).not.toThrow();
  });
});

describe('HeroAnalysisSection: entrada do resultado', () => {
  const comCaptura = {
    mobile: {
      screenshot: 'data:image/jpeg;base64,/9j/4AAQ',
      fetchedAt: '2026-11-14T12:00:00.000Z',
    } as PageSpeedReport,
  };
  const comEntrada = (container: HTMLElement) =>
    [...container.querySelectorAll('[class*="lp-entrada-"]')].map((el) => el.className);

  test('ao concluir, resumo, captura e veredito recebem a classe de entrada', () => {
    const { container } = renderizar(
      'done',
      resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }),
      null,
      comCaptura,
    );

    expect(container.querySelector('.lp-terminal-summary')).toHaveClass('lp-entrada-resumo');
    expect(container.querySelector('.lp-device-screen img')).toHaveClass('lp-entrada-captura');
    expect(container.querySelector('.lp-verdict')).toHaveClass('lp-entrada-veredito');
    expect(comEntrada(container)).toHaveLength(3);
  });

  test('o aviso de análise incompleta entra junto com o veredito', () => {
    const { container } = renderizar(
      'done',
      resultado({ verdict: { kind: 'incomplete', missing: ['medição do Google (PageSpeed)'] } }),
    );

    expect(container.querySelector('.lp-incomplete')).toHaveClass('lp-entrada-veredito');
    expect(container.querySelector('.lp-verdict')).toHaveClass('lp-entrada-veredito');
  });

  test('durante a análise, nada recebe classe de entrada', () => {
    const { container } = renderizar('running', null, null, {
      steps: [
        {
          id: 'pagespeed',
          label: 'PageSpeed',
          command: 'pagespeed exemplo.com.br',
          status: 'running',
          detail: null,
          durationMs: null,
        },
      ],
    });

    expect(container.querySelector('.lp-device-loading')).not.toBeNull();
    expect(comEntrada(container)).toEqual([]);
  });

  test('uma nova análise monta resumo, captura e veredito de novo, para a onda recomeçar', () => {
    const concluida = propsDoHero(
      'done',
      resultado({ verdict: { kind: 'scored', value: 92, label: 'Bem resolvido' } }),
      null,
      comCaptura,
    );
    const { container, rerender } = render(<HeroAnalysisSection {...concluida} />);
    const anteriores = [...container.querySelectorAll('[class*="lp-entrada-"]')];

    rerender(<HeroAnalysisSection {...concluida} phase="running" result={null} counts={null} mobile={null} />);
    expect(comEntrada(container)).toEqual([]);

    rerender(<HeroAnalysisSection {...concluida} />);
    const novos = [...container.querySelectorAll('[class*="lp-entrada-"]')];
    expect(novos).toHaveLength(3);
    expect(novos.some((el) => anteriores.includes(el))).toBe(false);
  });
});

describe('HeroAnalysisSection: campo de endereço', () => {
  test('pede teclado de endereço no celular, sem correção e com "ir" no Enter', () => {
    renderizar('idle');

    const campo = screen.getByRole('textbox', { name: 'Endereço do site a analisar' });
    expect(campo).toHaveAttribute('id', 'analise-dominio');
    expect(campo).toHaveAttribute('name', 'dominio');
    expect(campo).toHaveAttribute('inputmode', 'url');
    expect(campo).toHaveAttribute('autocapitalize', 'off');
    expect(campo).toHaveAttribute('autocorrect', 'off');
    expect(campo).toHaveAttribute('spellcheck', 'false');
    expect(campo).toHaveAttribute('autocomplete', 'off');
    expect(campo).toHaveAttribute('enterkeyhint', 'go');
    expect(campo).not.toHaveAttribute('type', 'url');
  });
});


describe('HeroAnalysisSection: oferta', () => {
  test('mantém o foco em IA e inclui negócios sem site ou com site antigo logo após o título', () => {
    renderizar('idle');

    const titulo = screen.getByRole('heading', { level: 1 });
    expect(titulo).toHaveTextContent('Você criou no Cursor, Lovable ou v0. Eu coloco em produção.');
    expect(titulo.nextElementSibling).toHaveTextContent(
      'Também crio sites para clínicas, lojas e escritórios que ainda não têm site ou precisam refazer ou corrigir um site antigo.',
    );
  });
});

describe('HeroAnalysisSection: primeira dobra sem jargão', () => {
  test('o segundo parágrafo troca o jargão técnico por linguagem comum', () => {
    renderizar('idle');

    const ledes = document.querySelectorAll('.lp-lede');
    expect(ledes).toHaveLength(2);
    expect(ledes[1]).toHaveTextContent(
      'Coloco no ar com endereço próprio, ligo o banco de dados, corrijo o que quebrou e deixo rápido no celular. Sem mensalidade, código 100% seu.',
    );
    expect(ledes[1]?.textContent).not.toMatch(/Deploy|saúde/);
  });

  test.each([
    ['idle', 'analisar', 'pronta'],
    ['running', 'analisando', 'em andamento'],
    ['done', 'analisar', 'concluída'],
  ] as Array<[AuditPhase, string, string]>)(
    'na fase %s o botão diz "%s" e o terminal mostra "%s"',
    (phase, botao, estado) => {
      const { container } = renderizar(phase, phase === 'done' ? resultado({}) : null);

      expect(screen.getByRole('button', { name: botao })).toBeInTheDocument();
      expect(container.querySelector('.lp-terminal-meta')).toHaveTextContent(estado);
      expect(container.querySelector('.lp-terminal-title')).toHaveTextContent('análise: exemplo.com.br');
    },
  );

  test('o convite do terminal não fala em "publicar" nem em "domínio"', () => {
    renderizar('idle', null, null, { steps: [] });

    const convite = document.querySelector('.lp-hint p');
    expect(convite).toHaveTextContent(
      'Cole o endereço do seu site, mesmo que seja um link temporário, ou teste com um destes:',
    );
  });
});

describe('HeroAnalysisSection: aviso de perfil de rede social', () => {
  const aviso =
    'Esse endereço é de um perfil do Instagram. A análise funciona com site próprio, como suaempresa.com.br, e não com perfil de rede social.';

  test('explica o motivo na região de alerta e oferece o WhatsApp para quem não tem site', () => {
    renderizar('idle', null, null, { avisoRedeSocial: aviso });

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent(`${aviso} Ainda não tem site? Fale comigo no WhatsApp.`);
    const link = within(alerta).getByRole('link', { name: 'Fale comigo no WhatsApp' });
    expect(link.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('Ainda não tenho site');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('status')).toHaveTextContent(/^$/);
  });

  test('o aviso tem prioridade sobre uma mensagem de erro antiga', () => {
    renderizar('error', null, 'Não foi possível concluir a análise.', {
      avisoRedeSocial: aviso,
    });

    expect(screen.getByRole('alert')).not.toHaveTextContent('Não foi possível');
    expect(screen.getByRole('alert')).toHaveTextContent(aviso);
  });
});


test('clique do resultado envia só o enum sem impedir o link do WhatsApp', () => {
  const fetch = vi.fn().mockRejectedValue(new Error('offline'));
  vi.stubGlobal('fetch', fetch);
  renderizar('done', resultado({}));
  const link = screen.getByRole('link', { name: 'Enviar diagnóstico no WhatsApp' });
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  fireEvent(link, click);
  expect(click.defaultPrevented).toBe(false);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.getAttribute('href')).toMatch(/^https:\/\/wa.me\//);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0]?.[1]).toEqual({
    method: 'POST', body: 'whatsapp_result_click', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
  });
});
