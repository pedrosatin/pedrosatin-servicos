import React from 'react';
import { CONTACT, PROFILE } from '../lib/config';
import { contatoWhatsAppUrl } from '../lib/message';
import {
  FAQ_PUBLICAR_LOVABLE,
  FONTES_PUBLICAR_LOVABLE,
  META_PUBLICAR_LOVABLE,
  TEXTO_PRECOS_PUBLICAR_LOVABLE,
  URL_GUIA_BLOG,
} from '../lib/publicarLovable';
import { buildPublicarLovableStructuredData } from '../lib/structuredData';
import './LandingPage.css';
import { FaqLista } from './components/FaqSection';

const Cabecalho: React.FC = () => (
  <header className="lp-header">
    <div className="lp-wrap lp-header-inner">
      <a href="/" className="lp-brand">
        <span className="lp-brand-mark">ps</span>
        <span className="lp-brand-text">
          <span className="lp-brand-name">Pedro Satin</span>
          <span className="lp-brand-role">engenharia web</span>
        </span>
      </a>
      <a className="lp-btn lp-btn-ghost" href="/">
        Página inicial
      </a>
    </div>
  </header>
);

const Rodape: React.FC = () => (
  <footer className="lp-footer">
    <div className="lp-wrap lp-footer-inner">
      <div className="lp-footer-main">
        <span className="lp-footer-name">{CONTACT.name}</span>
        <span className="lp-footer-role">engenharia de software e desenvolvimento web</span>
        <span className="lp-footer-remote">atendimento remoto</span>
      </div>
      <div className="lp-signature">
        <span className="lp-signature-label">contato</span>
        <a className="lp-footer-whatsapp" href={contatoWhatsAppUrl()} target="_blank" rel="noopener noreferrer">
          {CONTACT.whatsappDisplay}
        </a>
        <a className="lp-footer-link" href="/">
          Página inicial
        </a>
        <a className="lp-footer-link" href={PROFILE.portfolio} target="_blank" rel="noopener noreferrer">
          {CONTACT.handle}
        </a>
      </div>
    </div>
  </footer>
);

const Hero: React.FC = () => (
  <section className="lp-hero">
    <div className="lp-wrap lp-guia-texto">
      <p className="lp-eyebrow">Lovable, domínio, banco e segurança</p>
      <h1 className="lp-title">{META_PUBLICAR_LOVABLE.heading}</h1>
      <p className="lp-lede">
        O caminho mais curto é ficar no Lovable: publicar o projeto, conectar o domínio em um
        plano pago e ajustar o DNS. Compare com a saída do Lovable quando quiser usar o domínio
        próprio sem depender do plano pago, ou quando precisar de pipeline de deploy próprio, de
        uma regra de conformidade ou do banco numa conta sua. Abaixo estão as duas rotas, o que
        muda em cada uma, um checklist de segurança e o que eu faço por você.
      </p>
    </div>
  </section>
);

const Rota1: React.FC = () => (
  <section className="lp-guia-sec" id="rota-1">
    <div className="lp-wrap lp-guia-texto">
      <h2 className="lp-h2">Rota 1: ficar no Lovable e ligar o domínio</h2>
      <p>
        Publicar em um endereço lovable.app é grátis em todos os planos. O domínio próprio exige
        plano pago, e o projeto precisa estar publicado para o domínio começar a servir o site.
        Você pode comprar o domínio pelo próprio Lovable ou conectar um que já tem em outro
        registrador.
      </p>
      <p>
        No domínio de outro registrador, o Lovable mostra os registros DNS que você cria no
        provedor. Apague os registros A, AAAA ou CNAME antigos do mesmo nome, porque eles podem
        mandar parte dos visitantes para a hospedagem anterior. A propagação leva até 72 horas,
        com a maioria das mudanças no ar em poucas horas, e o certificado HTTPS sai
        automaticamente.
      </p>
      <p>
        Use esta rota quando o app já funciona, o banco embutido atende e você só quer um
        endereço profissional. A documentação do Lovable recomenda começar por ela e mover uma
        peça apenas diante de uma restrição real.
      </p>
    </div>
  </section>
);

