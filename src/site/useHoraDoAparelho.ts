import { useMemo, useState, useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const isClient = () => true;
const isServer = () => false;

const formatarHora = (date: Date): string =>
  date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export const useHoraDoAparelho = (fetchedAt: string | undefined): string => {
  const hydrated = useSyncExternalStore(subscribe, isClient, isServer);
  const [openedAt] = useState<Date>(() => new Date());

  return useMemo(() => {
    if (fetchedAt) return formatarHora(new Date(fetchedAt));
    return hydrated ? formatarHora(openedAt) : '--:--';
  }, [fetchedAt, hydrated, openedAt]);
};
