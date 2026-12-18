import arquivo from '../../regras/regras.json';
import { penitenciasDoDia, regrasDaMissao, validarRegras, Regras } from './regras';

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

describe('missões', () => {
  const comMissao = validarRegras({
    ...arquivo,
    missoes: [{ id: 'sp', nome: 'Missão São Paulo',
      festasExtras: [{ data: '2027-09-20', nome: 'Festa da Padroeira' }],
      festasRemovidas: ['2027-08-10'],
      penitencias: [{ id: 'terco', titulo: 'Terço pelas almas', tipo: 'dias_semana', dias: [1] }] }],
  }) as Regras;

  test('missão acrescenta festas, remove festas e soma penitências às gerais', () => {
    const r = regrasDaMissao(comMissao, 'sp');
    expect(penitenciasDoDia('2027-09-20', r).festa?.nome).toBe('Festa da Padroeira');
    expect(penitenciasDoDia('2027-08-10', r).festa).toBeNull();
    const segunda = penitenciasDoDia('2027-12-06', r);
    expect(ids(segunda)).toEqual(expect.arrayContaining(['terco', 'doces', 'chocolate']));
  });

  test('sem missão ou missão que não existe usa só as gerais', () => {
    expect(penitenciasDoDia('2027-09-20', regrasDaMissao(comMissao, null)).festa).toBeNull();
    expect(ids(penitenciasDoDia('2027-12-06', regrasDaMissao(comMissao, 'sumiu')))).not.toContain('terco');
  });

  test('missão malformada invalida o arquivo', () => {
    expect(validarRegras({ ...arquivo, missoes: [{ id: 'x', nome: 'X', festasExtras: [{ data: '20/09/2027', nome: 'P' }] }] })).toBeNull();
    expect(validarRegras({ ...arquivo, missoes: [{ id: 'x', nome: 'X', penitencias: [{ id: 'a', titulo: 'a', tipo: 'outro' }] }] })).toBeNull();
    expect(validarRegras({ ...arquivo, missoes: [{ nome: 'sem id' }] })).toBeNull();
  });
});
