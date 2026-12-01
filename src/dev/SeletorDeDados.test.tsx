import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { carregarAuditoria, carregarFontes } from '../lib/fonteDaAuditoria';
import * as auditoriaDeDev from './auditoriaDeDev';
import SeletorDeDados from './SeletorDeDados';

const DOMINIO_LONGO = 'clinicaodontologicadrafernandaalbuquerque.com.br';

const irPara = (busca: string) => window.history.replaceState(null, '', `/${busca}`);

afterEach(() => irPara(''));

describe('SeletorDeDados', () => {
  test('roda a análise com os dados pedidos em ?dados= e marca o estado', () => {
    irPara('?dados=pior');
    const onAnalisar = vi.fn();

    render(<SeletorDeDados onAnalisar={onAnalisar} />);

    expect(onAnalisar).toHaveBeenLastCalledWith(DOMINIO_LONGO);
    expect(screen.getByRole('button', { name: 'Pior caso' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('trocar o estado grava na URL e roda de novo', () => {
    irPara('?dados=demo');
    const onAnalisar = vi.fn();
    render(<SeletorDeDados onAnalisar={onAnalisar} />);

    fireEvent.click(screen.getByRole('button', { name: 'Incompleta' }));

    expect(window.location.search).toBe('?dados=incompleta');
    expect(onAnalisar).toHaveBeenLastCalledWith(DOMINIO_LONGO);
    expect(screen.getByRole('button', { name: 'Incompleta' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('valor desconhecido cai no Demo', () => {
    irPara('?dados=qualquer');
    const onAnalisar = vi.fn();

    render(<SeletorDeDados onAnalisar={onAnalisar} />);

    expect(onAnalisar).toHaveBeenLastCalledWith('example.org');
  });
});

describe('auditoria de dev', () => {
  test('o pior caso traz contagens em 1 e evidência com URL longa', async () => {
    irPara('?dados=pior');
    const onStep = vi.fn();

    const resultado = await auditoriaDeDev.runAudit('qualquer', { onStep });

    expect(onStep).toHaveBeenCalledTimes(5);
    const severidades = resultado.findings.map((achado) => achado.severity);
    expect(['critical', 'info', 'good'].map((s) => severidades.filter((x) => x === s).length)).toEqual([1, 1, 1]);
    expect(resultado.findings.map((achado) => achado.evidence)).toContain(
      `https://${DOMINIO_LONGO}/sitemap.xml lista 1 endereço.`,
    );
    await expect(auditoriaDeDev.fetchPageSpeed(DOMINIO_LONGO, 'desktop')).resolves.toMatchObject({
      strategy: 'desktop',
    });
  });

  test('a incompleta não tem nota nem PageSpeed', async () => {
    irPara('?dados=incompleta');

    const resultado = await auditoriaDeDev.runAudit('qualquer');

    expect(resultado.score).toBeNull();
    expect(resultado.coverage.complete).toBe(false);
    await expect(auditoriaDeDev.fetchPageSpeed(DOMINIO_LONGO)).rejects.toThrow();
  });

  test('a fonte troca para os dados de dev só com ?dados=', async () => {
    irPara('?dados=demo');
    expect((await carregarAuditoria()).runAudit).toBe(auditoriaDeDev.runAudit);
    expect((await carregarFontes()).fetchPageSpeed).toBe(auditoriaDeDev.fetchPageSpeed);

    irPara('');
    expect((await carregarAuditoria()).runAudit).not.toBe(auditoriaDeDev.runAudit);
    expect((await carregarFontes()).fetchPageSpeed).not.toBe(auditoriaDeDev.fetchPageSpeed);
  });
});
