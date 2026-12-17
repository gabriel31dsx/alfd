import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TRACKING_CARRIERS, trackingCarrier } from './tracking-carriers.mjs';
import { buildStatusJobs, finalDeliveryResult } from './status-worker.mjs';

export const trackingAssetsPath = resolve(process.cwd(), 'internal-pages/corvia-rastreamento');
const trackingPagePath = resolve(trackingAssetsPath, 'index.html');
const carrierPagePath = resolve(trackingAssetsPath, 'carrier.html');
const themedCarriers = Object.entries(TRACKING_CARRIERS).filter(([, carrier]) => carrier.theme);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function trackingLocation(order) {
  if (!order?.city) return '—';
  return order.state ? `${order.city} - ${order.state}` : order.city;
}

const trackingStages = [
  { status: 'posted', title: 'Pedido postado' },
  { status: 'collected', title: 'Coletado' },
  { status: 'in_transit', title: 'Em trânsito' },
  { status: 'distribution_center', title: 'Centro de distribuição' },
  { status: 'out_for_delivery', title: 'Saiu para entrega' },
  { status: 'delivered', title: 'Entregue' },
];

function trackingTimeline(order, jobs) {
  const events = jobs.length || !order ? jobs : buildStatusJobs(order);
  const currentIndex = order?.currentStatus
    ? events.findIndex((event) => event.status === order.currentStatus)
    : order ? 0 : -1;
  const completedStages = new Set();
  const completedEvents = events.flatMap((event, index) => {
    const completed = index === currentIndex ||
      (index < currentIndex && (index === 0 || !jobs.length || event.sentAt));
    if (!completed) return [];

    const label = event.label.trim().toLocaleLowerCase('pt-BR');
    const failedDelivery = event.status === 'returned' || event.status === 'lost' || event.status === 'customs_hold';
    const standard = failedDelivery ? undefined : trackingStages.find(({ status, title }) =>
      status === event.status || title.toLocaleLowerCase('pt-BR') === label ||
      (status === 'posted' && label === 'postado'));
    if (standard) completedStages.add(standard.status);
    const final = finalDeliveryResult(order, event.status);
    return [{
      status: standard?.status || event.status,
      title: final?.label || standard?.title || event.label,
      completed: true,
      detail: final?.message,
      sentAt: event.sentAt,
    }];
  });
  // A closed shipment has no future stages, even when its template uses different labels.
  if (['delivered', 'returned', 'lost', 'customs_hold'].includes(order?.currentStatus)) return completedEvents;
  return [
    ...completedEvents,
    ...trackingStages.filter(({ status }) => !completedStages.has(status)),
  ];
}

function trackingHistory(order, stages, payment) {
  const [date, time = ''] = String(order?.date ?? '').split(', ');
  return stages.map(({ status, title, completed, detail, previewDate }) => {
    const [day, hour] = previewDate ? previewDate.split(', ') : [date, time];
    return `
    <div class="history-row${completed ? ' is-complete' : ''}">
      <div class="date-cell">
        <span class="timeline-dot" aria-hidden="true">${completed ? '✓' : '<span></span>'}</span>
        <div><strong>${completed ? escapeHtml(day || '—') : '—'}</strong>${completed && hour ? `<p>${escapeHtml(hour)}</p>` : ''}</div>
      </div>
      <div class="status-cell">
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(completed ? 'Concluído' : 'Pendente')}</p>
        ${detail ? `<p>${escapeHtml(detail)}</p>` : ''}
        ${completed && status === 'customs_hold' ? payment : ''}
      </div>
      <div class="place-cell">${completed ? escapeHtml(trackingLocation(order)) : '—'}</div>
    </div>`;
  }).join('');
}

const movementDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});

function carrierTrackingResults(order, stages, status, payment) {
  if (!order) return `<main id="resultado" class="results"><p role="status">${escapeHtml(status)}</p></main>`;

  const completed = stages.filter((stage) => stage.completed);
  const completedStatuses = new Set(completed.map((stage) => stage.status));
  const inTransit = ['in_transit', 'distribution_center', 'out_for_delivery'].some((stage) => completedStatuses.has(stage));
  const milestones = [
    { title: 'Pedido recebido', reached: true },
    { title: 'Coletado', reached: completedStatuses.has('collected') },
    { title: 'Em trânsito', reached: inTransit },
    { title: 'Entregue', reached: completedStatuses.has('delivered') },
  ];
  const currentMilestone = milestones.findLastIndex((stage) => stage.reached);
  const heading = {
    'Em trânsito': 'Sua encomenda está em trânsito',
    Coletado: 'Sua encomenda foi coletada',
    Entregue: 'Sua encomenda foi entregue',
  }[status] || status;
  const history = [...completed.toReversed(), ...stages.filter((stage) => !stage.completed)];
  return `<main id="resultado" class="results">
    <div class="result-header"><h2>${escapeHtml(heading)}</h2>
      ${heading !== status ? `<span class="result-badge">${escapeHtml(status)}</span>` : ''}
    </div>
    <ol class="progress" aria-label="Progresso da entrega">
      ${milestones.map(({ title, reached }, index) => {
        const current = index === currentMilestone && !['returned', 'lost', 'customs_hold'].includes(order.currentStatus);
        return `<li${current ? ' aria-current="step"' : reached ? ' class="is-complete"' : ''}>
          <span class="progress-dot" aria-hidden="true">${reached && !current ? '✓' : ''}</span>${title}
        </li>`;
      }).join('')}
    </ol>
    <section class="history" aria-labelledby="movements-title">
      <h2 id="movements-title">Histórico de movimentações</h2>
      ${history.map(({ status, title, completed, detail, sentAt }) => `<div class="history-row">
        <div>${completed ? escapeHtml(sentAt ? movementDate.format(new Date(sentAt)).replace(', ', ' às ') : order.date || '—') : '—'}</div>
        <div class="movement"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(detail || (completed ? 'Concluído' : 'Pendente'))}</p>${completed && status === 'customs_hold' ? payment : ''}</div>
        <div>${completed ? escapeHtml(trackingLocation(order)) : '—'}</div>
      </div>`).join('')}
    </section>
  </main>`;
}

