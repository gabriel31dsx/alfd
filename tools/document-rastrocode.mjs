import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const BASE_URL = 'https://app.rastrocode.site';
const DEBUG_URL = process.env.CHROME_DEBUG_URL || 'http://127.0.0.1:9222';
const EMAIL = process.env.RASTRO_EMAIL;
const PASSWORD = process.env.RASTRO_PASSWORD;
const OUT_DIR = process.env.RASTRO_DOCS_DIR || 'docs';
const SHOT_DIR = join(OUT_DIR, 'screenshots');

const routes = [
  { name: 'Login', path: '/' },
  { name: 'Dashboard', path: '/dashboard' },
  { name: 'Afiliados', path: '/indique' },
  { name: 'Nova Recarga', path: '/novarecarga' },
  { name: 'Historico', path: '/extract' },
  { name: 'Envios', path: '/envios' },
  { name: 'Pedidos Manuais', path: '/pedidos-manuais' },
  { name: 'Integracoes', path: '/integracoes' },
  { name: 'Nota Fiscal', path: '/dados-nf' },
  { name: 'Postagem', path: '/postagem' },
  { name: 'Taxacao', path: '/taxacao' },
  { name: 'Widget', path: '/widget-config' },
  { name: 'Api WhatsApp', path: '/zapi/config' },
];

let id = 0;
let socket;
const pending = new Map();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function json(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${url}`);
  }
  return response.json();
}

async function connectToPage() {
  let pages = await json(`${DEBUG_URL}/json/list`);
  let page = pages.find((target) => target.type === 'page' && target.url.includes('app.rastrocode.site'));

  if (!page) {
    await fetch(`${DEBUG_URL}/json/new?${encodeURIComponent(BASE_URL)}`, { method: 'PUT' });
    pages = await json(`${DEBUG_URL}/json/list`);
    page = pages.find((target) => target.type === 'page');
  }

  if (!page?.webSocketDebuggerUrl) {
    throw new Error('No debuggable Chrome page found.');
  }

  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
}

function send(method, params = {}) {
  const messageId = ++id;
  socket.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(messageId, { resolve, reject });
  });
}

async function evaluate(expression, awaitPromise = true) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  });

  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Runtime evaluation failed');
  }

  return result.result?.value;
}

async function waitForExpression(expression, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await evaluate(`Boolean(${expression})`).catch(() => false);
    if (value) return true;
    await delay(500);
  }
  return false;
}

async function navigate(path) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` });
  await waitForExpression('document.readyState === "complete"', 30000);
  await delay(1200);
}

async function loginIfNeeded() {
  await navigate('/');
  await waitForExpression('document.readyState === "complete"', 30000);

  const state = await evaluate(`(() => ({
    url: location.href,
    title: document.title,
    hasEmail: Boolean(document.querySelector('input[type="email"], input[name="email"]')),
    body: document.body?.innerText?.slice(0, 500) || ''
  }))()`);

  if (state.url.includes('/dashboard') || state.body.includes('Dashboard')) return;

  const hasLogin = await waitForExpression(
    'document.querySelector(\'input[type="email"], input[name="email"]\') && document.querySelector(\'input[type="password"], input[name="password"]\')',
    90000,
  );

  if (!hasLogin) {
    throw new Error(`Login form not available. Current page: ${state.title} ${state.url}`);
  }

  if (!EMAIL || !PASSWORD) {
    throw new Error('Set RASTRO_EMAIL and RASTRO_PASSWORD before running this script.');
  }

  await evaluate(`(() => {
    const setValue = (input, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    setValue(document.querySelector('input[type="email"], input[name="email"]'), ${JSON.stringify(EMAIL)});
    setValue(document.querySelector('input[type="password"], input[name="password"]'), ${JSON.stringify(PASSWORD)});
    const button = [...document.querySelectorAll('button, input[type="submit"]')]
      .find((element) => /acessar|entrar|login/i.test(element.innerText || element.value || ''));
    button?.click();
  })()`);

  const loggedIn = await waitForExpression(
    'location.pathname.includes("/dashboard") || document.body.innerText.includes("Dashboard")',
    60000,
  );

  if (!loggedIn) {
    const body = await evaluate('document.body?.innerText?.slice(0, 1000) || ""');
    throw new Error(`Login did not reach dashboard. Visible text: ${body}`);
  }
}

function slugFor(route) {
  const raw = route.path === '/' ? 'login' : basename(route.path);
  return raw.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
}

