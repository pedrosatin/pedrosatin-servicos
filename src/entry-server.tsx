import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { LandingPage } from './site/LandingPage';
import { META_PUBLICAR_LOVABLE, URL_PUBLICAR_LOVABLE } from './lib/publicarLovable';
import { PublicarLovablePage } from './site/PublicarLovablePage';

export { faltasNoSsr } from './lib/ssrCompleto';

export const render = (): string =>
  renderToString(
    <StrictMode>
      <LandingPage />
    </StrictMode>,
  );

export const renderPublicarLovable = () => ({
  title: META_PUBLICAR_LOVABLE.title,
  description: META_PUBLICAR_LOVABLE.description,
  url: URL_PUBLICAR_LOVABLE,
  body: renderToString(
    <StrictMode>
      <PublicarLovablePage />
    </StrictMode>,
  ),
});
