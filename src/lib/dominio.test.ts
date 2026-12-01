import { describe, it, expect } from 'vitest';
import {
  normalizeDomain,
  isValidDomain,
  getApexDomain,
  googleIndexUrl,
  avisoDeRedeSocial,
  decidirSiteParam,
} from './dominio';

describe('dominio', () => {
  describe('normalizeDomain', () => {
    it('should remove http://', () => {
      expect(normalizeDomain('http://example.com')).toBe('example.com');
    });

    it('should remove https://', () => {
      expect(normalizeDomain('https://example.com')).toBe('example.com');
    });

    it('should remove www.', () => {
      expect(normalizeDomain('www.example.com')).toBe('example.com');
    });

    it('should remove https://www.', () => {
      expect(normalizeDomain('https://www.example.com')).toBe('example.com');
    });

    it('should remove trailing path', () => {
      expect(normalizeDomain('example.com/path/to/page')).toBe('example.com');
    });

    it('should remove port', () => {
      expect(normalizeDomain('example.com:8080')).toBe('example.com');
    });

    it('should trim whitespace', () => {
      expect(normalizeDomain('  example.com  ')).toBe('example.com');
    });

    it('should convert to lowercase', () => {
      expect(normalizeDomain('Example.COM')).toBe('example.com');
    });

    it('should handle combination of all cases', () => {
      expect(normalizeDomain('  HTTPS://WWW.Example.COM:3000/some/path  ')).toBe('example.com');
    });
  });

  describe('isValidDomain', () => {
    it('should return true for valid domains', () => {
      expect(isValidDomain('example.com')).toBe(true);
      expect(isValidDomain('sub.example.com')).toBe(true);
      expect(isValidDomain('example.com.br')).toBe(true);
      expect(isValidDomain('my-domain.org')).toBe(true);
    });

    it('should return false for invalid domains', () => {
      expect(isValidDomain('example')).toBe(false);
      expect(isValidDomain('.com')).toBe(false);
      expect(isValidDomain('example.')).toBe(false);
      expect(isValidDomain('ex ample.com')).toBe(false);
      expect(isValidDomain('example..com')).toBe(false);
    });

    it('aceita os limites do DNS: 63 caracteres por rótulo e 253 no total', () => {
      const rotulo = (tamanho: number) => 'a'.repeat(tamanho);
      expect(isValidDomain(`${rotulo(63)}.com.br`)).toBe(true);
      expect(isValidDomain([rotulo(63), rotulo(63), rotulo(63), rotulo(61)].join('.'))).toBe(true);
    });

    it('recusa rótulo de 64 caracteres e domínio de 254', () => {
      const rotulo = (tamanho: number) => 'a'.repeat(tamanho);
      expect(isValidDomain(`${rotulo(64)}.com.br`)).toBe(false);
      expect(isValidDomain([rotulo(63), rotulo(63), rotulo(63), rotulo(62)].join('.'))).toBe(false);
    });
  });

  describe('getApexDomain', () => {
    it('should return the domain itself if it is already an apex domain', () => {
      expect(getApexDomain('example.com')).toBe('example.com');
    });

    it('should extract apex domain from subdomain', () => {
      expect(getApexDomain('sub.example.com')).toBe('example.com');
      expect(getApexDomain('a.b.example.com')).toBe('example.com');
    });

    it('should handle .br domains correctly', () => {
      expect(getApexDomain('example.com.br')).toBe('example.com.br');
      expect(getApexDomain('sub.example.com.br')).toBe('example.com.br');
      expect(getApexDomain('a.b.example.com.br')).toBe('example.com.br');
    });

    it('should treat long sld in .br as regular domains', () => {
      expect(getApexDomain('sub.longname.br')).toBe('longname.br');
    });
  });

  describe('googleIndexUrl', () => {
    it('should construct correct Google search URL for site operator', () => {
      expect(googleIndexUrl('example.com')).toBe('https://www.google.com/search?q=site%3Aexample.com');
    });
  });

  describe('avisoDeRedeSocial', () => {
    it.each([
      'instagram.com/padariadobairro',
      'https://www.instagram.com/padariadobairro/',
      'http://instagram.com/padariadobairro?igsh=abc',
      'INSTAGRAM.COM/PadariaDoBairro',
      'instagr.am/padariadobairro',
      'm.instagram.com/padariadobairro',
    ])('reconhece %s como perfil do Instagram', (endereco) => {
      expect(avisoDeRedeSocial(endereco)).toBe(
        'Esse endereço é de um perfil do Instagram. A análise funciona com site próprio, como suaempresa.com.br, e não com perfil de rede social.',
      );
    });

    it.each([
      ['facebook.com/padariadobairro', 'Facebook'],
      ['fb.com/padariadobairro', 'Facebook'],
      ['https://www.tiktok.com/@padariadobairro', 'TikTok'],
    ])('reconhece %s como perfil do %s', (endereco, rede) => {
      expect(avisoDeRedeSocial(endereco)).toMatch(`perfil do ${rede}.`);
    });

    it('trata @conta como perfil de rede social', () => {
      expect(avisoDeRedeSocial(' @padaria.do_bairro ')).toMatch(
        /^Esse endereço é de um perfil de rede social\./,
      );
    });

    it.each([
      'padariadobairro.com.br',
      'https://instagramfotos.com.br',
      'meuinstagram.com',
      'exemplo.com/instagram.com',
      'contato@padaria.com.br',
    ])('não confunde %s com perfil de rede social', (endereco) => {
      expect(avisoDeRedeSocial(endereco)).toBeNull();
    });
  });

  describe('decidirSiteParam', () => {
    it.each([null, undefined, '', '   '])('trata %j como ausente', (site) => {
      expect(decidirSiteParam(site)).toEqual({ tipo: 'ausente' });
    });

    it('normaliza domínio válido para análise', () => {
      expect(decidirSiteParam('  HTTPS://WWW.Padaria.com.br/cardapio  ')).toEqual({
        tipo: 'analisar',
        dominio: 'padaria.com.br',
      });
    });

    it.each(['nao-e-dominio', 'localhost', '...', 'exemplo'])(
      'rejeita domínio inválido %s sem liberar análise',
      (site) => {
        const decisao = decidirSiteParam(site);
        expect(decisao.tipo).toBe('invalido');
        if (decisao.tipo === 'invalido') {
          expect(decisao.entrada.length).toBeGreaterThan(0);
        }
      },
    );

    it.each([
      'instagram.com/padaria',
      'https://www.facebook.com/padaria',
      'tiktok.com/@padaria',
      '@padaria',
    ])('bloqueia rede social %s', (site) => {
      const decisao = decidirSiteParam(site);
      expect(decisao.tipo).toBe('rede-social');
      if (decisao.tipo === 'rede-social') {
        expect(decisao.aviso).toMatch(/^Esse endereço é de um perfil/);
        expect(decisao.entrada).toBe(site);
      }
    });
  });
});

