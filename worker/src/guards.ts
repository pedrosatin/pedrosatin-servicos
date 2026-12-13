interface DohAnswer {
  type: number;
  data: string;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const jsonLdTypesOf = (record: Record<string, unknown>): string[] => {
  const type = record['@type'];
  if (typeof type === 'string') return [type];
  return Array.isArray(type) ? type.filter((t): t is string => typeof t === 'string') : [];
};

export const jsonLdChildren = (node: unknown): unknown[] => {
  if (Array.isArray(node)) return node;
  if (!isRecord(node)) return [];
  const graph = node['@graph'];
  return Array.isArray(graph) ? graph : [];
};

const isDohAnswer = (value: unknown): value is DohAnswer =>
  isRecord(value) && typeof value.type === 'number' && typeof value.data === 'string';

export const parseDohResponse = (
  text: string,
  type: 'A' | 'AAAA',
): { status?: number; ips: string[] } => {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) return { ips: [] };
  const recordType = type === 'A' ? 1 : 28;
  const status = typeof parsed.Status === 'number' ? parsed.Status : undefined;
  if (parsed.Answer === undefined) return { status, ips: [] };
  if (!Array.isArray(parsed.Answer) || !parsed.Answer.every(isDohAnswer)) {
    throw new Error('Resposta DNS inválida.');
  }
  return { status, ips: parsed.Answer.filter((a) => a.type === recordType).map((a) => a.data) };
};

const upstreamCode = (value: unknown): string | undefined =>
  typeof value === 'string' && /^[A-Za-z_]{1,64}$/.test(value) ? value : undefined;

export const parseUpstreamError = (text: string): { status?: string; reason?: string } | undefined => {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || !isRecord(parsed.error)) return undefined;
  const firstError: unknown = Array.isArray(parsed.error.errors) ? parsed.error.errors[0] : undefined;
  return {
    status: upstreamCode(parsed.error.status),
    reason: isRecord(firstError) ? upstreamCode(firstError.reason) : undefined,
  };
};
