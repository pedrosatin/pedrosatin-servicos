import { GUIA_LOVABLE_URL, SITE_URL } from './config';
import type { FaqItem } from './faq';
import { PRAZO_DEPLOY, PRAZO_RESPOSTA } from './prazos';
import { NEEDS, NOTA_DOS_PRECOS, SERVICES, textoDoPreco, type ServiceItem } from './services';

export const PATH_PUBLICAR_LOVABLE = '/publicar-app-lovable/';
export const URL_PUBLICAR_LOVABLE = `${SITE_URL}${PATH_PUBLICAR_LOVABLE}`;

export const META_PUBLICAR_LOVABLE = {
  title: 'Publicar app do Lovable: domínio, banco e segurança',
  description:
    'Publique seu app do Lovable com domínio próprio, banco no Supabase e checklist de segurança. Duas rotas, o que cada uma exige e o valor inicial.',
  heading: 'Publicar seu app do Lovable com domínio próprio, banco e segurança',
};

export const FONTES_PUBLICAR_LOVABLE = [
  {
    label: 'Lovable: hospedagem fora do Lovable',
    href: 'https://docs.lovable.dev/tips-tricks/external-deployment-hosting',
  },
  {
    label: 'Lovable: o que você possui e o que pode mover',
    href: 'https://docs.lovable.dev/tips-tricks/deployment-hosting-ownership',
  },
  { label: 'Lovable: domínio personalizado', href: 'https://docs.lovable.dev/features/custom-domain' },
  {
    label: 'Supabase: checklist de segurança para produção',
    href: 'https://supabase.com/docs/guides/security/production-checklist',
  },
];

export const FAQ_PUBLICAR_LOVABLE: FaqItem[] = [
  {
    q: 'Preciso de plano pago no Lovable para usar domínio próprio?',
    a: [
      'Para conectar o domínio dentro do Lovable, na Rota 1, precisa: publicar em um endereço lovable.app é grátis em todos os planos, mas o domínio personalizado só existe nos planos pagos. Na Rota 2, o domínio é ligado na hospedagem de fora, e a sincronização com o GitHub que leva o código até ela existe em todos os planos.',
    ],
  },
  {
    q: 'Posso continuar editando no Lovable depois de hospedar fora?',
    a: [
      'Pode. Com a sincronização com o GitHub ligada, o Lovable continua editando e gerando prévias, e a hospedagem nova publica a partir do repositório. Cada alteração enviada ao repositório pode disparar um deploy novo, conforme a branch que você configurar na hospedagem.',
    ],
  },
  {
    q: 'A exportação do Lovable leva meu banco de dados?',
    a: [
      'Leva o código e os arquivos de migração que definem as tabelas. Os registros e os arquivos do storage saem em exportações separadas, e o Lovable libera uma exportação do banco a cada 24 horas. Confira tudo no destino antes de apagar o banco original.',
    ],
  },
  {
    q: 'Quanto tempo o domínio leva para funcionar depois de configurar o DNS?',
    a: [
      'A documentação do Lovable fala em até 72 horas para a propagação, com a maioria das mudanças no ar em poucas horas. Registros antigos de outra hospedagem no mesmo nome atrasam ou quebram o resultado, então eles saem antes.',
    ],
  },
  {
    q: 'Posso trocar o backend do Lovable por outro banco que não seja Supabase?',
    a: [
      'O Lovable suporta como destino o Supabase gerenciado ou auto-hospedado. Outro banco exige reescrever a integração do app, e levar só o Postgres não leva autenticação, storage, realtime nem Edge Functions. Esses recursos precisariam ser reimplementados.',
    ],
  },
];

const servico = (need: string): ServiceItem => {
  const encontrado = SERVICES.find((item) => item.need === need);
  if (!encontrado) throw new Error(`Serviço ausente para a necessidade: ${need}`);
  return encontrado;
};

export const SERVICO_PUBLICACAO = servico(NEEDS.publicar);
export const SERVICO_BANCO = servico(NEEDS.integrar);

export const TEXTO_PRECOS_PUBLICAR_LOVABLE = {
  publicacao: `${SERVICO_PUBLICACAO.title}: a partir de ${textoDoPreco(SERVICO_PUBLICACAO.precoInicial)}. A migração do banco não está incluída.`,
  banco: `Migração do banco para uma conta Supabase sua: o ponto de partida é o do serviço "${SERVICO_BANCO.title}", a partir de ${textoDoPreco(SERVICO_BANCO.precoInicial)}.`,
  nota: NOTA_DOS_PRECOS,
  prazo: `Publicação com domínio próprio: ${PRAZO_DEPLOY}. O primeiro retorno sai em ${PRAZO_RESPOSTA}.`,
};

export const URL_GUIA_BLOG = GUIA_LOVABLE_URL;
