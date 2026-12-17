const path = require('node:path');
const { abrirBanco } = require('./banco');
const { criarApp } = require('./app');

const origem = process.env.CRM_ORIGEM;
if (!origem) {
  console.error('CRM_ORIGEM é obrigatória (ex.: https://servidor.tailnet.ts.net).');
  process.exit(1);
}
const porta = Number(process.env.CRM_PORTA) || 3000;
const caminhoBanco = process.env.CRM_BANCO || path.join(__dirname, '..', 'dados', 'crm.db');

criarApp({ db: abrirBanco(caminhoBanco), origem }).listen(porta, '127.0.0.1', () => {
  console.log(`CRM em http://127.0.0.1:${porta} (origem pública ${origem})`);
});
