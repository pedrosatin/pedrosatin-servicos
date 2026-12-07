import React from 'react';
import type { StepStatus } from '../../lib/types';

const GLYPHS: Record<StepStatus, string> = {
  pending: '·',
  running: '···',
  done: 'ok',
  failed: 'falhou',
  skipped: 'pulado',
};

export const StatusGlyph: React.FC<{ status: StepStatus }> = ({ status }) => (
  <span className={`lp-glyph ${status}`}>{GLYPHS[status]}</span>
);
