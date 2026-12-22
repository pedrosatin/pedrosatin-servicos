import { countWhatsAppClick } from '../../lib/analytics';
import React from 'react';
import { CONTACT } from '../../lib/config';
import { briefingWhatsAppUrl, contatoWhatsAppUrl, type Briefing } from '../../lib/message';
import { ETAPAS_DEPOIS, TEXTO_NOTA_FORMULARIO } from '../../lib/prazos';
import { NEED_OPTIONS } from '../../lib/services';
import type { AuditResult } from '../../lib/types';
import { ID_CAMPO_ATIVIDADE, ID_CAMPO_LINK, ID_CAMPO_NOME, ID_CAMPO_NOTAS } from '../fieldIds';
import { RotuloDaSecao } from './RotuloDaSecao';

const DESCRICAO_DA_ETAPA: Record<string, string> = {
  Levantamento:
    'conversamos sobre o projeto e necessidades. Se houver link, eu analiso a saúde técnica.',
  Orçamento: 'valor fechado do trabalho com escopo escrito e prazo claro.',
  'Execução e entrega':
    'desenvolvimento com acompanhamento, publicação nas suas contas e auditoria final.',
};

interface BriefingFieldsProps {
  briefing: Briefing;
  onChange: (next: Briefing) => void;
}

const BriefingStepIdentificacao: React.FC<BriefingFieldsProps> = ({ briefing, onChange }) => (
  <div className="lp-field-step">
    <span className="lp-step-badge">1</span>
    <div className="lp-step-body">
      <h3>Quem é você</h3>
      <div className="lp-field-row">
        <label className="lp-field">
          <span>Nome</span>
          <input
            id={ID_CAMPO_NOME}
            name="nome"
            value={briefing.name}
            onChange={(event) => onChange({ ...briefing, name: event.target.value })}
            placeholder="como devo te chamar"
            autoComplete="name"
          />
        </label>
        <label className="lp-field">
          <span>Atividade ou projeto</span>
          <input
            id={ID_CAMPO_ATIVIDADE}
            name="atividade"
            value={briefing.activity}
            onChange={(event) => onChange({ ...briefing, activity: event.target.value })}
            placeholder="app feito com IA, sistema, clínica, loja virtual"
            autoComplete="off"
          />
        </label>
      </div>
    </div>
  </div>
);

const BriefingStepNecessidade: React.FC<BriefingFieldsProps> = ({ briefing, onChange }) => (
  <div className="lp-field-step">
    <span className="lp-step-badge">2</span>
    <div className="lp-step-body">
      <h3 id="atendimento-necessidade">Do que você precisa</h3>
      <fieldset className="lp-needs" aria-labelledby="atendimento-necessidade">
        {NEED_OPTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className={`lp-need ${briefing.need === item ? 'active' : ''}`}
            aria-pressed={briefing.need === item}
            onClick={() => onChange({ ...briefing, need: item })}
          >
            {item}
          </button>
        ))}
      </fieldset>
    </div>
  </div>
);

const BriefingStepSituacao: React.FC<BriefingFieldsProps> = ({ briefing, onChange }) => (
  <div className="lp-field-step">
    <span className="lp-step-badge">3</span>
    <div className="lp-step-body">
      <h3>Situação atual</h3>
      <label className="lp-field">
        <span>Link do projeto ou site atual (opcional)</span>
        <input
          id={ID_CAMPO_LINK}
          name="link"
          value={briefing.currentSite}
          onChange={(event) => onChange({ ...briefing, currentSite: event.target.value })}
          placeholder="seusite.com.br, link do Lovable/v0/Bolt ou deixe em branco"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="url"
        />
      </label>
      <label className="lp-field">
        <span>Algo que eu deva saber antes</span>
        <textarea
          id={ID_CAMPO_NOTAS}
          name="notas"
          value={briefing.notes}
          onChange={(event) => onChange({ ...briefing, notes: event.target.value })}
          placeholder="ferramenta usada (Cursor, Lovable, v0, Bolt), erros encontrados, integrações necessárias"
          autoComplete="off"
          rows={3}
        />
      </label>
    </div>
  </div>
);

const RequestSidebar: React.FC = () => (
  <aside className="lp-request-side">
    <h3>O que acontece depois</h3>
    <ol className="lp-etapas">
      {ETAPAS_DEPOIS.map((item) => (
        <li key={item.etapa}>
          <strong>{item.etapa}</strong>
          <span>{DESCRICAO_DA_ETAPA[item.etapa]}</span>
          <dl>
            <div>
              <dt>Prazo</dt>
              <dd>{item.prazo}</dd>
            </div>
            <div>
              <dt>Você faz</dt>
              <dd>{item.voceFaz}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ol>
    <div className="lp-request-contact">
      <span>WhatsApp</span>
      <a href={contatoWhatsAppUrl()} target="_blank" rel="noopener noreferrer">
        {CONTACT.whatsappDisplay}
      </a>
    </div>
  </aside>
);

interface RequestSectionProps {
  briefing: Briefing;
  onChange: (next: Briefing) => void;
  result: AuditResult | null;
}

export const RequestSection: React.FC<RequestSectionProps> = ({
  briefing,
  onChange,
  result,
}) => {
  const briefingReady = briefing.name.trim().length > 0 && briefing.need.trim().length > 0;

  return (
    <section className="lp-request" id="atendimento">
      <div className="lp-wrap">
        <RotuloDaSecao id="atendimento" />
        <h2 className="lp-h2">Solicitar orçamento em 3 passos</h2>
        <p className="lp-h2-sub">
          Preencha o essencial abaixo. O botão gera a mensagem pronta no WhatsApp com o diagnóstico da análise se você tiver rodado.
        </p>

        <div className="lp-request-grid">
          <div className="lp-request-form">
            <BriefingStepIdentificacao briefing={briefing} onChange={onChange} />
            <BriefingStepNecessidade briefing={briefing} onChange={onChange} />
            <BriefingStepSituacao briefing={briefing} onChange={onChange} />

            <div className="lp-request-submit">
              <p className="lp-request-note">{TEXTO_NOTA_FORMULARIO}</p>
              <div className="lp-request-action">
                <a
                  className="lp-btn lp-btn-solid lp-btn-lg lp-btn-pronto"
                  href={briefingWhatsAppUrl(briefing, result)}
                  hidden={!briefingReady}
                  onClick={() => countWhatsAppClick('whatsapp_form_click')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Abrir WhatsApp com esta mensagem
                </a>
                <button
                  type="button"
                  className="lp-btn lp-btn-solid lp-btn-lg disabled"
                  hidden={briefingReady}
                  disabled
                >
                  Preencha nome e necessidade
                </button>
              </div>
            </div>
          </div>

          <RequestSidebar />
        </div>
      </div>
    </section>
  );
};
