import arquivo from '../../regras/regras.json';
import { notificacoesProximas } from './notificacoes';
import { Regras, validarRegras } from './regras';

const regras = validarRegras(arquivo) as Regras;
const inicio = new Date(2027, 11, 6, 12, 0);
const lista = notificacoesProximas(regras, inicio);
const tem = (y: number, m: number, d: number, h: number, texto: string) =>
  expect(lista).toContainEqual({ quando: new Date(y, m - 1, d, h, 0), texto });

test('lembretes da semana de 06/12/2027', () => {
  tem(2027, 12, 9, 7, 'Hoje é quinta: sem redes sociais, pelas almas.');
  tem(2027, 12, 10, 21, 'Hoje é noite de dormir no chão.');
  tem(2027, 12, 7, 20, 'Amanhã é Imaculada Conceição: doces permitidos.');
  tem(2027, 12, 12, 10, 'Recebeu chocolate? Oferte a uma criança pobre.');
});

test('só futuras, ordenadas e no máximo 60 (limite do iOS é 64)', () => {
  expect(lista.length).toBeLessThanOrEqual(60);
  expect(lista.every(n => n.quando > inicio)).toBe(true);
  expect(lista.map(n => +n.quando)).toEqual([...lista.map(n => +n.quando)].sort((a, b) => a - b));
  expect(notificacoesProximas(regras, inicio, 3)).toHaveLength(3);
});

test('nada no mesmo dia antes de "inicio"', () => {
  const tarde = notificacoesProximas(regras, new Date(2027, 11, 9, 8, 0));
  expect(tarde[0].texto).not.toBe('Hoje é quinta: sem redes sociais, pelas almas.');
});
