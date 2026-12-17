import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from './app.mjs';
import { renderTrackingPage } from './tracking-page.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
import { PluggouGateway } from './pluggou-gateway.mjs';
import { createStore } from './store.mjs';
import { buildStatusJobs, processStatusJobs } from './status-worker.mjs';

let server;
let baseUrl;
let token;
let store;
const sentEmails = [];

const request = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body };
};

async function registerApproved(name, email, extra = {}) {
  const created = await request('/api/auth/register', {
    method: 'POST',
    headers: { Authorization: '' },
    body: JSON.stringify({ name, email, password: '12345678', ...extra }),
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.pending, true);
  assert.equal(store.setUserStatus(created.body.user.id, 'active'), true);
  const logged = await request('/api/auth/login', {
    method: 'POST',
    headers: { Authorization: '' },
    body: JSON.stringify({ email, password: '12345678' }),
  });
  assert.equal(logged.response.status, 200);
  return { response: created.response, body: logged.body };
}

before(async () => {
  store = createStore(mkdtempSync(join(tmpdir(), 'rastreio-test-')));
  server = await createApp({
    store,
    mailer: { sendTrackingEmail: async (order, invoicePath) => sentEmails.push({ order, invoicePath }) },
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

it('não acrescenta pendências padrão após a entrega do envio prolongado', () => {
  const order = { carrier: 'RodoIpa Transportes', statusTemplate: 'prolonged',
    finalResult: 'vizinho', currentStatus: 'delivered' };
  const jobs = buildStatusJobs(order).map(job => ({ ...job, sentAt: job.dueAt }));
  const html = renderTrackingPage('/rodoipa', 'TESTE', order, jobs);
  assert.match(html, /Recebido por Vizinho/);
  assert.doesNotMatch(html, /Pendente/);
  assert.equal(html.match(/class="history-row"/g).length, jobs.length);
});

describe('auth', () => {
  it('loga com usuario seedado', async () => {
    const { response, body } = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'contatoexpressobrasil@gmail.com',
        password: 'mjmXb5@EZgMyS5Q',
      }),
    });

    assert.equal(response.status, 200);
    assert.equal(body.user.email, 'contatoexpressobrasil@gmail.com');
    assert.ok(body.token);
    token = body.token;
  });

  it('cadastra nova conta', async () => {
    const { response, body } = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Nova Loja',
        email: `nova-${Date.now()}@teste.com`,
        password: '12345678',
      }),
    });

    assert.equal(response.status, 201);
    assert.equal(body.user.name, 'Nova Loja');
    assert.equal(body.pending, true);
    assert.equal(body.token, undefined);
  });

  it('bloqueia login de conta pendente e de conta bloqueada', async () => {
    const email = `pendente-${Date.now()}@teste.com`;
    const created = await request('/api/auth/register', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ name: 'Loja Pendente', email, password: '12345678' }),
    });
    const login = () => request('/api/auth/login', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ email, password: '12345678' }),
    });

    const pending = await login();
    assert.equal(pending.response.status, 403);
    assert.equal(pending.body.error, 'account_pending');

    const wrongPassword = await request('/api/auth/login', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ email, password: 'senha-errada' }),
    });
    assert.equal(wrongPassword.response.status, 401);

    store.setUserStatus(created.body.user.id, 'active');
    const approved = await login();
    assert.equal(approved.response.status, 200);
    const sessionToken = approved.body.token;

    store.setUserStatus(created.body.user.id, 'blocked');
    const session = await request('/api/dashboard', { headers: { Authorization: `Bearer ${sessionToken}` } });
    assert.equal(session.response.status, 401);
    const blocked = await login();
    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.body.error, 'account_blocked');
  });

  it('recusa sessao sem senha', async () => {
    const { response, body } = await request('/api/auth/demo', { method: 'POST' });
    assert.equal(response.status, 401);
    assert.equal(body.error, 'unauthorized');
    assert.match(body.message, /login/i);
  });

  it('isola extrato, empresa e indicacao da conta nova', async () => {
    const email = `isolada-${Date.now()}@teste.com`;
    const created = await registerApproved('Loja Isolada', email, { referral: 'digitalbusiness777' });
    assert.equal(created.response.status, 201);

    const mine = await authed(created.body.token, '/api/extract');
    assert.deepEqual(mine.body.rows, []);
    const company = await authed(created.body.token, '/api/company');
    assert.equal(company.body.company, null);
    const affiliate = await authed(created.body.token, '/api/affiliate');
    assert.equal(affiliate.body.referralLink, 'https://app.rastrocode.site/cadastrar/Loja%20Isolada');

    const seedAffiliate = await authed(token, '/api/affiliate');
    assert.equal(seedAffiliate.body.referrals.some((item) => item.email === email), true);

    const forgot = await request('/api/auth/forgot-password', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ email }),
    });
    assert.equal(forgot.response.status, 200);
    assert.match(forgot.body.devResetUrl, /token=/);
    const resetToken = new URL(forgot.body.devResetUrl).searchParams.get('token');
    const reset = await request('/api/auth/reset-password', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ token: resetToken, password: 'novasenha9' }),
    });
    assert.equal(reset.response.status, 200);
    assert.equal(reset.body.user.email, email);
    const oldPassword = await request('/api/auth/login', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ email, password: '12345678' }),
    });
    assert.equal(oldPassword.response.status, 401);
    const me = await authed(reset.body.token, '/api/me');
    assert.equal(me.body.user.name, 'Loja Isolada');
  });
});

