import React from 'react';
import { tituloDaSecao, type IdSecaoDaPagina } from '../secoesDaPagina';

interface TituloDaSecaoProps {
  id: IdSecaoDaPagina;
}

export const TituloDaSecao: React.FC<TituloDaSecaoProps> = ({ id }) => (
  <h2 className="lp-h2">{tituloDaSecao(id)}</h2>
);
