import { comPrazo } from './comPrazo';
import { getApexDomain } from './dominio';
import { parseRdapDomain, vcardName, type RdapEvent } from './sourceGuards';
import { defaultSourcesDeps, type SourcesDeps } from './sources';
import type { DomainRegistration } from './types';

const eventDate = (events: RdapEvent[] | undefined, action: string): string | null =>
  events?.find((e) => e.eventAction.toLowerCase() === action)?.eventDate ?? null;

const REGISTRO_INDISPONIVEL = 'Não foi possível consultar o registro agora.';

const lerRegistro = (body: unknown, source: 'registro.br' | 'rdap.org'): DomainRegistration => {
  const data = parseRdapDomain(body);
  const expiresAt = eventDate(data.events, 'expiration');
  const registrar = data.entities?.find((e) => e.roles?.includes('registrar'));

  return {
    found: true,
    registrar: source === 'registro.br' ? 'Registro.br (NIC.br)' : vcardName(registrar),
    registeredAt: eventDate(data.events, 'registration'),
    expiresAt,
    daysToExpire: expiresAt
      ? Math.round((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)
      : null,
    dnssec: data.secureDNS?.delegationSigned === true,
    source,
  };
};

export const fetchRegistration = async (
  inputDomain: string,
  deps: SourcesDeps = defaultSourcesDeps,
): Promise<DomainRegistration> => {
  const domain = getApexDomain(inputDomain);
  const isBr = domain.endsWith('.br');
  const source = isBr ? 'registro.br' : 'rdap.org';
  const base = isBr ? 'https://rdap.registro.br' : 'https://rdap.org';
  const notFound: DomainRegistration = {
    found: false,
    registrar: null,
    registeredAt: null,
    expiresAt: null,
    daysToExpire: null,
    dnssec: false,
    source,
  };

  return comPrazo<DomainRegistration>(10_000, async (signal) => {
    const response = await deps.fetch(`${base}/domain/${encodeURIComponent(domain)}`, {
      headers: { accept: 'application/rdap+json' },
      signal,
    });
    const registroRespondeu = isBr || response.redirected;
    if (response.status === 404 && registroRespondeu) return notFound;
    if (!response.ok) throw new Error(REGISTRO_INDISPONIVEL);

    return lerRegistro(await response.json(), source);
  }).catch(() => {
    throw new Error(REGISTRO_INDISPONIVEL);
  });
};
