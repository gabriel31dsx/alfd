const TERMINAL_STATUSES = new Set(['delivered', 'returned', 'lost', 'customs_hold']);
import { STATUS_TEMPLATES } from './status-templates.mjs';

export const STATUS_LABELS = {
  posted: 'Pedido postado',
  in_transit: 'Em trânsito',
  out_for_delivery: 'Saiu para entrega',
  delivery_attempt: 'Nova tentativa de entrega',
  delivered: 'Entregue',
  returned: 'Devolvido',
  lost: 'Extraviado',
  customs_hold: 'Simulação — Objeto retido pela alfândega',
};

const FINAL_RESULTS = {
  vizinho: { status: 'delivered', label: 'Recebido por Vizinho', message: 'Recebedora: Mariana Alves (vizinha).' },
  destinatario: { status: 'delivered', label: 'Entregue ao Destinatário', message: 'Seu pedido foi entregue ao destinatário.' },
  erro_operacional: { status: 'returned', label: 'Pedido Não Entregue — Erro Operacional', message: 'Seu pedido não foi entregue devido a um erro operacional na unidade de distribuição.' },
  retido_alfandega: { status: 'customs_hold', label: STATUS_LABELS.customs_hold, message: 'Simulação de retenção alfandegária, sem confirmação oficial.' },
  devolvido: { status: 'returned', label: 'Devolvido', message: 'Seu pedido foi devolvido ao remetente.' },
  extraviado: { status: 'lost', label: 'Extraviado', message: 'Seu pedido foi marcado como extraviado.' },
};

export function finalDeliveryResult(order, status) {
  const result = Object.hasOwn(FINAL_RESULTS, order.finalResult) ? FINAL_RESULTS[order.finalResult] : undefined;
  return result && (status === undefined || status === result.status) ? result : undefined;
}

export function buildStatusJobs(order, now = Date.now()) {
  const result = finalDeliveryResult(order);
  const finalStatus = result?.status || 'delivered';
  const template = STATUS_TEMPLATES[order.statusTemplate];
  if (template) {
    const events = Array.isArray(order.statusEvents) && order.statusEvents.length >= 2 ? order.statusEvents : template.events;
    const statuses = events.map((label, index) => ({
      status: index === events.length - 1 ? finalStatus : `template_${index + 1}`,
      label: index === events.length - 1 ? result?.label || label : label,
    }));
    if (order.intervalMinutes?.length === statuses.length - 1) {
      let elapsed = 0;
      return statuses.map((job, index) => {
        if (index) elapsed += order.intervalMinutes[index - 1] * 60_000;
        return { ...job, dueAt: new Date(now + elapsed).toISOString() };
      });
    }
    const totalMs = Math.max(60_000, Number(order.processingHours || 1) * 60 * 60 * 1000);
    const stepMs = statuses.length > 1 ? totalMs / (statuses.length - 1) : totalMs;
    return statuses.map((job, index) => ({ ...job, dueAt: new Date(now + Math.round(index * stepMs)).toISOString() }));
  }
  const attempts = Array.isArray(order.deliveryAttemptDays) ? order.deliveryAttemptDays : [];
  const statuses = [
    'posted',
    'in_transit',
    'out_for_delivery',
    ...attempts.map((_, index) => `delivery_attempt_${index + 1}`),
    finalStatus,
  ];
  const uniqueStatuses = [...new Set(statuses)];
  const totalMs = Math.max(60_000, Number(order.processingHours || 1) * 60 * 60 * 1000);
  const stepMs = uniqueStatuses.length > 1 ? totalMs / (uniqueStatuses.length - 1) : totalMs;
  return uniqueStatuses.map((status, index) => ({
    status,
    label: status.startsWith('delivery_attempt_')
      ? `${Number(status.split('_').pop())}ª nova tentativa de entrega`
      : (status === finalStatus ? result?.label : undefined) || STATUS_LABELS[status],
    dueAt: new Date(now + Math.round(index * stepMs)).toISOString(),
  }));
}

function statusText(job, order) {
  if (job.status === 'customs_hold') return 'Para que a mercadoria seja liberada e siga em trânsito, é necessário efetuar o pagamento das taxas e dos tributos alfandegários aplicáveis.';
  const location = [order.city, order.state].filter(Boolean).join(' - ');
  const place = location ? ` Local: ${location}.` : '';
  const final = finalDeliveryResult(order, job.status);
  if (final) return final.message + place;
  if (job.status === 'posted') return `Seu pedido foi postado e recebeu o código ${order.tracking}.${place}`;
  if (job.status === 'in_transit') return `Seu pedido está em trânsito.${place}`;
  if (job.status === 'out_for_delivery') return `Seu pedido saiu para entrega.${place}`;
  if (job.status.startsWith('delivery_attempt_')) return `Foi programada uma nova tentativa de entrega.${place}`;
  if (job.status === 'delivered') return `Seu pedido foi entregue.${place}`;
  if (job.status === 'returned') return `Seu pedido foi devolvido ao remetente.${place}`;
  if (job.status === 'lost') return 'Seu pedido foi marcado como extraviado.';
  return `Atualização do pedido: ${job.label}.${place}`;
}

export async function processStatusJobs({ store, mailer, orderId, limit = 25, logger = console }) {
  if (!mailer) return { processed: 0, skipped: true };
  const jobs = store.claimDueOrderStatusJobs(limit, new Date(), orderId);
  let processed = 0;
  for (const job of jobs) {
    try {
      const order = store.findManualOrderById(job.orderId);
      if (!order || TERMINAL_STATUSES.has(order.currentStatus) && job.status !== order.currentStatus) {
        store.completeOrderStatusJob(job.id);
        continue;
      }
      const label = finalDeliveryResult(order, job.status)?.label || job.label;
      const first = order.postingDelayHours != null && ['template_1', 'posted'].includes(job.status);
      if (first) {
        await mailer.sendTrackingEmail(order, store.invoicePath(order.id));
        order.emailStatus = 'Enviado';
      } else {
        const testUrl = job.status === 'customs_hold' && order.finalResult === 'retido_alfandega'
          ? store.getCustomsTestUrl(order.userId) : null;
        await mailer.sendStatusEmail({ ...order, email: job.email }, { ...job, label }, statusText(job, order), testUrl);
      }
      store.updateManualOrder({
        ...order,
        currentStatus: job.status,
        currentStatusLabel: label,
        statusUpdatedAt: new Date().toISOString(),
      });
      store.completeOrderStatusJob(job.id);
      processed += 1;
    } catch (error) {
      logger.error?.(`Falha no status ${job.status} do pedido ${job.orderId}:`, error.message);
      store.failOrderStatusJob(job.id, error);
    }
  }
  return { processed, skipped: false };
}
