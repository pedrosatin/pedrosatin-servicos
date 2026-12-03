export const NEEDS = {
  publicar: 'Fiz um projeto com IA e não sei como publicar',
  bugs: 'Meu projeto feito com IA está com bugs ou travou',
  integrar: 'Preciso integrar banco de dados, login ou pagamentos',
  lento: 'Meu site feito com IA está lento ou quebrado no celular',
  produto: 'Quero transformar meu protótipo de IA em um produto real',
  semSite: 'Ainda não tenho site',
  siteAntigo: 'Tenho um site antigo e quero refazer ou corrigir',
  google: 'Quero que meu site apareça no Google',
  naoSei: 'Ainda não sei, quero uma avaliação técnica',
} as const;

export const NEED_OPTIONS: string[] = Object.values(NEEDS);

export interface ServiceItem {
  title: string;
  short: string;
  body: string;
  need: string;
  precoInicial: number;
}

export const textoDoPreco = (valor: number): string => `R$ ${valor.toLocaleString('pt-BR')}`;

export const NOTA_DOS_PRECOS =
  'Cada valor é o ponto de partida, e o total sai fechado no orçamento antes de começar. Domínio e hospedagem ficam à parte, pagos por você nas suas contas.';

export const SERVICES: ServiceItem[] = [
  {
    title: 'Colocar seu site no ar com endereço próprio',
    short: 'Publicação de projetos do Cursor, Lovable, v0 ou Bolt na Vercel, Cloudflare ou AWS com DNS e SSL no seu nome.',
    body: 'Deploy (publicação) da aplicação em produção na Vercel, Cloudflare Pages ou AWS. Configuração de DNS no Registro.br ou provedor internacional com certificado SSL ativo. Contas e domínio sempre no seu nome.',
    need: NEEDS.publicar,
    precoInicial: 450,
  },
  {
    title: 'Consertar o que quebrou',
    short: 'Correção de erros de estado, loops, quebras no celular e travamentos que o chat da IA não resolveu.',
    body: 'Identificação da causa raiz em código TypeScript e React gerado por IA. Correção pontual de loops de renderização, estados dessincronizados e botões quebrados no celular, sem precisar refazer o projeto do zero.',
    need: NEEDS.bugs,
    precoInicial: 600,
  },
  {
    title: 'Guardar dados e ter login de usuários',
    short: 'Conexão com Supabase, Firebase ou PostgreSQL, autenticação de usuários e fluxo seguro de login.',
    body: 'Transformação de protótipos de tela em sistemas funcionais com persistência real. Modelagem de tabelas no PostgreSQL ou Supabase, login seguro (Google, e-mail e senha) e regras de proteção de dados.',
    need: NEEDS.integrar,
    precoInicial: 1500,
  },
  {
    title: 'Receber pagamentos por Pix e cartão',
    short: 'Integração de Stripe, Asaas ou Mercado Pago via Pix e cartão com liberação automática por webhooks.',
    body: 'Cobrança por assinatura ou pagamento único no Pix e cartão com Stripe, Asaas ou Mercado Pago. Configuração de webhooks para liberação imediata de acesso no banco de dados e integração de APIs externas para sua regra de negócio.',
    need: NEEDS.integrar,
    precoInicial: 1500,
  },
  {
    title: 'Site rápido no celular',
    short: 'Remoção de dependências pesadas de IA, carregamento rápido no celular e notas altas no PageSpeed.',
    body: 'Limpeza de pacotes redundantes inseridos por geradores de código, otimização de imagens e fontes. Carregamento rápido no celular e pontuação alta nas métricas oficiais do Google (Core Web Vitals).',
    need: NEEDS.lento,
    precoInicial: 900,
  },
  {
    title: 'Aparecer no Google',
    short: 'Renderização do HTML inicial, metadados Open Graph para redes sociais, sitemap e robots.txt.',
    body: 'SEO técnico: HTML semântico e pré-renderização estática para o Google indexar o conteúdo real em vez de uma tela em branco. Sitemap, robots.txt e metadados Open Graph para compartilhamento no WhatsApp e LinkedIn.',
    need: NEEDS.google,
    precoInicial: 900,
  },
];
