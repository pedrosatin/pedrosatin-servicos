import type { PsiLoadingExperience, PsiResponse } from './psiGuard';
import type { PageSpeedReport } from './types';

const toScore = (value: number | null | undefined): number | null =>
  typeof value === 'number' ? Math.round(value * 100) : null;

const readField = (experience: PsiLoadingExperience | undefined, key: string) => ({
  p75: experience?.metrics?.[key]?.percentile ?? null,
});

const pickScreenshot = (data: PsiResponse): string | null =>
  data.lighthouseResult?.fullPageScreenshot?.screenshot?.data ||
  (data.lighthouseResult?.audits?.['final-screenshot']?.details?.data ?? null);

export const mapearPageSpeedReport = (
  data: PsiResponse,
  strategy: PageSpeedReport['strategy'],
): PageSpeedReport => {
  const audits = data.lighthouseResult?.audits ?? {};
  const categories = data.lighthouseResult?.categories ?? {};
  const numeric = (key: string): number | null => audits[key]?.numericValue ?? null;

  const pageExperience = data.loadingExperience;
  const hasPageData = (pageExperience?.metrics && Object.keys(pageExperience.metrics).length > 0) ?? false;
  const experience = hasPageData ? pageExperience : data.originLoadingExperience;

  return {
    strategy,
    scores: {
      performance: toScore(categories.performance?.score),
      seo: toScore(categories.seo?.score),
      accessibility: toScore(categories.accessibility?.score),
      bestPractices: toScore(categories['best-practices']?.score),
    },
    lab: {
      lcpMs: numeric('largest-contentful-paint'),
      serverResponseMs: numeric('server-response-time'),
      totalBytes: numeric('total-byte-weight'),
    },
    field: {
      available: Boolean(experience?.metrics && Object.keys(experience.metrics).length > 0),
      lcp: readField(experience, 'LARGEST_CONTENTFUL_PAINT_MS'),
      cls: readField(experience, 'CUMULATIVE_LAYOUT_SHIFT_SCORE'),
      inp: readField(experience, 'INTERACTION_TO_NEXT_PAINT'),
      origin: !hasPageData,
    },
    screenshot: pickScreenshot(data),
    fetchedAt: new Date().toISOString(),
  };
};
