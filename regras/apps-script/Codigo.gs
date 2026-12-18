/**
 * Pelas Almas — editor das regras dentro da planilha do Google.
 * Cole este arquivo e o Editor.html em Extensões → Apps Script da planilha (Geral ou de uma missão).
 * Só quem é editor da planilha consegue abrir o editor e salvar.
 */

var COLUNAS = {
  Penitencias: ['titulo', 'tipo', 'dias', 'aviso_apps', 'hora', 'texto', 'dias_lembrete', 'texto_festa', 'hora_vespera', 'texto_vespera'],
  Festas: ['data', 'nome', 'acao'],
  Missoes: ['nome', 'link'],
};
var DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
var TIPOS = ['sempre', 'dias da semana', 'exceto festas'];

// ---------- Planilha (só roda no Google) ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Pelas Almas').addItem('Editar regras', 'abrirEditor').addToUi();
}

function abrirEditor() {
  var html = HtmlService.createHtmlOutputFromFile('Editor').setWidth(980).setHeight(700);
  SpreadsheetApp.getUi().showModalDialog(html, 'Pelas Almas — regras');
}

// tipo: 'geral' (tem aba Missoes), 'missao' ou null (planilha ainda não preparada).
function carregar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('Penitencias')) return { tipo: null };
  var geral = !!ss.getSheetByName('Missoes');
  return {
    tipo: geral ? 'geral' : 'missao',
    nome: ss.getName(),
    penitencias: lerAba(ss, 'Penitencias'),
    festas: lerAba(ss, 'Festas'),
    missoes: geral ? lerAba(ss, 'Missoes') : null,
  };
}

function preparar(tipo) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var abas = tipo === 'geral' ? ['Penitencias', 'Festas', 'Missoes'] : ['Penitencias', 'Festas'];
  abas.forEach(function (aba) {
    if (!ss.getSheetByName(aba)) escrever(ss.insertSheet(aba), paraLinhas(aba, []));
  });
  return carregar();
}

function salvar(dados) {
  var erros = validar(dados);
  if (erros.length) return { erros: erros };
  var lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    escrever(ss.getSheetByName('Penitencias'), paraLinhas('Penitencias', dados.penitencias));
    escrever(ss.getSheetByName('Festas'), paraLinhas('Festas', dados.festas));
    if (dados.missoes) escrever(ss.getSheetByName('Missoes'), paraLinhas('Missoes', dados.missoes));
  } finally {
    lock.releaseLock();
  }
  return { erros: [], salvoEm: new Date().toLocaleString('pt-BR') };
}

function lerAba(ss, aba) {
  var valores = ss.getSheetByName(aba).getDataRange().getDisplayValues();
  var cab = valores[0].map(function (c) { return normal(c); });
  return valores.slice(1)
    .filter(function (l) { return l.some(function (c) { return String(c).trim(); }); })
    .map(function (l) {
      var item = {};
      COLUNAS[aba].forEach(function (col) { item[col] = cab.indexOf(col) >= 0 ? String(l[cab.indexOf(col)]).trim() : ''; });
      return item;
    });
}

// Tudo como texto simples, para o Google não converter datas e horas.
function escrever(sheet, linhas) {
  sheet.clearContents();
  var range = sheet.getRange(1, 1, linhas.length, linhas[0].length);
  range.setNumberFormat('@');
  range.setValues(linhas);
  sheet.getRange(1, 1, 1, linhas[0].length).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

// ---------- Regras puras (testadas fora do Google, iguais às do app) ----------

function paraLinhas(aba, itens) {
  return [COLUNAS[aba]].concat(itens.map(function (item) {
    return COLUNAS[aba].map(function (col) { return String(item[col] || '').trim(); });
  }));
}

function normal(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function diasOk(texto) {
  var lista = String(texto || '').split(',').map(function (d) { return normal(d).replace(/-feira$/, ''); }).filter(Boolean);
  return lista.every(function (d) { return DIAS.indexOf(d) >= 0; }) ? lista : null;
}

function horaOk(texto) {
  var m = String(texto).match(/^(\d{1,2}):(\d{2})(:\d{2})?$/);
  return !!m && +m[1] < 24 && +m[2] < 60;
}

function dataOk(texto) {
  var m = String(texto).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return false;
  var d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1;
}

// dados.missoes === null quando a planilha é de uma missão (que pode não ter penitências próprias).
function validar(dados) {
  var erros = [];
  var geral = dados.missoes !== null && dados.missoes !== undefined;
  if (geral && !dados.penitencias.length) erros.push('Cadastre pelo menos uma penitência.');

  dados.penitencias.forEach(function (p, i) {
    var nome = p.titulo ? 'Penitência "' + p.titulo + '"' : 'Penitência ' + (i + 1);
    if (!p.titulo) erros.push(nome + ': escreva o título.');
    if (TIPOS.indexOf(normal(p.tipo)) < 0) erros.push(nome + ': escolha quando ela vale.');
    var dias = diasOk(p.dias);
    if (normal(p.tipo) === 'dias da semana' && (!dias || !dias.length)) erros.push(nome + ': escolha pelo menos um dia.');
    if (p.hora || p.texto) {
      if (!horaOk(p.hora)) erros.push(nome + ': hora do lembrete inválida (use 07:00).');
      if (!p.texto) erros.push(nome + ': escreva o texto do lembrete.');
    }
    if (!diasOk(p.dias_lembrete)) erros.push(nome + ': dias do lembrete inválidos.');
    if (p.hora_vespera || p.texto_vespera) {
      if (!horaOk(p.hora_vespera)) erros.push(nome + ': hora do lembrete da véspera inválida (use 20:00).');
      if (!p.texto_vespera) erros.push(nome + ': escreva o texto do lembrete da véspera.');
    }
  });

  dados.festas.forEach(function (f, i) {
    var nome = 'Festa ' + (i + 1);
    if (!dataOk(f.data)) erros.push(nome + ': data inválida (' + (f.data || 'vazia') + ').');
    if (['incluir', 'remover'].indexOf(normal(f.acao)) < 0) erros.push(nome + ': escolha incluir ou remover.');
    else if (normal(f.acao) === 'incluir' && !f.nome) erros.push(nome + ': escreva o nome da festa.');
  });

  (dados.missoes || []).forEach(function (m, i) {
    var nome = m.nome ? 'Missão "' + m.nome + '"' : 'Missão ' + (i + 1);
    if (!m.nome) erros.push(nome + ': escreva o nome.');
    if (!/\/spreadsheets\/d\/[\w-]+/.test(m.link || '')) erros.push(nome + ': o link precisa ser de uma planilha do Google.');
  });
  return erros;
}
