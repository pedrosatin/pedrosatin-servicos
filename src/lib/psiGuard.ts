import { isRecord } from './sourceGuards';

interface PsiAudit {
  numericValue?: number;
  details?: { data?: string };
}

interface PsiMetric {
  percentile?: number;
}

export interface PsiLoadingExperience {
  metrics?: Record<string, PsiMetric>;
}

export interface PsiResponse {
  error?: { message?: string; code?: number };
  code?: string;
  lighthouseResult?: {
    categories?: Record<string, { score?: number | null }>;
    audits?: Record<string, PsiAudit>;
    fullPageScreenshot?: {
      screenshot?: { data?: string };
    };
  };
  loadingExperience?: PsiLoadingExperience;
  originLoadingExperience?: PsiLoadingExperience;
}

const mapRecords = <T>(
  raw: unknown,
  mapper: (entry: Record<string, unknown>) => T,
): Record<string, T> | undefined => {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, T> = {};
  for (const [key, entry] of Object.entries(raw)) {
    if (isRecord(entry)) out[key] = mapper(entry);
  }
  return out;
};

const parsePsiMetrics = (raw: unknown): PsiLoadingExperience | undefined => {
  if (!isRecord(raw) || !isRecord(raw.metrics)) return undefined;
  const metrics: Record<string, PsiMetric> = {};
  for (const [key, entry] of Object.entries(raw.metrics)) {
    metrics[key] = {
      percentile: isRecord(entry) && typeof entry.percentile === 'number' ? entry.percentile : undefined,
    };
  }
  return { metrics };
};

const parseCategory = (entry: Record<string, unknown>): { score?: number | null } => ({
  score: typeof entry.score === 'number' || entry.score === null ? entry.score : undefined,
});

const parseAudit = (entry: Record<string, unknown>): PsiAudit => ({
  numericValue: typeof entry.numericValue === 'number' ? entry.numericValue : undefined,
  details:
    isRecord(entry.details) && typeof entry.details.data === 'string'
      ? { data: entry.details.data }
      : undefined,
});

const parseLighthouseResult = (raw: unknown): PsiResponse['lighthouseResult'] => {
  if (!isRecord(raw)) return undefined;
  const fullPageScreenshot =
    isRecord(raw.fullPageScreenshot) &&
    isRecord(raw.fullPageScreenshot.screenshot) &&
    typeof raw.fullPageScreenshot.screenshot.data === 'string'
      ? { screenshot: { data: raw.fullPageScreenshot.screenshot.data } }
      : undefined;
  return {
    categories: mapRecords(raw.categories, parseCategory),
    audits: mapRecords(raw.audits, parseAudit),
    fullPageScreenshot,
  };
};

const parsePsiError = (raw: unknown): PsiResponse['error'] => {
  if (!raw) return undefined;
  if (!isRecord(raw)) return {};
  return {
    message: typeof raw.message === 'string' ? raw.message : undefined,
    code: typeof raw.code === 'number' ? raw.code : undefined,
  };
};

export const parsePsiResponse = (raw: unknown): PsiResponse => {
  if (!isRecord(raw)) throw new Error('Resposta inválida do PageSpeed.');
  return {
    error: parsePsiError(raw.error),
    code: typeof raw.code === 'string' ? raw.code : undefined,
    lighthouseResult: parseLighthouseResult(raw.lighthouseResult),
    loadingExperience: parsePsiMetrics(raw.loadingExperience),
    originLoadingExperience: parsePsiMetrics(raw.originLoadingExperience),
  };
};