const Rota2: React.FC = () => (
  <section className="lp-guia-sec" id="rota-2">
    <div className="lp-wrap lp-guia-texto">
      <h2 className="lp-h2">Rota 2: sair do Lovable</h2>
      <p>
        Faz sentido com pipeline de deploy próprio, regra de conformidade ou de residência de
        dados, política de hospedagem da empresa ou o desejo de ter o banco numa conta Supabase
        sua. O custo também entra na conta: no Lovable o domínio próprio exige plano pago, e fora
        dele dá para usar o plano gratuito da hospedagem. Confira os limites antes, porque o
        gratuito da Vercel, por exemplo, é só para projeto pessoal não comercial, e o backend
        embutido continua consumindo créditos do Lovable enquanto o banco estiver lá.
      </p>
      <p>
        Trocar a hospedagem não leva o banco junto. São duas decisões separadas, e dá para tomar
        só a primeira.
      </p>
      <h3>Passo 1: código e hospedagem do front-end</h3>
      <p>
        Ligue a sincronização com o GitHub, que existe em todos os planos (o download do .zip
        exige plano pago). Os apps React + Vite mais antigos viram arquivos estáticos e rodam em
        Cloudflare Pages, Vercel ou Netlify. Os apps mais novos, em TanStack Start, executam
        código de servidor e precisam de uma hospedagem que rode essa parte, e o build detecta
        Vercel, Netlify e Cloudflare Pages sem configuração. Defina as variáveis de ambiente,
        inclua a nova URL nos redirecionamentos de login e teste em um endereço temporário antes
        de apontar o domínio. O banco, o login e os arquivos continuam no backend embutido do
        Lovable, e o app publicado fora segue acessando esse backend.
      </p>
      <h3>Passo 2: o backend não vem no repositório</h3>
      <p>
        O repositório traz o código e os arquivos de migração que definem as tabelas. Não traz
        os registros do banco, os arquivos do storage, os segredos nem a configuração dos
        provedores de login. Para tirar o banco do Lovable, os destinos suportados são o
        Supabase gerenciado, num projeto na sua conta, e o Supabase auto-hospedado. Prefira o
        gerenciado: no auto-hospedado, backups, atualizações e monitoramento passam a ser seus,
        e só se justifica com exigência de infraestrutura própria.
      </p>
      <p>
        A ordem é criar o projeto no Supabase, aplicar as migrações na sequência, restaurar a
        exportação do banco (as contas de usuário vão junto, com o hash das senhas), refazer os
        provedores de login, copiar os arquivos do storage, recriar segredos, Edge Functions e
        agendamentos, e só então testar e trocar o tráfego. Conectores e recursos de IA que
        passam pelo Lovable precisam de substituto, e quem estava logado entra de novo.
      </p>
      <p>
        Só apague o banco no Lovable depois de baixar e conferir a exportação e os arquivos: a
        remoção é permanente. Trocar o domínio também não cancela a assinatura do Lovable.
      </p>
    </div>
  </section>
);

const ChecklistDeSeguranca: React.FC = () => (
  <section className="lp-guia-sec" id="seguranca">
    <div className="lp-wrap lp-guia-texto">
      <h2 className="lp-h2">Checklist de segurança antes de usar dados reais</h2>
      <ul className="lp-guia-lista">
        <li>
          RLS (Row Level Security) ligado em todas as tabelas, com políticas que façam sentido.
          A chave pública do Supabase vai dentro do app, e uma tabela sem RLS deixa qualquer
          cliente ler e alterar os dados.
        </li>
        <li>
          A chave service_role e os segredos de terceiros, como o de pagamento, ficam só no
          servidor ou nas Edge Functions. Variáveis VITE_ entram no código que o navegador baixa.
        </li>
        <li>
          Rode o Security Advisor do Supabase e a verificação de segurança do Lovable. O próprio
          Lovable avisa que as verificações dele não garantem que o app esteja seguro.
        </li>
        <li>
          Confirmação de e-mail ligada no login, SMTP próprio para os e-mails de autenticação e
          verificação em dois fatores na conta do Supabase.
        </li>
        <li>
          Confirme como funcionam os backups do seu plano: no plano gratuito do Supabase eles
          não ficam disponíveis para download.
        </li>
        <li>
          Política de privacidade publicada quando o app coletar dados pessoais, para atender à
          LGPD. Isto é um apontamento técnico, não um parecer jurídico.
        </li>
      </ul>
    </div>
  </section>
);

