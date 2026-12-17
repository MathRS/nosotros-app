const path = require('node:path');
const { abrirBanco } = require('./banco');
const { criarApp } = require('./app');

// Barra final ("https://x.ts.net/") faria todo POST falhar na checagem de Origin.
function normalizarOrigem(origem) {
  try { return new URL(origem).origin; } catch { return null; }
}

if (require.main === module) {
  const origem = normalizarOrigem(process.env.CRM_ORIGEM || '');
  if (!origem || origem === 'null') {
    console.error('CRM_ORIGEM é obrigatória e deve ser uma URL válida (ex.: https://servidor.tailnet.ts.net).');
    process.exit(1);
  }
  const porta = Number(process.env.CRM_PORTA) || 3000;
  const caminhoBanco = process.env.CRM_BANCO || path.join(__dirname, '..', 'dados', 'crm.db');

  criarApp({ db: abrirBanco(caminhoBanco), origem }).listen(porta, '127.0.0.1', () => {
    console.log(`CRM em http://127.0.0.1:${porta} (origem pública ${origem})`);
  });
}

module.exports = { normalizarOrigem };
