import { lerCsv } from './csv';

test('linhas, aspas, vírgulas e quebras dentro de aspas', () => {
  expect(lerCsv('a,b\r\n"x, y","diz ""oi"""\n"linha\nnova",\n')).toEqual([
    ['a', 'b'],
    ['x, y', 'diz "oi"'],
    ['linha\nnova', ''],
  ]);
});

test('texto vazio não tem linhas', () => {
  expect(lerCsv('')).toEqual([]);
});
