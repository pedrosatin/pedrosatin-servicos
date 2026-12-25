export const SECOES_DA_PAGINA = [
  { id: 'comparacao', titulo: 'Celular e computador, lado a lado' },
  { id: 'achados', titulo: 'Achados da análise' },
  { id: 'resolvo', titulo: 'O que eu resolvo' },
  { id: 'google', titulo: 'Por que seu projeto de IA não aparece no Google?' },
  { id: 'dominio', titulo: 'Domínio e infraestrutura no seu nome' },
  { id: 'condicoes', titulo: 'Como o trabalho funciona' },
  { id: 'sobre', titulo: 'Quem faz o trabalho' },
  { id: 'trabalhos', titulo: 'Sites no ar' },
  { id: 'atendimento', titulo: 'Solicitar orçamento em 3 passos' },
  { id: 'faq', titulo: 'Perguntas frequentes' },
  { id: 'contato', titulo: 'Pronto para colocar seu projeto no ar?' },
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

export function tituloDaSecao(id: IdSecaoDaPagina): string {
  const secao = SECOES_DA_PAGINA.find((item) => item.id === id);
  if (!secao) {
    throw new Error(`Seção desconhecida: ${id}`);
  }
  return secao.titulo;
}
