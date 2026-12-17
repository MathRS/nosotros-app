const test = require('node:test');
const assert = require('node:assert');
const v = require('../src/validar');

const ok = (r) => assert.strictEqual(r.ok, true, JSON.stringify(r));
const erro = (r, campo) => { assert.strictEqual(r.ok, false); assert.ok(campo in r.erros, `esperava erro em ${campo}: ${JSON.stringify(r.erros)}`); };

test('dataValida', () => {
  assert.strictEqual(v.dataValida('2026-12-17'), true);
  assert.strictEqual(v.dataValida('2026-02-30'), false);
  assert.strictEqual(v.dataValida('2026-2-3'), false);
  assert.strictEqual(v.dataValida(20261217), false);
});

test('corpo não-objeto', () => {
  for (const c of [null, 'x', 5, [], undefined]) assert.deepStrictEqual(v.validarCliente(c), { ok: false, erros: { _: 'corpo inválido' } });
});

test('cliente', () => {
  const r = v.validarCliente({ nome: '  Ana  ', telefone: '(11) 98888-7777', email: 'a@b.com', admin: true });
  ok(r);
  assert.deepStrictEqual(r.valor, { nome: 'Ana', telefone: '11988887777', email: 'a@b.com' });
  erro(v.validarCliente({}), 'nome');
  erro(v.validarCliente({ nome: 'x'.repeat(121) }), 'nome');
  erro(v.validarCliente({ nome: 'a', telefone: '123' }), 'telefone');
  erro(v.validarCliente({ nome: 'a', telefone: '1'.repeat(14) }), 'telefone');
  erro(v.validarCliente({ nome: 'a', email: 'abc' }), 'email');
  erro(v.validarCliente({ nome: 'a', endereco: 'x'.repeat(301) }), 'endereco');
  erro(v.validarCliente({ nome: 'a', observacoes: 'x'.repeat(2001) }), 'observacoes');
  ok(v.validarCliente({ telefone: '' }, { parcial: true }));
  erro(v.validarCliente({ nome: '' }, { parcial: true }), 'nome');
  assert.deepStrictEqual(v.validarCliente({}, { parcial: true }).valor, {});
});

test('negocio', () => {
  const r = v.validarNegocio({ cliente_id: 3, titulo: ' Casa ', valor_centavos: 1000, dispositivos: ['som', 'rede'], etiquetas: ['vip'],
    data_instalacao: '2026-03-01', prazo: '2026-04-01', horas_estimadas: 12.5, responsavel_id: 1, participante_id: null, x: 1 });
  ok(r);
  assert.strictEqual(r.valor.titulo, 'Casa');
  assert.strictEqual(r.valor.dispositivos, '["som","rede"]');
  assert.strictEqual(r.valor.etiquetas, '["vip"]');
  assert.strictEqual(r.valor.participante_id, null);
  assert.ok(!('x' in r.valor));
  erro(v.validarNegocio({ titulo: 'a' }), 'cliente_id');
  erro(v.validarNegocio({ cliente_id: 0, titulo: 'a' }), 'cliente_id');
  erro(v.validarNegocio({ cliente_id: 1.5, titulo: 'a' }), 'cliente_id');
  erro(v.validarNegocio({ cliente_id: 1 }), 'titulo');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'x'.repeat(121) }), 'titulo');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', valor_centavos: -1 }), 'valor_centavos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', valor_centavos: 1.5 }), 'valor_centavos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', valor_centavos: 10_000_000_001 }), 'valor_centavos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', comodos: 'x'.repeat(501) }), 'comodos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', dispositivos: ['foo'] }), 'dispositivos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', dispositivos: 'som' }), 'dispositivos');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', etiquetas: Array(11).fill('a') }), 'etiquetas');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', etiquetas: ['a b'] }), 'etiquetas');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', etiquetas: ['x'.repeat(31)] }), 'etiquetas');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', prazo: '2026-02-30' }), 'prazo');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', data_instalacao: 'x' }), 'data_instalacao');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', horas_estimadas: 10001 }), 'horas_estimadas');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', horas_estimadas: -1 }), 'horas_estimadas');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', responsavel_id: 'a' }), 'responsavel_id');
  erro(v.validarNegocio({ cliente_id: 1, titulo: 'a', participante_id: 0 }), 'participante_id');
  assert.deepStrictEqual(v.validarNegocio({ prazo: null }, { parcial: true }), { ok: true, valor: { prazo: null } });
});