export function renderTrackingPage(baseUrl, tracking, order, jobs, previewStages, testUrl) {
  const url = testUrl && order?.currentStatus === 'customs_hold' ? URL.parse(testUrl) : null;
  const payment = url?.protocol === 'https:' && !url.username && !url.password
    ? `<aside style="margin:8px 0;font-size:13px;line-height:1.4">
        É apenas um teste. Você não precisa pagar nada.<br>
        <a href="${escapeHtml(url.href)}" rel="noreferrer" style="display:inline-block;max-width:100%;box-sizing:border-box;margin-top:6px;padding:9px 12px;border-radius:8px;background:#174d92;color:white;font-weight:700;text-align:center;overflow-wrap:anywhere">Simular pagamento</a>
      </aside>` : '';
  const final = order?.currentStatus ? finalDeliveryResult(order, order.currentStatus) : undefined;
  const status = order ? final?.label || order.currentStatusLabel || 'Pedido postado' : tracking ? 'Código não encontrado' : 'Informe um código de rastreio';
  const stages = previewStages ?? trackingTimeline(order, jobs);
  const requestedCarrier = themedCarriers.find(([, carrier]) => carrier.path === `${baseUrl}/`);
  const orderCarrier = trackingCarrier(order?.carrier);
  const brand = orderCarrier?.theme ? [order.carrier, orderCarrier] : requestedCarrier;
  if (brand) {
    const [name, carrier] = brand;
    const html = readFileSync(carrierPagePath, 'utf8')
      .replaceAll('<!-- CARRIER_NAME -->', escapeHtml(name))
      .replaceAll('<!-- CARRIER_PATH -->', carrier.path)
      .replaceAll('<!-- CARRIER_THEME -->', carrier.theme)
      .replace('<!-- LOGO_WIDTH -->', String(carrier.logoWidth))
      .replace('<!-- LOGO_HEIGHT -->', String(carrier.logoHeight))
      .replace('<!-- EYEBROW -->', carrier.eyebrow ? `<p class="eyebrow">${escapeHtml(carrier.eyebrow)}</p>` : '')
      .replace('<!-- TRACKING_CODE -->', () => escapeHtml(tracking))
      .replace('<!-- TRACKING_RESULT -->', () => tracking ? carrierTrackingResults(order, stages, status, payment) : '');
    return html;
  }

  const html = readFileSync(trackingPagePath, 'utf8')
    .replace('<!-- BRAND -->', 'Venice Logística')
    .replace('<!-- THEME -->', 'venice')
    .replace('<!-- BRAND_LINK -->', '<img src="/rastreamento/venice-marca.webp" alt="Venice Logística" width="252" height="53" />')
    .replace('<!-- SUMMARY_ART -->', order ? '<img class="summary-art" src="/rastreamento/venice-caixa.webp" alt="" />' : '')
    .replace('<!-- TRACKING_CODE -->', () => escapeHtml(tracking))
    .replace('<!-- SUMMARY_CODE -->', () => escapeHtml(tracking || '—'))
    .replace('<!-- TRACKING_STATUS -->', () => escapeHtml(status))
    .replace('<!-- TRACKING_DATE -->', () => order?.date ? `<p>Registrado em ${escapeHtml(order.date)}</p>` : '')
    .replace('<!-- TRACKING_HISTORY -->', () => trackingHistory(order, stages, payment));
  return html;
}

export function renderPostagePreview(settings, view, index) {
  const path = trackingCarrier(settings.carrier).path.slice(0, -1);
  const start = Date.now() + settings.postingDelayHours * 3600000;
  const jobs = buildStatusJobs(settings, start);
  const schedule = jobs.map(job => ({ label: job.label, date: movementDate.format(new Date(job.dueAt)) }));
  if (view === 'home') return { html: renderTrackingPage(path, '', null, []), schedule };

  const taxed = view === 'taxed';
  const current = taxed ? Math.min(2, jobs.length - 2) : index;
  const order = {
    ...settings, date: schedule[0].date,
    currentStatus: taxed ? 'taxed' : jobs[current].status,
    currentStatusLabel: taxed ? 'Pedido taxado' : jobs[current].label,
  };
  const stages = jobs.map((job, i) => {
    const standard = trackingStages.find(stage => stage.title.toLowerCase() === job.label.toLowerCase());
    return {
      status: standard?.status ?? job.status, title: job.label, completed: i <= current,
      sentAt: job.dueAt, previewDate: schedule[i].date,
      detail: i <= current ? finalDeliveryResult(order, job.status)?.message : undefined,
    };
  });
  if (taxed) stages.splice(current + 1, 0, {
    status: 'taxed', title: 'Pedido taxado', completed: true,
    detail: 'Simulação de retenção fiscal. Nenhuma cobrança foi gerada.',
    sentAt: jobs[current].dueAt, previewDate: schedule[current].date,
  });
  return { html: renderTrackingPage(path, 'PREVIEW0001BR', order, jobs, stages), schedule };
}
