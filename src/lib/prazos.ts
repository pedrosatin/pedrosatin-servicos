export const PRAZO_RESPOSTA = 'até 1 dia útil';

export const TEXTO_NOTA_FORMULARIO =
  `Respondo em ${PRAZO_RESPOSTA}. O levantamento não tem custo.`;

export const TEXTO_PRAZO_LEVANTAMENTO =
  `resposta em ${PRAZO_RESPOSTA}, sem custo`;

export const PRAZO_DEPLOY = '1 a 3 dias úteis';

export interface EtapaDepois {
  etapa: string;
  prazo: string;
  voceFaz: string;
}

export const ETAPAS_DEPOIS: EtapaDepois[] = [
  {
    etapa: 'Levantamento',
    prazo: TEXTO_PRAZO_LEVANTAMENTO,
    voceFaz: 'manda o link ou descreve o projeto',
  },
  {
    etapa: 'Orçamento',
    prazo: 'junto com o levantamento',
    voceFaz: 'aprova o escopo escrito e o valor',
  },
  {
    etapa: 'Execução e entrega',
    prazo: `deploy em ${PRAZO_DEPLOY}; demais serviços, o prazo do orçamento`,
    voceFaz: 'cria as contas no seu nome (domínio, hospedagem) e me dá acesso',
  },
];
