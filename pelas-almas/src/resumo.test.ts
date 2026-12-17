import arquivo from '../../regras/regras.json';
import { proximosDias } from './resumo';
import { Regras, validarRegras } from './regras';

test('60 dias a partir de hoje', () => {
  const dias = proximosDias(validarRegras(arquivo) as Regras, new Date(2027, 11, 6, 15), 60);
  expect(dias).toHaveLength(60);
  expect(dias[0].data).toBe('2027-12-06');
  expect(dias[59].data).toBe('2028-02-03');
  expect(dias[3].avisoApps).toBe(true);
});
