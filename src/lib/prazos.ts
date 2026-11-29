export const PRAZO_RESPOSTA = 'até 1 dia útil';

export const TEXTO_NOTA_FORMULARIO =
  `Respondo em ${PRAZO_RESPOSTA}. O levantamento não tem custo.`;

export const TEXTO_PRAZO_LEVANTAMENTO =
  `resposta em ${PRAZO_RESPOSTA}, sem custo`;

export const PRAZO_DEPLOY = '1 a 3 dias úteis';

export const PRAZO_LANDING = '5 a 10 dias úteis';
export const PRAZO_SITE_INSTITUCIONAL = '2 a 4 semanas';
export const PRAZO_CORRECAO_PONTUAL = '1 a 3 dias úteis';

export const TEXTO_PRAZOS_TIPICOS =
  `Landing page (página única) costuma levar de ${PRAZO_LANDING}. Site institucional, de ${PRAZO_SITE_INSTITUCIONAL}. Correção pontual, de ${PRAZO_CORRECAO_PONTUAL}.`;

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