describe('screen endpoints', () => {
  it('salva e incorpora um widget com o formulário de rastreio público', async () => {
    const current = await request('/api/widget');
    assert.equal(current.response.status, 200);
    const settings = { ...current.body.widget.settings, title: 'Localize sua encomenda' };
    const save = (value) => request('/api/widget', { method: 'PUT', body: JSON.stringify(value) });
    const { body } = await save(settings);
    const id = body.widget.id;
    assert.ok(id);
    assert.equal((await save({ ...settings, color: 'red' })).response.status, 400);
    assert.equal((await save({ ...settings, buttonText: 'Consultar' })).body.widget.id, id);

    const script = await fetch(`${baseUrl}/api/widget/${id}/script.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /^application\/javascript/);
    assert.equal((await fetch(`${baseUrl}/api/widget/desconhecido/script.js`)).status, 404);

    const elements = {};
    const document = {
      currentScript: { before() {} },
      createElement(tag) {
        const element = { style: { setProperty() {} }, append() {}, attachShadow() { return { append() {} }; }, addEventListener() {} };
        elements[tag] = element;
        return element;
      },
    };
    runInNewContext(await script.text(), { document, URL });
    assert.equal(elements.form.action, body.trackingUrl);
    assert.equal(elements.input.name, 'codigo');
    assert.equal(elements.h2.textContent, settings.title);
    assert.equal(elements.button.textContent, 'Consultar');
  });

  it('entrega dashboard', async () => {
    const { response, body } = await request('/api/dashboard');
    assert.equal(response.status, 200);
    assert.equal(body.stats.creditsAvailable, 0);
    assert.equal(body.stats.processedOrders, 0);
    assert.equal(body.stats.totalRevenue, 'R$ 0,00');
    assert.equal(body.recentOrders.length, 0);
    assert.equal(body.chart.length, 7);
  });

  it('entrega afiliados', async () => {
    const { response, body } = await request('/api/affiliate');
    assert.equal(response.status, 200);
    assert.equal(body.commissionRate, 20);
    assert.match(body.referralLink, /digitalbusiness777/);
  });

  it('entrega pacotes de recarga', async () => {
    const { response, body } = await request('/api/recharge/packages');
    assert.equal(response.status, 200);
    assert.equal(body.gateway.provider, 'pluggou');
    assert.equal(body.packages.length, 5);
  });

  it('entrega extrato', async () => {
    const { response, body } = await request('/api/extract');
    assert.equal(response.status, 200);
    assert.ok(body.rows.length >= 7);
  });

  it('simula as três páginas de cada transportadora sem alterar a postagem', async () => {
    const current = (await request('/api/postage')).body.postage;
    const count = sentEmails.length;
    for (const [carrier, theme] of [['Venice Logística', 'venice'], ['RodoIpa Transportes', 'rodoipa'], ['Javlog', 'javlog']]) {
      const postage = { ...current, carrier, city: 'Cidade & Teste', state: 'MG', postingDelayHours: 3,
        statusEvents: ['Origem', 'Etapa especial', 'Fim'], intervalMinutes: [10, 25], finalResult: 'erro_operacional' };
      for (const view of ['home', 'tracking', 'taxed']) {
        const { response, body } = await request('/api/postage/preview', {
          method: 'POST', body: JSON.stringify({ postage, view, index: 2 }),
        });
        assert.equal(response.status, 200);
        assert.ok(body.html.includes(theme + '-marca.webp'));
        assert.equal(body.html.includes('PREVIEW0001BR'), view !== 'home');
        assert.equal(body.html.includes('Pedido taxado'), view === 'taxed');
        if (view !== 'home') {
          assert.match(body.html, /Cidade &amp; Teste - MG/);
          assert.match(body.html, /Etapa especial/);
          assert.match(body.html, /Erro Operacional/);
        }
      }
    }
    assert.deepEqual((await request('/api/postage')).body.postage, current);
    assert.equal(sentEmails.length, count);
  });

  it('protege, valida e remove a URL de simulação', async () => {
    const path = '/api/taxacao';
    const put = url => request(path, { method: 'PUT', body: JSON.stringify({ url }) });
    assert.equal((await request(path, { headers: { Authorization: '' } })).response.status, 401);
    const url = 'https://example.org/teste?a=1&b=2';
    assert.equal((await put(url)).body.url, url);
    for (const invalid of ['http://example.org', 'https://user@example.org', 'pix', '']) {
      assert.equal((await put(invalid)).response.status, 400);
    }
    assert.equal((await request(path)).body.url, url);
    assert.equal((await put(null)).response.status, 200);
    assert.equal((await request(path)).body.url, null);
  });

  it('salva configuracao de postagem', async () => {
    const current = await request('/api/postage');
    assert.equal(current.response.status, 200);
    assert.equal(current.body.postage.city, 'Ribeirão Preto');
    assert.equal(current.body.postage.state, 'SP');
    assert.equal(current.body.postage.processingHours, 8);
    assert.equal(current.body.postage.postingDelayHours, 24);
    const invalid = await request('/api/postage', {
      method: 'PUT', body: JSON.stringify({ ...current.body.postage, postingDelayHours: -1 }),
    });
    assert.equal(invalid.response.status, 400);
    assert.deepEqual(current.body.postage.deliveryAttemptDays, [1]);
    assert.equal(current.body.postage.finalResult, 'entregue');

    const saved = await request('/api/postage', {
      method: 'PUT',
      body: JSON.stringify({
        carrier: 'RodoIpa Transportes', shippingType: 'nacional', city: 'Franca', state: 'SP', deliveryDays: 12,
        processingHours: 8, deliveryAttemptDays: [2, 3], finalResult: 'devolvido',
      }),
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.body.postage.carrier, 'RodoIpa Transportes');
    assert.equal(saved.body.postage.city, 'Franca');
    assert.equal(saved.body.postage.deliveryDays, 12);
    const reloaded = await request('/api/postage');
    assert.equal(reloaded.body.postage.processingHours, 8);
    assert.deepEqual(reloaded.body.postage.deliveryAttemptDays, [2, 3]);
    assert.equal(reloaded.body.postage.finalResult, 'devolvido');
  });

  it('salva os intervalos e agenda cada etapa a partir da postagem', async () => {
    const { postage } = (await request('/api/postage')).body;
    const save = intervalMinutes => request('/api/postage', {
      method: 'PUT', body: JSON.stringify({ ...postage, statusTemplate: 'fast', intervalMinutes }),
    });
    assert.ok((await save([5])).response.status >= 400);
    assert.ok((await save([5, 0, 10, 20, 30])).response.status >= 400);
    assert.equal((await save([5, 15, 10, 20, 30])).response.status, 200);
    const settings = (await request('/api/postage')).body.postage;
    const minutes = order => buildStatusJobs(order, 0).map(job => Date.parse(job.dueAt) / 60000);
    assert.deepEqual(minutes(settings), [0, 5, 20, 30, 50, 80]);
    await save(undefined);
    assert.deepEqual(minutes({ statusTemplate: 'fast', processingHours: 4 }), [0, 48, 96, 144, 192, 240]);
  });
});

describe('pluggou gateway', () => {
  it('manda centavos e documento só com dígitos quando nao esta mockado', async () => {
    const calls = [];
    const gateway = new PluggouGateway({
      mock: false,
      fetchImpl: async (url, init) => {
        calls.push([url, init]);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 'tx-1', status: 'pending', pix: { emv: '000201...' } },
          }),
        };
      },
    });

    const result = await gateway.createPix(
      { publicKey: 'PAINEL_Public_x', secretKey: 'PAINEL_Private_y' },
      {
        amount: 1990,
        reference: 'sale-1',
        customer: {
          name: 'Fulano',
          email: 'fulano@teste.com',
          document: '480.015.828-17',
          phone: '(18) 99999-9999',
        },
      },
    );

    assert.equal(calls[0][0], 'https://api.pluggoutech.com/api/transactions');
    assert.equal(calls[0][1].headers['X-Secret-Key'], 'PAINEL_Private_y');
    assert.deepEqual(JSON.parse(calls[0][1].body), {
      payment_method: 'pix',
      amount: 1990,
      buyer: {
        buyer_name: 'Fulano',
        buyer_document: '48001582817',
        buyer_phone: '18999999999',
      },
    });
    assert.equal(result.pixCopyPaste, '000201...');
    assert.match(result.pixQrCode, /^data:image\/png;base64,/);
  });

  it('cria pix mockado pelo endpoint', async () => {
    const { response, body } = await request('/api/payments/pluggou/pix', {
      method: 'POST',
      body: JSON.stringify({ packageId: 'pkg-50' }),
    });

    assert.equal(response.status, 201);
    assert.equal(body.package.id, 'pkg-50');
    assert.equal(body.payment.status, 'pending');
    assert.ok(body.payment.pixCopyPaste);
    assert.match(body.payment.pixQrCode, /^data:image\/png;base64,/);
  });
});

describe('empresa e pedidos manuais', () => {
  before(async () => {
    const { body } = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'contatoexpressobrasil@gmail.com',
        password: 'mjmXb5@EZgMyS5Q',
      }),
    });
    token = body.token;
  });

  it('salva empresa do usuario', async () => {
    const current = (await request('/api/company')).body.company;
    assert.equal(current.legalName, 'Queijos do Mineiro LTDA');
    assert.equal(current.cnpj, '49.563.479/0001-63');

    const { response } = await request('/api/company', {
      method: 'PUT',
      body: JSON.stringify({ cnpj: '49.563.479/0001-63', legalName: 'Queijos do Mineiro LTDA', city: 'Passos' }),
    });
    assert.equal(response.status, 200);
    const { body } = await request('/api/company');
    assert.equal(body.company.legalName, 'Queijos do Mineiro LTDA');
    assert.equal(body.company.city, 'Passos');
  });

  it('exige empresa cadastrada para gerar nota fiscal', async () => {
    const currentToken = token;
    const { body } = await registerApproved('Loja sem dados fiscais', `sem-nf-${Date.now()}@teste.com`);
    token = body.token;
    setSessionCredits(token, 1);

    const rejected = await request('/api/manual-orders', {
      method: 'POST',
      body: JSON.stringify({ customer: 'Gabriel', email: 'g@teste.com', product: 'Queijo', value: '32,23', city: 'Passos', state: 'MG' }),
    });

    assert.equal(rejected.response.status, 400);
    assert.match(rejected.body.message, /Cadastre os dados da empresa/);
    token = currentToken;
  });

  it('recusa pedido manual sem creditos', async () => {
    const currentToken = token;
    const sessionToken = await registerUser('Loja sem creditos manual');
    await saveCompany(sessionToken);
    token = sessionToken;

    const rejected = await request('/api/manual-orders', {
      method: 'POST',
      body: JSON.stringify({ customer: 'Gabriel', email: 'g@teste.com', product: 'Queijo', value: '32,23', city: 'Passos', state: 'MG' }),
    });

    assert.equal(rejected.response.status, 402);
    assert.equal(rejected.body.error, 'insufficient_credits');
    assert.match(rejected.body.message, /créditos suficientes/);
    assert.equal((await request('/api/manual-orders')).body.orders.length, 0);
    token = currentToken;
  });

  it('cria pedido manual gerando nota fiscal PDF no backend', async () => {
    sentEmails.length = 0;
    setSessionCredits(token, 2);
    await request('/api/postage', {
      method: 'PUT',
      body: JSON.stringify({
        carrier: 'Corvia Logística', shippingType: 'nacional', city: 'Passos', state: 'MG', deliveryDays: 15,
        postingDelayHours: 3, statusTemplate: 'prolonged',
        statusEvents: ['NF-e', 'Postado', 'Coletado', 'Passando por triagem', 'Em redistribuição', 'Entregue'],
        finalResult: 'erro_operacional',
      }),
    });
    const order = { customer: 'Gabriel', email: 'g@teste.com', product: 'Queijo', value: '32,23', city: 'Ignorada', state: 'RJ' };
    const rejected = await request('/api/manual-orders', {
      method: 'POST',
      body: JSON.stringify({ ...order, invoice: { name: 'x.pdf', base64: Buffer.from('nao e pdf').toString('base64') } }),
    });
    assert.equal(rejected.response.status, 400);
    assert.equal(store.getCreditBalance('user-1'), 2);

    const { response, body } = await request('/api/manual-orders', {
      method: 'POST',
      body: JSON.stringify(order),
    });
    assert.equal(response.status, 201);
    assert.equal(body.order.source, 'tela');
    assert.equal(body.order.city, 'Passos');
    assert.equal(body.order.state, 'MG');
    assert.equal(body.order.carrier, 'Venice Logística');
    assert.equal(body.order.deliveryDays, 15);
    assert.equal(body.order.nfeStatus, 'Gerada');
    assert.equal(body.order.emailStatus, 'Agendado');
    assert.equal(sentEmails.length, 0);
    const [first] = store.listOrderStatusJobs(body.order.id);
    const due = Date.parse(first.dueAt);
    assert.ok(Math.abs(due - Date.parse(first.createdAt) - 3 * 3600000) < 2000);
    assert.equal(store.claimDueOrderStatusJobs(25, new Date(due - 1)).length, 0);
    const runAt = time => processStatusJobs({
      store: { ...store, claimDueOrderStatusJobs: limit => store.claimDueOrderStatusJobs(limit, new Date(time)) },
      mailer: server.mailer,
    });
    assert.equal((await runAt(due)).processed, 1);
    assert.equal((await runAt(due)).processed, 0);
    assert.equal(store.findManualOrderById(body.order.id).emailStatus, 'Enviado');
    assert.equal(sentEmails[0].invoicePath, store.invoicePath(body.order.id));
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].order.email, 'g@teste.com');
    assert.equal((await request('/api/manual-orders')).body.orders.length, 1);
    assert.equal(store.getCreditBalance('user-1'), 1);

    const file = await fetch(`${baseUrl}/api/manual-orders/${body.order.id}/invoice`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    const generatedPdf = Buffer.from(await file.arrayBuffer());
    assert.equal(generatedPdf.subarray(0, 5).toString(), '%PDF-');
    assert.match(generatedPdf.toString('latin1'), /Queijos do Mineiro LTDA/);
    assert.match(generatedPdf.toString('latin1'), /Gabriel/);
    assert.match(generatedPdf.toString('latin1'), /\(32,23\)/);

    const trackingPage = await fetch(`${baseUrl}/rastreamento/?codigo=${body.order.tracking}`);
    const trackingHtml = await trackingPage.text();
    assert.equal(trackingPage.status, 200);
    assert.match(trackingHtml, /class="history-row is-complete">[\s\S]*?Pedido postado<\/strong>\s*<p>Concluído/);
    assert.match(trackingHtml, /Saiu para entrega/);
    assert.equal((trackingHtml.match(/class="history-row is-complete"/g) ?? []).length, 1);
    assert.match(trackingHtml, /Em trânsito<\/strong>\s*<p>Pendente/);
    for (const title of ['Coletado', 'Centro de distribuição', 'Saiu para entrega', 'Entregue']) {
      assert.ok(trackingHtml.includes(`<strong>${title}</strong>\n        <p>Pendente</p>`));
    }
    assert.doesNotMatch(trackingHtml, /NF-e|Passando por triagem|Em redistribuição/);
    assert.match(trackingHtml, /Passos - MG/);

    for (const status of ['template_2', 'template_3']) store.markOrderStatusJobSent(body.order.id, status);
    const savedOrder = store.findManualOrderById(body.order.id);
    store.updateManualOrder({ ...savedOrder, currentStatus: 'template_3', currentStatusLabel: 'Passando por triagem' });
    const updatedHtml = await (await fetch(`${baseUrl}/rastreamento/?codigo=${body.order.tracking}`)).text();
    assert.match(updatedHtml, /Coletado<\/strong>\s*<p>Concluído/);
    assert.match(updatedHtml, /Passando por triagem<\/strong>\s*<p>Concluído/);
    assert.doesNotMatch(updatedHtml, /Em redistribuição/);
    assert.match(updatedHtml, /Em trânsito<\/strong>\s*<p>Pendente/);

    const finalJob = store.listOrderStatusJobs(body.order.id).at(-1);
    const finalLabel = 'Pedido Não Entregue — Erro Operacional';
    assert.equal(finalJob.label, finalLabel);
    await processStatusJobs({
      store: { ...store, claimDueOrderStatusJobs: () => [{ ...finalJob, label: 'Entregue' }] },
      mailer: {
        async sendStatusEmail(_order, job, message) {
          assert.equal(job.label, finalLabel);
          assert.match(message, /não foi entregue devido a um erro operacional/);
        },
      },
    });
    assert.equal(store.findManualOrderById(body.order.id).currentStatusLabel, finalLabel);
    const finalHtml = await (await fetch(`${baseUrl}/rastreamento/?codigo=${body.order.tracking}`)).text();
    assert.doesNotMatch(finalHtml, /Pendente/);
    assert.equal(finalHtml.split(finalLabel).length - 1, 2);
  });
});

function authed(sessionToken, path, options = {}) {
  return request(path, {
    ...options,
    headers: { ...options.headers, Authorization: sessionToken ? `Bearer ${sessionToken}` : '' },
  });
}

async function registerUser(name) {
  const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}${Date.now()}${Math.random().toString(16).slice(2)}@teste.com`;
  const { body } = await registerApproved(name, email);
  return body.token;
}

function setSessionCredits(sessionToken, credits) {
  const user = store.getSessionUser(sessionToken);
  assert.ok(user);
  store.setCreditBalance(user.id, credits);
}

async function saveCompany(sessionToken) {
  const { response } = await authed(sessionToken, '/api/company', {
    method: 'PUT',
    body: JSON.stringify({ cnpj: '49.563.479/0001-63', legalName: 'Loja API LTDA' }),
  });
  assert.equal(response.status, 200);
}

const orderBody = { customer: 'Maria', email: 'maria@email.com', product: 'Queijo', value: '32,23', city: 'Ignorada', state: 'RJ' };

describe('api de pedidos', () => {
  it('recusa emitir token sem sessão', async () => {
    const { response, body } = await request('/api/api-tokens', {
      method: 'POST',
      headers: { Authorization: '' },
    });
    assert.equal(response.status, 401);
    assert.equal(body.error, 'unauthorized');
    assert.match(body.message, /login/i);
  });

  it('emite o segredo uma vez e a consulta devolve só o prefixo', async () => {
    const sessionToken = await registerUser('Loja token');
    const before = await authed(sessionToken, '/api/api-tokens');
    assert.deepEqual(before.body, { apiToken: null });

    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    assert.equal(issued.response.status, 201);
    assert.match(issued.body.token, /^rk_/);
    assert.equal(issued.body.apiToken.prefix, issued.body.token.slice(0, 11));
    assert.equal(issued.body.apiToken.lastUsedAt, null);

    const listed = await authed(sessionToken, '/api/api-tokens');
    assert.equal(listed.response.status, 200);
    assert.equal(listed.body.apiToken.prefix, issued.body.apiToken.prefix);
    assert.equal(JSON.stringify(listed.body).includes(issued.body.token), false);
  });

  it('gerar outro token invalida o anterior', async () => {
    const sessionToken = await registerUser('Loja troca');
    await saveCompany(sessionToken);
    const first = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const second = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const rejected = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${first.body.token}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(rejected.response.status, 401);
    assert.equal(rejected.body.error, 'invalid_api_token');
    assert.ok(rejected.body.message);

    setSessionCredits(sessionToken, 1);
    const created = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${second.body.token}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.body.order.source, 'api');
  });

  it('cria pedido pela API e devolve a nota em PDF', async () => {
    const sessionToken = await registerUser('Loja pedidos');
    await saveCompany(sessionToken);
    await authed(sessionToken, '/api/postage', {
      method: 'PUT',
      body: JSON.stringify({
        carrier: 'RodoIpa Transportes',
        shippingType: 'internacional',
        city: 'Belo Horizonte',
        state: 'MG',
        deliveryDays: 30,
        processingHours: 8,
        deliveryAttemptDays: [2, 3],
        finalResult: 'devolvido',
      }),
    });
    setSessionCredits(sessionToken, 2);
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const created = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.body.order.source, 'api');
    assert.equal(created.body.order.nfeStatus, 'Gerada');
    assert.equal(created.body.order.emailStatus, 'Agendado');
    const [scheduled] = store.listOrderStatusJobs(created.body.order.id);
    assert.ok(Math.abs(Date.parse(scheduled.dueAt) - Date.parse(scheduled.createdAt) - 86400000) < 2000);
    assert.equal(created.body.order.customer, 'Maria');
    assert.equal(created.body.order.city, 'Belo Horizonte');
    assert.equal(created.body.order.state, 'MG');
    assert.equal(created.body.order.carrier, 'RodoIpa Transportes');
    assert.equal(created.body.order.shippingType, 'internacional');
    assert.equal(created.body.order.deliveryDays, 30);
    assert.equal(created.body.order.processingHours, 8);
    assert.deepEqual(created.body.order.deliveryAttemptDays, [2, 3]);
    assert.equal(created.body.order.finalResult, 'devolvido');
    assert.equal(created.body.order.userId, undefined);
    assert.ok(created.body.order.tracking);

    const list = await authed(sessionToken, '/api/manual-orders');
    assert.equal(list.body.orders.length, 1);
    assert.equal(list.body.orders[0].id, created.body.order.id);
    assert.equal(list.body.orders[0].source, 'api');

    const file = await fetch(`${baseUrl}/api/v1/orders/${created.body.order.id}/invoice`, {
      headers: { Authorization: `Bearer ${issued.body.token}` },
    });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    const pdf = Buffer.from(await file.arrayBuffer());
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.match(pdf.toString('latin1'), /Loja API LTDA/);
    assert.match(pdf.toString('latin1'), /Maria/);

    const fetched = await request(`/api/v1/orders/${created.body.order.id}`, {
      headers: { Authorization: `Bearer ${issued.body.token}` },
    });
    assert.equal(fetched.response.status, 200);
    assert.equal(fetched.body.order.tracking, created.body.order.tracking);
    assert.equal(fetched.body.order.processingHours, 8);
    assert.deepEqual(fetched.body.order.deliveryAttemptDays, [2, 3]);
    assert.equal(fetched.body.order.finalResult, 'devolvido');
    assert.equal(fetched.body.order.userId, undefined);

    const meta = await authed(sessionToken, '/api/api-tokens');
    assert.equal(typeof meta.body.apiToken.lastUsedAt, 'string');
    const dashboard = await authed(sessionToken, '/api/dashboard');
    assert.equal(dashboard.body.stats.creditsAvailable, 1);

    const trackingPage = await fetch(`${baseUrl}/rastreamento/?codigo=${created.body.order.tracking}`);
    const trackingHtml = await trackingPage.text();
    assert.equal(trackingPage.status, 200);
    assert.match(trackingHtml, /Belo Horizonte - MG/);
    assert.match(trackingHtml, /RodoIpa/);
    assert.match(trackingHtml, /Histórico de movimentações/);
    assert.match(trackingHtml, /Centro de distribuição<\/strong><p>Pendente/);

    const landingPage = await fetch(`${baseUrl}/rodoipa/`);
    assert.equal(landingPage.status, 200);
    assert.match(await landingPage.text(), /action="\/rodoipa\/#resultado"/);
    const missing = await fetch(`${baseUrl}/rodoipa/?codigo=desconhecido`);
    assert.match(await missing.text(), /Código não encontrado/);
    const truck = await fetch(`${baseUrl}/rastreamento/rodoipa-caminhao.webp`);
    assert.match(truck.headers.get('content-type'), /^image\/webp/);

    const saved = await authed(sessionToken, '/api/postage', {
      method: 'PUT',
      body: JSON.stringify({ ...created.body.order, carrier: 'Javlog' }),
    });
    assert.equal(saved.body.postage.carrier, 'Javlog');
    const javlogOrder = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(javlogOrder.response.status, 201);
    assert.equal(javlogOrder.body.order.carrier, 'Javlog');
    for (const path of ['/javlog/', '/rastreamento/']) {
      const result = await fetch(`${baseUrl}${path}?codigo=${javlogOrder.body.order.tracking}`);
      assert.equal(result.status, 200);
      const html = await result.text();
      assert.match(html, /<body class="javlog">/);
      assert.match(html, /action="\/javlog\/#resultado"/);
      assert.match(html, /Belo Horizonte - MG/);
    }
  });

  it('recusa pedido pela API sem creditos', async () => {
    const sessionToken = await registerUser('Loja sem creditos api');
    await saveCompany(sessionToken);
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const { response, body } = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}` },
      body: JSON.stringify(orderBody),
    });

    assert.equal(response.status, 402);
    assert.equal(body.error, 'insufficient_credits');
    assert.match(body.message, /créditos suficientes/);
    const list = await authed(sessionToken, '/api/manual-orders');
    assert.equal(list.body.orders.length, 0);
  });

  it('recusa o token de login na API pública', async () => {
    const sessionToken = await registerUser('Loja sessao');
    const { response, body } = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(response.status, 401);
    assert.equal(body.error, 'invalid_api_token');
    assert.ok(body.message);
  });

  it('recusa o token de API nas rotas da tela', async () => {
    const sessionToken = await registerUser('Loja painel');
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    assert.equal(issued.response.status, 201);
    assert.match(issued.body.token, /^rk_/);
    const { response, body } = await request('/api/dashboard', {
      headers: { Authorization: `Bearer ${issued.body.token}` },
    });
    assert.equal(response.status, 401);
    assert.equal(body.error, 'unauthorized');
    assert.ok(body.message);
  });

  it('exige empresa cadastrada para criar pedido pela API', async () => {
    const sessionToken = await registerUser('Loja sem nf');
    setSessionCredits(sessionToken, 1);
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const { response, body } = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(response.status, 400);
    assert.equal(body.error, 'validation_error');
    assert.match(body.message, /Cadastre os dados da empresa/);
  });

  it('recusa pedido sem produto', async () => {
    const sessionToken = await registerUser('Loja validacao');
    await saveCompany(sessionToken);
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const { response, body } = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}` },
      body: JSON.stringify({ customer: 'Maria', email: 'maria@email.com', value: '32,23' }),
    });
    assert.equal(response.status, 400);
    assert.equal(body.error, 'validation_error');
    assert.match(body.message, /obrigatórios/);
  });

  it('trata reenvios via API como um único envio e rejeita conflitos', async () => {
    const sessionToken = await registerUser('Loja reenvio');
    await saveCompany(sessionToken);
    setSessionCredits(sessionToken, 1);
    const issued = await authed(sessionToken, '/api/api-tokens', { method: 'POST' });
    const send = (payload) => request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${issued.body.token}`, 'Idempotency-Key': 'pedido-123' },
      body: JSON.stringify(payload),
    });

    const invalid = await send({ ...orderBody, email: 'sem-arroba' });
    assert.equal(invalid.response.status, 400);
    const initialEmailCount = sentEmails.length;
    const [created, retry] = await Promise.all([send(orderBody), send(orderBody)]);
    assert.equal(created.response.status, 201);
    assert.equal(retry.response.status, 201);
    assert.equal(created.body.order.id, retry.body.order.id);
    assert.equal(created.body.order.tracking, retry.body.order.tracking);
    assert.equal(sentEmails.length, initialEmailCount);
    assert.equal(store.listOrderStatusJobs(created.body.order.id).length, 6);

    const conflict = await send({ ...orderBody, product: 'Outro produto' });
    assert.equal(conflict.response.status, 409);
    assert.equal(conflict.body.error, 'idempotency_conflict');
    const list = await authed(sessionToken, '/api/manual-orders');
    assert.equal(list.body.orders.length, 1);
    const dashboard = await authed(sessionToken, '/api/dashboard');
    assert.equal(dashboard.body.stats.creditsAvailable, 0);
  });

  it('não entrega pedido de outra conta', async () => {
    const owner = await registerUser('Loja dona');
    await saveCompany(owner);
    setSessionCredits(owner, 1);
    const ownerKey = (await authed(owner, '/api/api-tokens', { method: 'POST' })).body.token;
    const created = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerKey}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(created.response.status, 201);
    const other = await registerUser('Loja outra');
    const otherKey = (await authed(other, '/api/api-tokens', { method: 'POST' })).body.token;
    const { response, body } = await request(`/api/v1/orders/${created.body.order.id}`, {
      headers: { Authorization: `Bearer ${otherKey}` },
    });
    assert.equal(response.status, 404);
    assert.equal(body.error, 'not_found');
    assert.ok(body.message);
  });

  it('revoga o token', async () => {
    const sessionToken = await registerUser('Loja revoga');
    await saveCompany(sessionToken);
    const secret = (await authed(sessionToken, '/api/api-tokens', { method: 'POST' })).body.token;
    const removed = await authed(sessionToken, '/api/api-tokens', { method: 'DELETE' });
    assert.equal(removed.response.status, 200);
    assert.equal(removed.body.apiToken, null);
    const listed = await authed(sessionToken, '/api/api-tokens');
    assert.deepEqual(listed.body, { apiToken: null });
    const rejected = await request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` },
      body: JSON.stringify(orderBody),
    });
    assert.equal(rejected.response.status, 401);
    assert.equal(rejected.body.error, 'invalid_api_token');
    assert.ok(rejected.body.message);
  });
});

