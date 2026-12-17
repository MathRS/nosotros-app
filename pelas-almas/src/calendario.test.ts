import { pascoa, festasDoAno } from './calendario';

const em = (ano: number, nome: string) => festasDoAno(ano).find(f => f.nome === nome)?.data;

test('páscoa', () => {
  expect(pascoa(2027)).toBe('2027-03-28');
  expect(pascoa(2028)).toBe('2028-04-16');
});

test('móveis do Brasil 2027', () => {
  expect(em(2027, 'Epifania do Senhor')).toBe('2027-01-03');
  expect(em(2027, 'Ascensão do Senhor')).toBe('2027-05-09');
  expect(em(2027, 'Corpus Christi')).toBe('2027-05-27');
  expect(em(2027, 'São Pedro e São Paulo')).toBe('2027-07-04');
  expect(em(2027, 'Assunção de Nossa Senhora')).toBe('2027-08-15');
  expect(em(2027, 'Todos os Santos')).toBe('2027-11-07');
  expect(em(2027, 'Cristo Rei')).toBe('2027-11-21');
});

test('anunciação na Semana Santa vai para segunda após o 2º domingo da Páscoa', () => {
  expect(em(2027, 'Anunciação do Senhor')).toBe('2027-04-05');
});

test('são josé num domingo da Quaresma vai para segunda', () => {
  // 2028: Páscoa 16/04, 19/03 é domingo da Quaresma
  expect(em(2028, 'São José')).toBe('2028-03-20');
});

test('imaculada num domingo vai para 09/12', () => {
  // 08/12/2024 foi domingo
  expect(em(2024, 'Imaculada Conceição')).toBe('2024-12-09');
});

test('batismo do Senhor e sagrada família', () => {
  expect(em(2027, 'Batismo do Senhor')).toBe('2027-01-10');
  expect(em(2027, 'Sagrada Família')).toBe('2027-12-26');
  // 2022: Natal num domingo → sem domingo na oitava → 30/12
  expect(em(2022, 'Sagrada Família')).toBe('2022-12-30');
  // Epifania em 07/01 → Batismo na segunda 08/01 (2024)
  expect(em(2024, 'Epifania do Senhor')).toBe('2024-01-07');
  expect(em(2024, 'Batismo do Senhor')).toBe('2024-01-08');
});

test('festas fixas', () => {
  expect(festasDoAno(2027).find(f => f.data === '2027-08-06')).toMatchObject({ nome: 'Transfiguração do Senhor', grau: 'festa' });
  expect(em(2027, 'Nossa Senhora Aparecida')).toBe('2027-10-12');
});

test('2027 tem entre 40 e 50 dias, ordenados', () => {
  const lista = festasDoAno(2027);
  expect(lista.length).toBeGreaterThanOrEqual(40);
  expect(lista.length).toBeLessThanOrEqual(50);
  expect([...lista].sort((a, b) => a.data.localeCompare(b.data))).toEqual(lista);
});

test('festa de santo em domingo, na Semana Santa ou na oitava da Páscoa não é celebrada', () => {
  expect(em(2027, 'São Marcos')).toBeUndefined(); // 25/04/2027 domingo
  expect(em(2027, 'São Tiago')).toBeUndefined(); // 25/07/2027 domingo
  expect(em(2019, 'São Marcos')).toBeUndefined(); // quinta da oitava da Páscoa
  expect(em(2028, 'Transfiguração do Senhor')).toBe('2028-08-06'); // festa do Senhor vence o domingo
});
