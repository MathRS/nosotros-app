import arquivo from '../../regras/regras.json';
import { penitenciasDoDia, validarRegras, Regras } from './regras';

const regras = validarRegras(arquivo) as Regras;
const ids = (d: { penitencias: { id: string }[] }) => d.penitencias.map(p => p.id);

test('quinta 09/12/2027: redes, doces, chocolate e aviso de apps', () => {
  const d = penitenciasDoDia('2027-12-09', regras);
  expect(ids(d)).toEqual(expect.arrayContaining(['redes', 'doces', 'chocolate']));
  expect(ids(d)).not.toContain('chao');
  expect(d.avisoApps).toBe(true);
  expect(d.festa).toBeNull();
});

test('imaculada libera doces', () => {
  const d = penitenciasDoDia('2027-12-08', regras);
  expect(d.festa?.nome).toBe('Imaculada Conceição');
  expect(d.penitencias.find(p => p.id === 'doces')?.texto).toBe('Hoje é Imaculada Conceição: doces e refrigerante permitidos.');
});

test('sexta 10/12/2027: dormir no chão, sem aviso de apps', () => {
  const d = penitenciasDoDia('2027-12-10', regras);
  expect(ids(d)).toContain('chao');
  expect(d.avisoApps).toBe(false);
});

test('virada de ano recalcula o calendário', () => {
  expect(penitenciasDoDia('2028-01-01', regras).festa?.nome).toBe('Santa Maria Mãe de Deus');
});

test('festas extras e removidas', () => {
  const r: Regras = { ...regras, festasExtras: [{ data: '2027-03-10', nome: 'Padroeiro' }], festasRemovidas: ['2027-08-10'] };
  expect(penitenciasDoDia('2027-03-10', r).festa?.nome).toBe('Padroeiro');
  expect(penitenciasDoDia('2027-08-10', r).festa).toBeNull();
});

test('validação', () => {
  expect(regras).not.toBeNull();
  expect(validarRegras({ ano: 2027 })).toBeNull();
  expect(validarRegras(null)).toBeNull();
  expect(validarRegras({ ...arquivo, penitencias: [{ id: 'x', titulo: 'x', tipo: 'outro' }] })).toBeNull();
  expect(validarRegras({ ...arquivo, penitencias: [{ id: 'x', titulo: 'x', tipo: 'dias_semana' }] })).toBeNull();
});

test('textoLiberado que não é texto é recusado', () => {
  expect(validarRegras({ ...arquivo, penitencias: [{ id: 'd', titulo: 'd', tipo: 'exceto_festas', textoLiberado: 5 }] })).toBeNull();
});
