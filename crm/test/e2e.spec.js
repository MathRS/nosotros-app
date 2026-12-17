// Teste de ponta a ponta com navegador real. Só para desenvolvimento: Playwright não é dependência do app.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { chromium } = require('playwright');
const { abrirBanco } = require('../src/banco');
const { criarApp } = require('../src/app');
const { criarUsuario } = require('../src/auth');

test('fluxo completo: login, cliente, negócio, fechar, horas', { timeout: 90000 }, async () => {
  const db = abrirBanco(':memory:');
  await criarUsuario(db, { nome: 'Admin', email: 'admin@x.com', senha: 'senha-bem-longa', perfil: 'admin' });
  const servidor = http.createServer();
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${servidor.address().port}`;
  servidor.on('request', criarApp({ db, origem: url }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);

    await page.goto(`${url}/login.html`);
    await page.fill('input[name=email]', 'admin@x.com');
    await page.fill('input[name=senha]', 'senha-bem-longa');
    await page.click('button[type=submit]');
    await page.waitForURL(/#\/|\/$|index\.html/);
    await page.waitForSelector('#usuario-nome:not(:empty)');

    await page.goto(`${url}/#/clientes`);
    await page.getByRole('button', { name: /novo cliente/i }).click();
    await page.locator('dialog input[name=nome]').fill('Casa Silva');
    await page.locator('dialog button[type=submit]').click();
    await page.waitForSelector('dialog', { state: 'detached' });

    await page.goto(`${url}/#/vendas`);
    await page.getByRole('button', { name: 'Novo negócio', exact: true }).click();
    await page.locator('dialog input[name=titulo]').fill('Automação sala');
    await page.locator('dialog select[name=cliente_id]').selectOption({ label: 'Casa Silva' });
    await page.locator('dialog button[type=submit]').click();
    await page.waitForSelector('dialog', { state: 'detached' });

    await page.getByRole('button', { name: 'Mover “Automação sala” para…' }).click();
    await page.locator('dialog').getByRole('button', { name: 'Fechado' }).click();
    await page.waitForSelector('dialog', { state: 'detached' });

    await page.goto(`${url}/#/obra`);
    await page.locator('.coluna', { hasText: 'Preparação' }).getByText('Automação sala').waitFor();

    await page.getByRole('button', { name: 'Automação sala', exact: true }).click();
    await page.getByRole('button', { name: 'Iniciar', exact: true }).click();
    await page.waitForSelector('.cronometro--ativo');
    await page.getByRole('button', { name: 'Parar', exact: true }).click();
    await page.waitForSelector('.cronometro:not(.cronometro--ativo)');

    await page.goto(`${url}/#/horas`);
    await page.getByRole('button', { name: 'Automação sala', exact: true }).waitFor();
    await page.locator('section[aria-label=Lançamentos] table').waitFor();
  } finally {
    await browser.close();
    servidor.closeAllConnections();
    servidor.close();
    db.close();
  }
});