async function capture(route) {
  await navigate(route.path);

  const screen = await evaluate(`(() => {
    const visibleText = (element) => (element.innerText || element.textContent || '').replace(/\\s+/g, ' ').trim();
    const take = (selector, mapper, limit = 80) => [...document.querySelectorAll(selector)]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .map(mapper)
      .filter(Boolean)
      .slice(0, limit);

    return {
      url: location.href,
      title: document.title,
      headings: take('h1,h2,h3', (element) => ({
        level: element.tagName.toLowerCase(),
        text: visibleText(element),
      })),
      buttons: take('button, [role="button"], input[type="submit"]', (element) => visibleText(element) || element.value || element.getAttribute('aria-label')),
      inputs: take('input, textarea, select', (element) => ({
        tag: element.tagName.toLowerCase(),
        type: element.getAttribute('type') || '',
        label: element.getAttribute('aria-label') || element.getAttribute('placeholder') || element.name || element.id || '',
        value: element.type === 'password' ? '' : element.value || '',
      })),
      links: take('a[href]', (element) => ({
        text: visibleText(element),
        href: element.href,
      }), 120),
      tables: take('table', (table) => ({
        headers: [...table.querySelectorAll('th')].map(visibleText),
        rows: [...table.querySelectorAll('tbody tr')].slice(0, 5).map((row) => [...row.cells].map(visibleText)),
      }), 10),
      alerts: take('[role="alert"], .alert, .swal2-popup, .toast, [class*="alert"], [class*="toast"]', visibleText, 20),
      bodySample: visibleText(document.body).slice(0, 3000),
    };
  })()`);

  const screenshotName = `${slugFor(route)}.png`;
  const screenshot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    fromSurface: true,
  });
  await writeFile(join(SHOT_DIR, screenshotName), Buffer.from(screenshot.data, 'base64'));

  return { ...screen, name: route.name, path: route.path, screenshot: `screenshots/${screenshotName}` };
}

function mdList(items, mapper = (item) => item) {
  if (!items.length) return '- Nenhum item visivel registrado.';
  return items.map((item) => `- ${mapper(item)}`).join('\n');
}

function renderMarkdown(screens) {
  const now = new Date().toISOString();
  const parts = [
    '# Documentacao das telas - RastroCode',
    '',
    `Gerado em: ${now}`,
    '',
    'Escopo: telas autenticadas acessiveis pelo menu lateral e tela de login.',
    '',
    '## Resumo das rotas',
    '',
    '| Tela | Rota | Screenshot |',
    '| --- | --- | --- |',
    ...screens.map((screen) => `| ${screen.name} | \`${screen.path}\` | [${screen.screenshot}](${screen.screenshot}) |`),
  ];

  for (const screen of screens) {
    parts.push(
      '',
      `## ${screen.name}`,
      '',
      `- URL: ${screen.url}`,
      `- Screenshot: [${screen.screenshot}](${screen.screenshot})`,
      '',
      '### Titulos',
      mdList(screen.headings, (heading) => `${heading.level.toUpperCase()}: ${heading.text}`),
      '',
      '### Campos',
      mdList(screen.inputs, (input) => {
        const pieces = [input.tag, input.type, input.label].filter(Boolean).join(' / ');
        return input.value ? `${pieces}: ${input.value}` : pieces || input.tag;
      }),
      '',
      '### Botoes e acoes',
      mdList(screen.buttons),
      '',
      '### Links visiveis',
      mdList(screen.links, (link) => `${link.text || '(sem texto)'} -> ${link.href}`),
    );

    if (screen.tables.length) {
      parts.push('', '### Tabelas');
      for (const table of screen.tables) {
        parts.push(`- Cabecalhos: ${table.headers.join(' | ') || '(sem cabecalhos)'}`);
        for (const row of table.rows) parts.push(`  - Linha: ${row.join(' | ')}`);
      }
    }

    if (screen.alerts.length) {
      parts.push('', '### Alertas', mdList(screen.alerts));
    }

    parts.push('', '### Texto principal capturado', '', '```text', screen.bodySample, '```');
  }

  return `${parts.join('\n')}\n`;
}

await mkdir(SHOT_DIR, { recursive: true });
await connectToPage();
await loginIfNeeded();

const screens = [];
for (const route of routes) {
  console.log(`Capturing ${route.name} (${route.path})`);
  screens.push(await capture(route));
}

await writeFile(join(OUT_DIR, 'rastrocode-screens.md'), renderMarkdown(screens));
await writeFile(join(OUT_DIR, 'rastrocode-screens.json'), JSON.stringify(screens, null, 2));
console.log(`Wrote ${join(OUT_DIR, 'rastrocode-screens.md')}`);
socket.close();
