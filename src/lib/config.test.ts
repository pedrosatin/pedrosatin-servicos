import { describe, it, expect } from 'vitest';
import { CASE_STUDIES, CASE_STUDY_GROUPS } from './config';

describe('CASE_STUDIES', () => {
  it('has valid domain matching domain regex for every entry', () => {
    const domainRegex = /^[a-z0-9.-]+\.[a-z]{2,}$/i;
    expect(CASE_STUDIES.length).toBeGreaterThan(0);
    for (const study of CASE_STUDIES) {
      expect(study.domain).toMatch(domainRegex);
    }
  });

  it('has non-empty strings for name, segment, summary and evidence for every entry', () => {
    for (const study of CASE_STUDIES) {
      expect(typeof study.name).toBe('string');
      expect(study.name.trim().length).toBeGreaterThan(0);
      expect(typeof study.segment).toBe('string');
      expect(study.segment.trim().length).toBeGreaterThan(0);
      expect(typeof study.summary).toBe('string');
      expect(study.summary.trim().length).toBeGreaterThan(0);
      expect(study.kind === 'cliente' || study.kind === 'proprio').toBe(true);
      expect(study.evidence.text.trim().length).toBeGreaterThan(0);
      expect(study.evidence.measuredAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const [year, month, day] = study.evidence.measuredAt.split('-');
      expect(study.evidence.text).toContain(`${day}/${month}/${year}`);
    }
  });

  it('contains no duplicate domains', () => {
    const domains = CASE_STUDIES.map((study) => study.domain.toLowerCase());
    const uniqueDomains = new Set(domains);
    expect(uniqueDomains.size).toBe(domains.length);
  });

  it('places Silva Satin and Trinca in Clientes and the four own projects in Projetos próprios', () => {
    const clientes = CASE_STUDIES.filter((study) => study.kind === 'cliente').map(
      (study) => study.domain,
    );
    const proprios = CASE_STUDIES.filter((study) => study.kind === 'proprio').map(
      (study) => study.domain,
    );

    expect(CASE_STUDY_GROUPS.map((group) => group.label)).toEqual([
      'Clientes',
      'Projetos próprios',
    ]);
    expect(clientes).toEqual(['silvasatin.adv.br', 'trincaconstrutora.com.br']);
    expect(proprios).toEqual([
      'servicos.pedrosatin.com',
      'pedrosatin.com',
      'palpitae.com.br',
      'kpopquiz.online',
    ]);
  });
});
