import { useEffect, useRef, useState } from 'react';
import { DADOS_DE_DEV, ESTADOS_DOS_DADOS, estadoDosDados, type EstadoDosDados } from './dadosDeDev';
import './SeletorDeDados.css';

interface SeletorDeDadosProps {
  onAnalisar: (dominio: string) => void;
}

const SeletorDeDados = ({ onAnalisar }: SeletorDeDadosProps) => {
  const [estado, setEstado] = useState(() => estadoDosDados(window.location.search));
  const analisar = useRef(onAnalisar);

  useEffect(() => {
    analisar.current = onAnalisar;
  });

  useEffect(() => {
    analisar.current(DADOS_DE_DEV[estado]().result.domain);
  }, [estado]);

  const escolher = (proximo: EstadoDosDados): void => {
    const url = new URL(window.location.href);
    url.searchParams.set('dados', proximo);
    window.history.replaceState(window.history.state, '', url);
    setEstado(proximo);
  };

  return (
    <div className="dev-dados" role="group" aria-label="Dados da auditoria (só em dev)">
      {ESTADOS_DOS_DADOS.map(([chave, rotulo]) => (
        <button key={chave} type="button" aria-pressed={estado === chave} onClick={() => escolher(chave)}>
          {rotulo}
        </button>
      ))}
    </div>
  );
};

export default SeletorDeDados;
