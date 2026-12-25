import React from 'react';
import { NOTA_DOS_PRECOS, SERVICES, textoDoPreco } from '../../lib/services';
import { TituloDaSecao } from './TituloDaSecao';

interface ServicesSectionProps {
  onQueroResolver: (need: string) => void;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({ onQueroResolver }) => (
  <section className="lp-services" id="resolvo">
    <div className="lp-wrap">
      <TituloDaSecao id="resolvo" />
      <p className="lp-service-nota">{NOTA_DOS_PRECOS}</p>
      <div className="lp-service-grid">
        {SERVICES.map((service) => (
          <article key={service.title} className="lp-service">
            <h3>{service.title}</h3>
            <p>{service.body}</p>
            <p className="lp-service-price">
              a partir de <strong>{textoDoPreco(service.precoInicial)}</strong>
            </p>
            <a
              className="lp-service-cta"
              href="#atendimento"
              aria-label={`Quero resolver isso: ${service.title}`}
              onClick={(event) => {
                event.preventDefault();
                onQueroResolver(service.need);
              }}
            >
              Quero resolver isso
            </a>
          </article>
        ))}
      </div>
    </div>
  </section>
);
