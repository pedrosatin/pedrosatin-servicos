import React, { useEffect, useState } from 'react';
import { formatMs } from '../../lib/format';
import type { AuditStep } from '../../lib/types';

const SEGUNDOS_ATE_O_CONTADOR = 5;

const ContadorDaEtapa: React.FC = () => {
  const [segundos, setSegundos] = useState(0);

  useEffect(() => {
    const inicio = Date.now();
    const relogio = window.setInterval(() => {
      setSegundos(Math.floor((Date.now() - inicio) / 1000));
    }, 1000);
    return () => window.clearInterval(relogio);
  }, []);

  return (
    <span className="lp-log-time">
      {segundos >= SEGUNDOS_ATE_O_CONTADOR ? `${segundos} s` : null}
    </span>
  );
};

export const TempoDaEtapa: React.FC<Pick<AuditStep, 'status' | 'durationMs'>> = ({
  status,
  durationMs,
}) => {
  if (status === 'running') return <ContadorDaEtapa />;
  return <span className="lp-log-time">{durationMs === null ? null : formatMs(durationMs)}</span>;
};
