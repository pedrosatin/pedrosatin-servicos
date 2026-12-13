const INTERNAL_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

export const isInternalName = (host: string): boolean =>
  host === 'localhost' || INTERNAL_SUFFIXES.some((suffix) => host.endsWith(suffix));

export const canonicalHost = (hostname: string): string => {
  let host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  try {
    const url = new URL(host.includes(':') ? `http://[${host}]` : `http://${host}`);
    host = url.hostname.replace(/^\[|\]$/g, '');
  } catch {
  }
  return host.replace(/\.$/, '');
};

type Ipv4 = [number, number, number, number];
type Ipv6 = [number, number, number, number, number, number, number, number];

const isIpv4 = (octets: number[]): octets is Ipv4 =>
  octets.length === 4 && octets.every((octet) => octet <= 255);
const isIpv6 = (groups: number[]): groups is Ipv6 =>
  groups.length === 8 && !groups.some(Number.isNaN);

export const parseIpv4 = (host: string): Ipv4 | null => {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  const octets = host.split('.').map(Number);
  return isIpv4(octets) ? octets : null;
};

const hexGroups = (part: string): number[] =>
  part === '' ? [] : part.split(':').map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));

const stripIpv4Tail = (host: string): { text: string; tail: number[] } | null => {
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(host);
  if (!dotted) return { text: host, tail: [] };
  const v4 = parseIpv4(dotted[0]);
  if (!v4) return null;
  const [a, b, c, d] = v4;
  let text = host.slice(0, dotted.index);
  if (!text.endsWith('::')) text = text.slice(0, -1);
  return { text, tail: [(a << 8) | b, (c << 8) | d] };
};

const expandIpv6 = (before: string, after: string | undefined, tail: number[]): number[] | null => {
  const head = hexGroups(before);
  if (after === undefined) return [...head, ...tail];
  const rest = hexGroups(after);
  const missing = 8 - head.length - rest.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array.from<number>({ length: missing }).fill(0), ...rest, ...tail];
};

export const parseIpv6 = (host: string): Ipv6 | null => {
  if (!host.includes(':')) return null;
  const stripped = stripIpv4Tail(host);
  if (!stripped) return null;
  const [before = '', after, extra] = stripped.text.split('::');
  if (extra !== undefined) return null;
  const all = expandIpv6(before, after, stripped.tail);
  return all && isIpv6(all) ? all : null;
};

const INTERNAL_IPV4_RANGES: [Ipv4, number][] = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 3],
];

const toUint32 = ([a, b, c, d]: Ipv4): number => ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

const isInternalIpv4 = (ip: Ipv4): boolean =>
  INTERNAL_IPV4_RANGES.some(([base, bits]) => toUint32(ip) >>> (32 - bits) === toUint32(base) >>> (32 - bits));

export const embeddedIpv4 = (hi: number, lo: number): Ipv4 => [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff];

export const isIpv4Mapped = (g: Ipv6): boolean => g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff;

const isInternalIpv6 = (g: Ipv6): boolean => {
  const zeros = (from: number, to: number): boolean => g.slice(from, to).every((x) => x === 0);
  const [g0, g1, g2, , g4, g5, g6, g7] = g;
  const translated = zeros(0, 4) && g4 === 0xffff && g5 === 0;
  const nat64 = g0 === 0x64 && g1 === 0xff9b && zeros(2, 6);
  if (isIpv4Mapped(g) || translated || nat64) return isInternalIpv4(embeddedIpv4(g6, g7));
  if (g0 === 0x2002) return isInternalIpv4(embeddedIpv4(g1, g2));
  if (g0 === 0x2001 && (g1 === 0 || g1 === 0xdb8)) return true;
  return (g0 & 0xe000) !== 0x2000;
};

export const ipVerdict = (host: string): boolean | null => {
  const v4 = parseIpv4(host);
  if (v4) return isInternalIpv4(v4);
  const v6 = parseIpv6(host);
  return v6 ? isInternalIpv6(v6) : null;
};
