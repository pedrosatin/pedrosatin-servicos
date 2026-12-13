import React from 'react';
import { FAQ_ITEMS } from '../../lib/faq';
import { RotuloDaSecao } from './RotuloDaSecao';

const URL_RE = /(https?:\/\/[^\s]+)/g;

function paragraphWithLinks(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let offset = 0;
  for (const part of text.split(URL_RE)) {
    const key = `${offset}:${part.slice(0, 16)}`;
    offset += part.length;
    if (!/^https?:\/\//.test(part)) {
      nodes.push(<React.Fragment key={key}>{part}</React.Fragment>);
      continue;
    }
    const trailing = part.match(/[.,;:!?)]+$/)?.[0] ?? '';
    const href = trailing ? part.slice(0, -trailing.length) : part;
    nodes.push(
      <React.Fragment key={key}>
        <a href={href} rel="noopener noreferrer">
          {href}
        </a>
        {trailing}
      </React.Fragment>,
    );
  }
  return nodes;
}

export const FaqSection: React.FC = () => (
      <section className="lp-faq" id="faq">
        <div className="lp-wrap">
          <RotuloDaSecao id="faq" />
          <h2 className="lp-h2">Perguntas frequentes</h2>
          <p className="lp-h2-sub">
            Respostas diretas para as dúvidas mais comuns.
          </p>
          <div className="lp-faq-list">
            {FAQ_ITEMS.map((item, index) => (
              <details
                key={item.q}
                className="lp-faq-item"
                name="faq"
                open={index === 0}
              >
                <summary className="lp-faq-button">
                  <span>{item.q}</span>
                  <span className="lp-faq-sign" aria-hidden="true" />
                </summary>
                <div className="lp-faq-answer">
                  {item.a.map((paragraph) => (
                    <p key={paragraph}>{paragraphWithLinks(paragraph)}</p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>
);
