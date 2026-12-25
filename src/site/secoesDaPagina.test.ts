import { describe, expect, test } from 'vitest';
import { SECOES_DO_MENU } from './secoesDoMenu';
import {
  IDS_DA_PAGINA,
  SECOES_DA_PAGINA,
  tituloDaSecao,
  secoesVisiveis,
  type IdSecaoDaPagina,
} from './secoesDaPagina';

describe('SECOES_DA_PAGINA e tituloDaSecao', () => {
  test('cada seção tem título próprio, sem numeração', () => {
    const titulos = IDS_DA_PAGINA.map((id) => tituloDaSecao(id));

    expect(new Set(titulos).size).toBe(titulos.length);
    for (const titulo of titulos) {
      expect(titulo).not.toMatch(/^\d|\/\//);
    }
  });

  test('não repete identificadores e cobre todas as seções com h2 do menu', () => {
    const ids = SECOES_DA_PAGINA.map((secao) => secao.id);
    expect(new Set(ids).size).toBe(ids.length);

    const idsDoMenuComH2 = SECOES_DO_MENU.map((secao) => secao.id).filter((id) => id !== 'analise');
    for (const id of idsDoMenuComH2) {
      expect(ids).toContain(id);
    }
  });

  test('lista as seções na ordem nos três estados de exibição', () => {
    const fixas = [
      'resolvo',
      'google',
      'dominio',
      'condicoes',
      'sobre',
      'trabalhos',
      'atendimento',
      'faq',
      'contato',
    ];

    expect(secoesVisiveis({ temComparacao: false, temAchados: false })).toEqual(fixas);
    expect(secoesVisiveis({ temComparacao: true, temAchados: true })).toEqual(['comparacao', 'achados', ...fixas]);
    expect(secoesVisiveis({ temComparacao: false, temAchados: true })).toEqual(['achados', ...fixas]);
  });

  test('rejeita identificador fora da lista', () => {
    expect(() => tituloDaSecao('inexistente' as IdSecaoDaPagina)).toThrow();
  });
});
