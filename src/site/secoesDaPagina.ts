export const SECOES_DA_PAGINA = [
  { id: 'comparacao', palavra: 'comparação' },
  { id: 'achados', palavra: 'achados' },
  { id: 'resolvo', palavra: 'serviços' },
  { id: 'google', palavra: 'google' },
  { id: 'dominio', palavra: 'domínio' },
  { id: 'condicoes', palavra: 'condições' },
  { id: 'sobre', palavra: 'sobre' },
  { id: 'trabalhos', palavra: 'trabalhos' },
  { id: 'atendimento', palavra: 'orçamento' },
  { id: 'faq', palavra: 'perguntas' },
  { id: 'contato', palavra: 'contato' },
] as const;

export type IdSecaoDaPagina = (typeof SECOES_DA_PAGINA)[number]['id'];

export interface CondicoesDeExibicao {
  temComparacao: boolean;
  temAchados: boolean;
}

export const IDS_DA_PAGINA: readonly IdSecaoDaPagina[] = SECOES_DA_PAGINA.map(
  (secao) => secao.id,
);

export function secoesVisiveis({
  temComparacao,
  temAchados,
}: CondicoesDeExibicao): readonly IdSecaoDaPagina[] {
  const ocultas: Partial<Record<IdSecaoDaPagina, boolean>> = {
    comparacao: !temComparacao,
    achados: !temAchados,
  };
  return IDS_DA_PAGINA.filter((id) => !ocultas[id]);
}

export function rotuloDaSecao(
  id: IdSecaoDaPagina,
  visiveis: readonly IdSecaoDaPagina[] = IDS_DA_PAGINA,
): string {
  const secao = SECOES_DA_PAGINA.find((item) => item.id === id);
  if (!secao) {
    throw new Error(`Seção desconhecida: ${id}`);
  }
  const indice = visiveis.indexOf(id);
  if (indice === -1) {
    throw new Error(`Seção fora da lista visível: ${id}`);
  }
  return `${String(indice + 1).padStart(2, '0')} // ${secao.palavra}`;
}