const OQueEuFaco: React.FC = () => (
  <section className="lp-guia-sec" id="o-que-eu-faco">
    <div className="lp-wrap lp-guia-texto">
      <h2 className="lp-h2">O que eu faço e o que fica com você</h2>
      <p>
        Eu configuro a publicação, o DNS e o HTTPS, monto o deploy automático a partir do
        repositório e, na Rota 2, migro o backend. Domínio, contas de hospedagem e de Supabase e
        o repositório ficam no seu nome desde o primeiro dia, e não há mensalidade. Você paga
        domínio e hospedagem direto aos provedores e me dá acesso ao projeto.
      </p>
      <ul className="lp-guia-lista">
        <li>{TEXTO_PRECOS_PUBLICAR_LOVABLE.publicacao}</li>
        <li>{TEXTO_PRECOS_PUBLICAR_LOVABLE.banco}</li>
      </ul>
      <p>{TEXTO_PRECOS_PUBLICAR_LOVABLE.nota}</p>
      <p>{TEXTO_PRECOS_PUBLICAR_LOVABLE.prazo}</p>
    </div>
  </section>
);

const PerguntasFrequentes: React.FC = () => (
  <section className="lp-faq" id="perguntas">
    <div className="lp-wrap">
      <h2 className="lp-h2">Perguntas sobre publicar app do Lovable</h2>
      <FaqLista items={FAQ_PUBLICAR_LOVABLE} />
    </div>
  </section>
);

const ProximoPasso: React.FC = () => (
  <section className="lp-guia-sec" id="proximo-passo">
    <div className="lp-wrap lp-guia-texto">
      <h2 className="lp-h2">Quer que eu faça isso no seu projeto?</h2>
      <p>
        Descreva o projeto no formulário da página inicial e eu respondo com o levantamento. Se
        prefere fazer sozinho, o{' '}
        <a href={URL_GUIA_BLOG} rel="noopener noreferrer">
          passo a passo no blog (Lovable, GitHub e domínio próprio)
        </a>{' '}
        cobre a hospedagem da Rota 2, sem a migração do banco.
      </p>
      <div className="lp-guia-acoes">
        <a className="lp-btn lp-btn-solid lp-btn-lg" href="/#atendimento">
          Pedir orçamento
        </a>
        <a className="lp-btn lp-btn-ghost lp-btn-lg" href="/">
          Ver todos os serviços
        </a>
      </div>
      <p className="lp-guia-fontes-titulo">Documentação consultada em dezembro de 2026</p>
      <ul className="lp-guia-lista lp-guia-fontes">
        {FONTES_PUBLICAR_LOVABLE.map((fonte) => (
          <li key={fonte.href}>
            <a href={fonte.href} rel="noopener noreferrer">
              {fonte.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export const PublicarLovablePage: React.FC = () => (
  <div className="lp lp-guia">
    <Cabecalho />
    <main className="lp-main">
      <Hero />
      <Rota1 />
      <Rota2 />
      <ChecklistDeSeguranca />
      <OQueEuFaco />
      <PerguntasFrequentes />
      <ProximoPasso />
    </main>
    <Rodape />
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: buildPublicarLovableStructuredData() }}
    />
  </div>
);
