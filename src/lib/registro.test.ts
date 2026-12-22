import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRegistration } from './registro';
import type { SourcesDeps } from './sources';

const respostaJson = (body: unknown, status = 200): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

const respostaHttp = (status: number): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
  }) as Response;

const depsDeTeste = (fakeFetch: typeof fetch): SourcesDeps => ({
  fetch: fakeFetch,
  auditEndpoint: 'https://worker.test',
  dohEndpoint: 'https://doh.test/resolve',
});

describe('fetchRegistration', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('consulta RDAP via fetch injetado e monta o registro .com', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-05-15T12:00:00Z'));

    const urls: string[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      urls.push(String(input));
      expect(init?.headers).toEqual({ accept: 'application/rdap+json' });
      return respostaJson({
        ldhName: 'EXAMPLE.COM',
        events: [
          { eventAction: 'registration', eventDate: '2000-01-01T12:00:00Z' },
          { eventAction: 'expiration', eventDate: '2025-01-01T12:00:00Z' },
          { eventAction: 'last changed', eventDate: '2023-01-01T12:00:00Z' },
        ],
        entities: [
          {
            roles: ['registrar'],
            vcardArray: [
              'vcard',
              [
                ['version', {}, 'text', '4.0'],
                ['fn', {}, 'text', 'Mock Registrar, Inc.'],
              ],
            ],
          },
        ],
        status: ['clientTransferProhibited'],
        nameservers: [{ ldhName: 'NS1.EXAMPLE.COM' }, { ldhName: 'NS2.EXAMPLE.COM' }],
        secureDNS: { delegationSigned: true },
      });
    };

    const result = await fetchRegistration('example.com', depsDeTeste(fakeFetch));

    expect(urls).toEqual(['https://rdap.org/domain/example.com']);
    expect(result).toEqual({
      found: true,
      registrar: 'Mock Registrar, Inc.',
      registeredAt: '2000-01-01T12:00:00Z',
      expiresAt: '2025-01-01T12:00:00Z',
      daysToExpire: 231,
      dnssec: true,
      source: 'rdap.org',
    });
  });

  it('usa registro.br em .br e preenche o registrador padrão', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-05-15T12:00:00Z'));

    const urls: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      urls.push(String(input));
      return respostaJson({
        ldhName: 'example.com.br',
        events: [
          { eventAction: 'registration', eventDate: '2010-01-01T12:00:00Z' },
          { eventAction: 'expiration', eventDate: '2024-06-15T12:00:00Z' },
        ],
      });
    };

    const result = await fetchRegistration('sub.example.com.br', depsDeTeste(fakeFetch));

    expect(urls).toEqual(['https://rdap.registro.br/domain/example.com.br']);
    expect(result).toEqual({
      found: true,
      registrar: 'Registro.br (NIC.br)',
      registeredAt: '2010-01-01T12:00:00Z',
      expiresAt: '2024-06-15T12:00:00Z',
      daysToExpire: 31,
      dnssec: false,
      source: 'registro.br',
    });
  });

  const naoEncontrado = { found: false, registrar: null, expiresAt: null, dnssec: false };
  const INDISPONIVEL = 'Não foi possível consultar o registro agora.';
  const respostaDoRegistro = (status: number, redirected: boolean) =>
    Object.defineProperty(respostaHttp(status), 'redirected', { value: redirected });

  it('devolve found:false quando o Registro.br responde 404', async () => {
    const fakeFetch: typeof fetch = async () => respostaDoRegistro(404, false);

    expect(await fetchRegistration('naoexiste.com.br', depsDeTeste(fakeFetch))).toMatchObject({
      ...naoEncontrado,
      source: 'registro.br',
    });
  });

  it('devolve found:false quando o rdap.org encaminha e o registro responde 404', async () => {
    const fakeFetch: typeof fetch = async () => respostaDoRegistro(404, true);

    expect(await fetchRegistration('missing.example', depsDeTeste(fakeFetch))).toMatchObject({
      ...naoEncontrado,
      source: 'rdap.org',
    });
  });

  it('não conclui nada quando o 404 é do próprio rdap.org, que não conhece o registro do TLD', async () => {
    const fakeFetch: typeof fetch = async () => respostaDoRegistro(404, false);

    await expect(fetchRegistration('t.co', depsDeTeste(fakeFetch))).rejects.toThrow(INDISPONIVEL);
  });

  it.each([403, 429, 500, 503])('não conclui nada quando o registro responde %i', async (status) => {
    const fakeFetch: typeof fetch = async () => respostaDoRegistro(status, true);

    await expect(fetchRegistration('example.com', depsDeTeste(fakeFetch))).rejects.toThrow(INDISPONIVEL);
  });

  it.each(['example.com', 'example.com.br'])('não conclui nada em %s quando a rede falha', async (dominio) => {
    const fakeFetch: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };

    await expect(fetchRegistration(dominio, depsDeTeste(fakeFetch))).rejects.toThrow(INDISPONIVEL);
  });

  it('não conclui nada quando o corpo não é JSON', async () => {
    const fakeFetch: typeof fetch = async () => new Response('<html>', { status: 200 });

    await expect(fetchRegistration('example.com', depsDeTeste(fakeFetch))).rejects.toThrow(INDISPONIVEL);
  });

  it('não conclui nada quando RDAP retorna null, events não-array ou entidade null', async () => {
    for (const body of [null, { events: {} }, { entities: [null] }]) {
      const fakeFetch: typeof fetch = async () => respostaJson(body);
      await expect(fetchRegistration('example.com', depsDeTeste(fakeFetch))).rejects.toThrow(
        INDISPONIVEL,
      );
    }
  });
});