describe('persistencia de conta', () => {
  it('mantem usuario, senha hasheada e sessao depois de reabrir o banco', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rastreio-auth-'));
    const email = `persistente-${Date.now()}@teste.com`;
    const first = await createApp({
      store: createStore(dir),
      mailer: { sendTrackingEmail: async () => {} },
    });
    await new Promise((resolve, reject) => {
      first.once('error', reject);
      first.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${first.address().port}`;
    const created = await fetch(`${url}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Loja Persistente', email, password: '12345678' }),
    });
    const createdBody = await created.json();
    assert.equal(created.status, 201);
    await new Promise((resolve) => first.close(resolve));

    const db = new DatabaseSync(join(dir, 'app.sqlite'));
    const stored = db.prepare('SELECT password_hash FROM users WHERE email = ?').get(email);
    assert.equal(db.prepare('SELECT status FROM users WHERE email = ?').get(email).status, 'pending');
    db.prepare("UPDATE users SET status = 'active' WHERE email = ?").run(email);
    db.close();
    assert.match(stored.password_hash, /^scrypt\$/);
    assert.equal(stored.password_hash.includes('12345678'), false);

    const second = await createApp({
      store: createStore(dir),
      mailer: { sendTrackingEmail: async () => {} },
    });
    await new Promise((resolve, reject) => {
      second.once('error', reject);
      second.listen(0, '127.0.0.1', resolve);
    });
    const url2 = `http://127.0.0.1:${second.address().port}`;
    const logged = await fetch(`${url2}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: '12345678' }),
    });
    assert.equal(logged.status, 200);
    assert.equal(createdBody.pending, true);
    const loggedBody = await logged.json();
    const session = await fetch(`${url2}/api/me`, { headers: { Authorization: `Bearer ${loggedBody.token}` } });
    const sessionBody = await session.json();
    assert.equal(session.status, 200);
    assert.equal(sessionBody.user.email, email);
    await new Promise((resolve) => second.close(resolve));
  });
});

describe('admin', () => {
  const register = async (name, email) => (await registerApproved(name, email)).body;
  const as = (sessionToken) => ({ Authorization: `Bearer ${sessionToken}` });

  it('bloqueia usuario comum nas rotas de admin', async () => {
    const common = await register('Lojista Comum', `comum-${Date.now()}@teste.com`);
    assert.equal(common.user.isAdmin, false);
    const list = await request('/api/admin/users', { headers: as(common.token) });
    assert.equal(list.response.status, 403);
    const credit = await request(`/api/admin/users/${common.user.id}/credits`, {
      method: 'POST',
      headers: as(common.token),
      body: JSON.stringify({ credits: 50 }),
    });
    assert.equal(credit.response.status, 403);
    assert.equal(store.getCreditBalance(common.user.id), 0);
  });

  it('admin lista usuarios e recarrega creditos com registro no historico', async () => {
    const adminEmail = `admin-${Date.now()}@teste.com`;
    const admin = await register('Administrador', adminEmail);
    assert.equal(store.setUserAdmin(adminEmail, true), true);
    const target = await register('Cliente Recarga', `cliente-${Date.now()}@teste.com`);

    const me = await request('/api/me', { headers: as(admin.token) });
    assert.equal(me.body.user.isAdmin, true);

    const list = await request(`/api/admin/users?search=${encodeURIComponent('cliente recarga')}`, { headers: as(admin.token) });
    assert.equal(list.response.status, 200);
    assert.deepEqual(list.body.users.map((user) => user.id), [target.user.id]);
    assert.equal(list.body.users[0].balance, 0);

    const invalid = await request(`/api/admin/users/${target.user.id}/credits`, {
      method: 'POST',
      headers: as(admin.token),
      body: JSON.stringify({ credits: -5 }),
    });
    assert.equal(invalid.response.status, 400);

    const missing = await request('/api/admin/users/nao-existe/credits', {
      method: 'POST',
      headers: as(admin.token),
      body: JSON.stringify({ credits: 5 }),
    });
    assert.equal(missing.response.status, 404);

    const credited = await request(`/api/admin/users/${target.user.id}/credits`, {
      method: 'POST',
      headers: as(admin.token),
      body: JSON.stringify({ credits: 25, note: 'Bonus de boas-vindas' }),
    });
    assert.equal(credited.response.status, 201);
    assert.equal(credited.body.balance, 25);
    assert.equal(store.getCreditBalance(target.user.id), 25);

    const extract = await request('/api/extract', { headers: as(target.token) });
    assert.equal(extract.body.summary.totalCredits, 25);
    assert.equal(extract.body.rows[0].description, 'Recarga manual: Bonus de boas-vindas');
    assert.equal(extract.body.rows[0].credits, '+25');
  });

  it('admin aprova, bloqueia e desbloqueia usuarios', async () => {
    const adminEmail = `admin-status-${Date.now()}@teste.com`;
    const admin = await register('Admin Status', adminEmail);
    store.setUserAdmin(adminEmail, true);

    const email = `aprovar-${Date.now()}@teste.com`;
    const created = await request('/api/auth/register', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ name: 'Loja Para Aprovar', email, password: '12345678' }),
    });
    const userId = created.body.user.id;

    const pendingList = await request(`/api/admin/users?status=pending&search=${encodeURIComponent(email)}`, { headers: as(admin.token) });
    assert.equal(pendingList.response.status, 200);
    assert.deepEqual(pendingList.body.users.map((user) => user.status), ['pending']);
    assert.ok(pendingList.body.counts.pending >= 1);

    const setStatus = (id, status, sessionToken = admin.token) => request(`/api/admin/users/${id}/status`, {
      method: 'PUT',
      headers: as(sessionToken),
      body: JSON.stringify({ status }),
    });

    const invalid = await setStatus(userId, 'pending');
    assert.equal(invalid.response.status, 400);

    const approved = await setStatus(userId, 'active');
    assert.equal(approved.response.status, 200);
    assert.equal(approved.body.user.status, 'active');
    const login = await request('/api/auth/login', {
      method: 'POST',
      headers: { Authorization: '' },
      body: JSON.stringify({ email, password: '12345678' }),
    });
    assert.equal(login.response.status, 200);

    const commonCannot = await setStatus(admin.user.id, 'blocked', login.body.token);
    assert.equal(commonCannot.response.status, 403);

    const blocked = await setStatus(userId, 'blocked');
    assert.equal(blocked.body.user.status, 'blocked');
    const kicked = await request('/api/me', { headers: as(login.body.token) });
    assert.equal(kicked.response.status, 401);

    const unblocked = await setStatus(userId, 'active');
    assert.equal(unblocked.body.user.status, 'active');

    const self = await setStatus(admin.user.id, 'blocked');
    assert.equal(self.response.status, 400);
    const otherAdminEmail = `admin-outro-${Date.now()}@teste.com`;
    const otherAdmin = await register('Outro Admin', otherAdminEmail);
    store.setUserAdmin(otherAdminEmail, true);
    const protectedAdmin = await setStatus(otherAdmin.user.id, 'blocked');
    assert.equal(protectedAdmin.response.status, 400);
  });
});

it('encerra a simulação de retenção alfandegária sem registrar entrega', () => {
  const jobs = buildStatusJobs({ finalResult: 'retido_alfandega' });
  assert.equal(jobs.at(-1).status, 'customs_hold');
  assert.equal(jobs.at(-1).label, 'Simulação — Objeto retido pela alfândega');
  assert.ok(!jobs.some(job => job.status === 'delivered'));
});

it('inclui a URL só no aviso de simulação, enquanto configurada', async t => {
  const { default: nodemailer } = await import('nodemailer');
  const { createMailer } = await import('./mailer.mjs');
  const messages = [];
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: mail => messages.push(mail) }));
  const mailer = createMailer({ SMTP_HOST: 'mock', RODOIPA_TRACKING_PAGE_URL: 'https://example.org/rodoipa/' });
  let url = 'https://example.org/teste?a=1&b=2';
  const order = { userId: 'u1', finalResult: 'retido_alfandega', tracking: 'TEST', carrier: 'RodoIpa Transportes' };
  const store = {
    claimDueOrderStatusJobs: () => ['in_transit', 'customs_hold'].map(status => ({ status, email: 'test@example.org' })),
    findManualOrderById: () => order,
    getCustomsTestUrl: id => { assert.equal(id, 'u1'); return url; },
    updateManualOrder() {}, completeOrderStatusJob() {},
  };
  await processStatusJobs({ store, mailer });
  assert.ok(!messages[0].text.includes(url));
  assert.match(messages[1].subject, /^\[SIMULAÇÃO\]/);
  assert.match(messages[1].text, /não precisa pagar/);
  assert.ok(messages[1].text.includes(`Simular pagamento: ${url}\nÉ apenas um teste.`));
  assert.match(messages[1].html, /href="https:\/\/example.org\/teste\?a=1&amp;b=2"[^>]*>Simular pagamento<\/a>\s*<p[^>]*><strong>É apenas um teste. Você não precisa pagar nada./);
  assert.doesNotMatch(messages[0].html, /Simular pagamento/);
  assert.match(messages[1].html, /a=1&amp;b=2/);
  url = null;
  await processStatusJobs({ store, mailer });
  assert.doesNotMatch(messages[3].text + messages[3].html, /Simular pagamento|example.org\/teste/);
  for (const mail of [messages[1], messages[3]]) {
    const link = 'https://example.org/rodoipa/?codigo=TEST';
    assert.ok(mail.text.includes(link));
    assert.ok(mail.html.includes(`href="${link}"`));
    assert.match(mail.html, /Ver rastreio simulado/);
    assert.match(mail.html, /Não há retenção real nem cobrança/);
    assert.doesNotMatch(mail.html, /PDF anexado|Documento fiscal emitido/);
  }
  assert.match(messages[3].text, /simulação/);
});

it('envia rastreamento e nota na criação com delay zero e mantém as próximas etapas agendadas', async () => {
  const session = await registerUser('Postagem imediata');
  await saveCompany(session);
  setSessionCredits(session, 1);
  const { postage } = (await authed(session, '/api/postage')).body;
  const saved = await authed(session, '/api/postage', {
    method: 'PUT', body: JSON.stringify({ ...postage, postingDelayHours: 0 }),
  });
  assert.equal(saved.body.postage.postingDelayHours, 0);
  const count = sentEmails.length;
  const { body: { order } } = await authed(session, '/api/manual-orders', {
    method: 'POST', body: JSON.stringify(orderBody),
  });
  assert.equal(order.emailStatus, 'Enviado');
  assert.equal(sentEmails.length, count + 1);
  assert.equal(sentEmails[count].invoicePath, store.invoicePath(order.id));
  const [first, next] = store.listOrderStatusJobs(order.id);
  assert.ok(first.sentAt);
  assert.ok(!next.sentAt);
  assert.equal(store.claimDueOrderStatusJobs(1, new Date(), order.id).length, 0);
});

it('exibe o botão de simulação somente na retenção com URL segura nas três transportadoras', () => {
  for (const [carrier, path] of [['Venice Logística', '/rastreamento'], ['Javlog', '/javlog'], ['RodoIpa Transportes', '/rodoipa']]) {
    const render = (currentStatus, url) => renderTrackingPage(path, 'TEST', {
      tracking: 'TEST', carrier, currentStatus, finalResult: 'retido_alfandega',
    }, [{ status: 'posted', label: 'Postado' }, { status: 'customs_hold', label: 'Alfândega' }], undefined, url);
    const url = 'https://example.org/teste?a=1&b=2';
    assert.ok(render('customs_hold', url).includes('href="https://example.org/teste?a=1&amp;b=2"'));
    const html = render('customs_hold', url);
    assert.equal(html.match(/Simular pagamento/g)?.length, 1);
    assert.match(html, /class="(?:movement|status-cell)">\s*<strong>[^<]*alfândega<\/strong>[^]*?Simular pagamento/i);
    assert.match(render('customs_hold', url), /Você não precisa pagar nada.*Simular pagamento/s);
    for (const html of [render('customs_hold'), render('customs_hold', 'javascript:void(0)'), render('in_transit', url)])
      assert.doesNotMatch(html, /Simular pagamento|example\.org/);
  }
});
