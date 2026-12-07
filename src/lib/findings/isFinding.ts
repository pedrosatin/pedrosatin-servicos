import type { Finding } from '../types';

export const isFinding = (value: Finding | null | undefined): value is Finding => Boolean(value);