test('atividade', () => {
  ok(v.validarAtividade({ tipo: 'nota', texto: 'oi' }));
  ok(v.validarAtividade({ tipo: 'followup', texto: 'ligar', vencimento: '2026-12-20' }));
  erro(v.validarAtividade({ tipo: 'followup', texto: 'ligar' }), 'vencimento');
  erro(v.validarAtividade({ tipo: 'manutencao', texto: 'x', vencimento: '2026-02-30' }), 'vencimento');
  erro(v.validarAtividade({ tipo: 'foo', texto: 'x' }), 'tipo');
  erro(v.validarAtividade({ tipo: 'nota', texto: '' }), 'texto');
  erro(v.validarAtividade({ tipo: 'nota', texto: 'x'.repeat(2001) }), 'texto');
});

test('apontamento', () => {
  const hoje = '2026-12-17';
  const r = v.validarApontamento({ data: hoje, horas: 1.5, observacao: 'ok', y: 1 }, { hoje });
  ok(r);
  assert.deepStrictEqual(r.valor, { data: hoje, horas: 1.5, observacao: 'ok' });
  erro(v.validarApontamento({ data: '2026-12-18', horas: 1 }, { hoje }), 'data');
  erro(v.validarApontamento({ data: '2026-02-30', horas: 1 }, { hoje }), 'data');
  erro(v.validarApontamento({ data: hoje, horas: 0 }, { hoje }), 'horas');
  erro(v.validarApontamento({ data: hoje, horas: 24.1 }, { hoje }), 'horas');
  erro(v.validarApontamento({ data: hoje, horas: 1, observacao: 'x'.repeat(501) }, { hoje }), 'observacao');
  ok(v.validarApontamento({ data: hoje, horas: 24 }));
  erro(v.validarApontamento({ data: '2999-01-01', horas: 1 }), 'data');
});

test('usuario', () => {
  const r = v.validarUsuario({ nome: ' Bia ', email: 'b@c.com', senha: '1234567890', perfil: 'admin', ativo: 1 });
  ok(r);
  assert.deepStrictEqual(r.valor, { nome: 'Bia', email: 'b@c.com', senha: '1234567890', perfil: 'admin' });
  erro(v.validarUsuario({ nome: 'a', email: 'b@c.com', perfil: 'admin' }), 'senha');
  erro(v.validarUsuario({ nome: 'a', email: 'b@c.com', senha: '123', perfil: 'admin' }), 'senha');
  erro(v.validarUsuario({ nome: 'a', email: 'b@c.com', senha: '1234567890', perfil: 'root' }), 'perfil');
  erro(v.validarUsuario({ nome: 'a', email: 'bc', senha: '1234567890', perfil: 'admin' }), 'email');
  erro(v.validarUsuario({ nome: '', email: 'b@c.com', senha: '1234567890', perfil: 'admin' }), 'nome');
  ok(v.validarUsuario({ nome: 'a' }, { parcial: true }));
  erro(v.validarUsuario({ senha: 'curta' }, { parcial: true }), 'senha');
});

test('senha: máximo 1024 caracteres', () => {
  const base = { nome: 'A', email: 'a@b.co', perfil: 'admin' };
  assert.strictEqual(v.validarUsuario({ ...base, senha: 'x'.repeat(1024) }).ok, true);
  assert.ok(v.validarUsuario({ ...base, senha: 'x'.repeat(1025) }).erros.senha);
});

test('opcionais só com espaços contam como vazios (null)', () => {
  const r = v.validarCliente({ nome: 'A', email: '   ', endereco: '   ', telefone: '  ', observacoes: ' \t ' });
  assert.deepStrictEqual(r, { ok: true, valor: { nome: 'A', email: null, endereco: null, telefone: null, observacoes: null } });
});
