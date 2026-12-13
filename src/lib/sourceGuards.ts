import type { AuditReport } from '../../shared/report-types';
import type { EmailAuthReport } from './types';

export interface DohAnswer {
  type: number;
  data: string;
}

export interface RdapEvent {
  eventAction: string;
  eventDate: string;
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: unknown[];
}

interface RdapDomain {
  events?: RdapEvent[];
  entities?: RdapEntity[];
  secureDNS?: { delegationSigned?: boolean };
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isDohAnswer = (value: unknown): value is DohAnswer =>
  isRecord(value) && typeof value.type === 'number' && typeof value.data === 'string';

export const parseDohAnswers = (raw: unknown): DohAnswer[] => {
  if (!isRecord(raw)) throw new Error('Resposta DNS inválida.');
  if (raw.Answer === undefined) return [];
  if (!Array.isArray(raw.Answer)) throw new Error('Resposta DNS inválida.');
  return raw.Answer.filter(isDohAnswer);
};

export const parseDmarcPolicy = (
  value: string | null | undefined,
): EmailAuthReport['dmarcPolicy'] => {
  if (value === 'none' || value === 'quarantine' || value === 'reject') return value;
  return null;
};

const isRdapEvent = (value: unknown): value is RdapEvent =>
  isRecord(value) && typeof value.eventAction === 'string' && typeof value.eventDate === 'string';

const parseRdapEntity = (value: unknown): RdapEntity => {
  if (!isRecord(value)) throw new Error('Entidade RDAP inválida.');
  const roles = Array.isArray(value.roles)
    ? value.roles.filter((role): role is string => typeof role === 'string')
    : typeof value.roles === 'string'
      ? [value.roles]
      : undefined;
  const vcardArray = Array.isArray(value.vcardArray) ? value.vcardArray : undefined;
  return { roles, vcardArray };
};

export const parseRdapDomain = (raw: unknown): RdapDomain => {
  if (!isRecord(raw)) throw new Error('Resposta RDAP inválida.');
  if (raw.events !== undefined && !Array.isArray(raw.events)) {
    throw new Error('Eventos RDAP inválidos.');
  }
  if (raw.entities !== undefined && !Array.isArray(raw.entities)) {
    throw new Error('Entidades RDAP inválidas.');
  }
  const events = raw.events ? raw.events.filter(isRdapEvent) : undefined;
  const entities = raw.entities ? raw.entities.map(parseRdapEntity) : undefined;
  const secureDNS =
    isRecord(raw.secureDNS) && typeof raw.secureDNS.delegationSigned === 'boolean'
      ? { delegationSigned: raw.secureDNS.delegationSigned }
      : undefined;
  return { events, entities, secureDNS };
};

export const vcardName = (entity: RdapEntity | undefined): string | null => {
  const array = entity?.vcardArray;
  if (!Array.isArray(array) || array.length < 2) return null;
  const fields: unknown = array[1];
  if (!Array.isArray(fields)) return null;
  for (const field of fields) {
    if (Array.isArray(field) && field[0] === 'fn' && typeof field[3] === 'string') {
      return field[3];
    }
  }
  return null;
};

const isAuditReport = (value: unknown): value is AuditReport =>
  isRecord(value) && typeof value.ok === 'boolean' && value.error === undefined;

export const parseAuditReport = (raw: unknown): AuditReport => {
  if (isRecord(raw) && typeof raw.error === 'string') throw new Error(raw.error);
  if (!isAuditReport(raw)) throw new Error('Resposta inválida do servidor de análise.');
  return raw;
};
