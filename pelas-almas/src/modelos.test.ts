import { readFileSync } from 'fs';
import { join } from 'path';
import arquivo from '../../regras/regras.json';
import { lerCsv } from './csv';
import { lerFestas, lerMissoes, lerPenitencias } from './planilhas';

const modelo = (nome: string) => lerCsv(readFileSync(join(__dirname, '../../regras/modelos', nome), 'utf8'));

test('modelos das planilhas são lidos sem erro', () => {
  expect(lerFestas(modelo('geral-Festas.csv'))).not.toBeNull();
  expect(lerMissoes(modelo('geral-Missoes.csv'))).not.toBeNull();
  expect(lerPenitencias(modelo('missao-Penitencias.csv'))).toEqual([]);
  expect(lerFestas(modelo('missao-Festas.csv'))?.festasExtras).toHaveLength(1);
});

test('modelo da Geral tem as mesmas penitências de regras.json (sem os ids)', () => {
  const semId = ({ id, ...p }: any) => p;
  expect(lerPenitencias(modelo('geral-Penitencias.csv'))!.map(semId)).toEqual(arquivo.penitencias.map(semId));
});
