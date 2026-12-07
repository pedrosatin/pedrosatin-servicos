
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { LandingPage } from './site/LandingPage';

export { faltasNoSsr } from './lib/ssrCompleto';

export const render = (): string =>
  renderToString(
    <StrictMode>
      <LandingPage />
    </StrictMode>,
  );
