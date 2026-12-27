export const comPrazo = async <T>(ms: number, consultar: (signal: AbortSignal) => Promise<T>): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await consultar(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new Error('A consulta demorou demais para responder.', { cause: error });
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};
