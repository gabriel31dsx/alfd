import nodemailer from 'nodemailer';
import { trackingPageBaseUrl } from './tracking-widget.mjs';
import { trackingCarrier } from './tracking-carriers.mjs';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function trackingPageUrl(env, order) {
  const base = trackingPageBaseUrl(env);
  const carrier = trackingCarrier(order.carrier);
  const target = carrier?.urlSetting ? env[carrier.urlSetting] || carrier.path : base;
  const url = new URL(target, base);
  url.searchParams.set('codigo', order.tracking);
  return url.toString();
}

const testNotice = 'É apenas um teste. Você não precisa pagar nada.';

function orderEmailHtml(order, link, simulationMessage = null, testUrl = null) {
  const simulation = simulationMessage !== null;
  const title = simulation ? 'Simulação de retenção alfandegária' : 'Documento fiscal emitido';
  const carrier = escapeHtml(order.carrier || 'Venice Logística');
  return `
<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title} - ${carrier}</title>
  </head>
  <body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#222;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f4f4;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:0;">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:600px;max-width:100%;background:#fff;border-top:3px solid #ef1d2f;border-radius:0 0 6px 6px;overflow:hidden;">
            <tr>
              <td style="padding:34px 32px 0;">
                <h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#202124;font-weight:700;">${title}</h1>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#666;">${simulation ? 'Não há retenção real nem cobrança.' : 'Sua nota fiscal está pronta e anexada a este email.'}</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#444;"><strong>Transportadora: ${carrier}</strong></p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #dedede;border-radius:5px;background:#fafafa;margin:0 0 18px;">
                  <tr>
                    <td width="64" style="padding:18px 0 18px 18px;vertical-align:middle;">
                      <div style="width:44px;height:44px;border-radius:7px;background:#ed1c2e;color:#fff;text-align:center;line-height:44px;font-size:22px;">${simulation ? '📦' : '🧾'}</div>
                    </td>
                    <td style="padding:18px 18px 18px 4px;vertical-align:middle;">
                      <div style="font-size:15px;line-height:1.4;color:#1f1f1f;font-weight:700;">${simulation ? 'Código de rastreio' : 'Nota Fiscal Eletrônica'}</div>
                      <div style="font-size:13px;line-height:1.7;color:#777;">${simulation ? escapeHtml(order.tracking) : 'Arquivo PDF anexado'}</div>
                    </td>
                  </tr>
                </table>

                ${simulation
                  ? `<p style="margin:0 0 22px;font-size:15px;line-height:1.7;color:#4b4b4b;">${escapeHtml(simulationMessage).replaceAll('\n', '<br>')}</p>`
                  : `<p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#4b4b4b;">Este documento fiscal comprova a regularidade da sua compra. Guarde-o para futuras consultas ou para solicitar troca/devolução.</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#4b4b4b;"><strong>${escapeHtml(finalDeliverySummary(order))}</strong></p>
                <p style="margin:0 0 22px;font-size:15px;line-height:1.7;color:#4b4b4b;">Em breve você receberá o código de rastreamento para acompanhar sua entrega.</p>`}

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;">
                  <tr>
                    <td align="center">
                      <a href="${escapeHtml(link)}" style="display:inline-block;background:#1f4f91;color:#fff;text-decoration:none;border-radius:6px;padding:15px 26px;font-size:15px;line-height:1.2;font-weight:700;">${simulation ? 'Ver rastreio simulado' : 'Acompanhar entrega'}</a>
                    </td>
                  </tr>
                </table>

                ${simulation && testUrl ? `
                <div style="text-align:center;margin:0 0 22px;">
                  <a href="${escapeHtml(testUrl)}" style="display:inline-block;background:#1f4f91;color:#fff;text-decoration:none;border-radius:6px;padding:15px 26px;font-size:15px;font-weight:700;">Simular pagamento</a>
                  <p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#222;"><strong>${testNotice}</strong></p>
                </div>` : ''}

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr><td style="border-top:1px solid #dedede;height:18px;line-height:18px;">&nbsp;</td></tr>
                </table>
                <p style="margin:0 0 28px;text-align:center;font-size:13px;line-height:1.5;color:#777;">Dúvidas? Entre em contato com a ${carrier}.</p>
              </td>
            </tr>
            <tr>
              <td style="background:#191919;color:#fff;text-align:center;padding:24px 32px 22px;">
                <div style="font-size:15px;font-weight:700;margin-bottom:8px;">${carrier}</div>
                <div style="font-size:12px;line-height:1.5;color:#999;">© 2026 ${carrier}. Todos os direitos reservados.</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function carrierSender(env, carrier) {
  const configured = env.SMTP_FROM || 'RastroCode <nao-responda@rastrocode.site>';
  const address = configured.match(/<([^>]+)>/)?.[1] || configured;
  return { name: carrier, address };
}

function resendDelivery(apiKey, domain) {
  if (!apiKey) return null;
  return {
    transport: nodemailer.createTransport({
      host: 'smtp.resend.com',
      port: 465,
      secure: true,
      auth: { user: 'resend', pass: apiKey },
    }),
    address: `nao-responda@${domain}`,
  };
}

function finalDeliverySummary(order) {
  const result = order.finalResult;
  if (result === 'vizinho') return 'Resultado final: recebido por Vizinho — Recebedora: Mariana Alves (vizinha).';
  if (result === 'erro_operacional') return 'Resultado final: pedido não entregue — erro operacional na unidade de distribuição.';
  if (result === 'retido_alfandega') return 'Simulação — Objeto retido pela alfândega.';
  if (result === 'destinatario') return 'Resultado final: Pedido entregue ao destinatário.';
  if (result === 'devolvido') return 'Resultado final: pedido devolvido ao remetente.';
  if (result === 'extraviado') return 'Resultado final: objeto extraviado.';
  return 'Resultado final: pedido entregue.';
}

export function createMailer(env = process.env) {
  if (!env.SMTP_HOST) return null;

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  const resendByCarrier = new Map([
    ['RodoIpa Transportes', resendDelivery(env.RESEND_RODOIPA_API_KEY, 'rodopaexpress.com')],
    ['Javlog', resendDelivery(env.RESEND_JAVLOG_API_KEY, 'javloglogistics.com')],
  ]);

  function sendCarrierEmail(carrier, message) {
    const delivery = resendByCarrier.get(carrier);
    const from = delivery ? { name: carrier, address: delivery.address } : carrierSender(env, carrier);
    return (delivery?.transport ?? transport).sendMail({ ...message, from });
  }

  return {
    sendPasswordReset(email, resetUrl) {
      return transport.sendMail({
        from: env.SMTP_FROM || 'RastroCode <nao-responda@rastrocode.site>',
        to: email,
        subject: 'Redefinir senha',
        text: `Para definir uma nova senha, abra este link nos próximos 30 minutos:\n${resetUrl}`,
      });
    },
    sendTrackingEmail(order, invoicePath) {
      const link = trackingPageUrl(env, order);
      const carrier = order.carrier || 'Venice Logística';
      return sendCarrierEmail(carrier, {
        to: order.email,
        subject: `${carrier} - Documento fiscal emitido`,
        text: [
          'Documento fiscal emitido',
          '',
          `Transportadora: ${carrier}`,
          '',
          'Sua nota fiscal está pronta e anexada a este email.',
          'Este documento fiscal comprova a regularidade da sua compra.',
          finalDeliverySummary(order),
          '',
          `Acompanhe sua entrega: ${link}`,
        ].join('\n'),
        html: orderEmailHtml(order, link),
        attachments: [{ filename: order.invoiceName, path: invoicePath, contentType: 'application/pdf' }],
      });
    },
    sendStatusEmail(order, job, message, testUrl = null) {
      const link = trackingPageUrl(env, order);
      if (job.status === 'customs_hold') {
        const paymentTest = testUrl ? `\n\nSimular pagamento: ${testUrl}\n${testNotice}` : '';
        return transport.sendMail({
          from: env.SMTP_FROM || 'RastroCode <nao-responda@rastrocode.site>',
          to: order.email,
          subject: '[SIMULAÇÃO] Retenção alfandegária sem cobrança',
          text: `Simulação de retenção alfandegária\nCódigo de rastreio: ${order.tracking}\nVer rastreio simulado: ${link}\n\n${message}${paymentTest}`,
          html: orderEmailHtml(order, link, message, testUrl),
        });
      }
      const carrier = order.carrier || 'Venice Logística';
      return sendCarrierEmail(carrier, {
        to: order.email,
        subject: `${carrier} - Atualização: ${job.label}`,
        text: [
          `Atualização do pedido: ${job.label}`,
          '',
          message,
          '',
          `Código de rastreio: ${order.tracking}`,
          `Acompanhe sua entrega: ${link}`,
        ].join('\n'),
        html: `<p><strong>${job.label}</strong></p><p>${message}</p><p>Código de rastreio: <strong>${order.tracking}</strong></p><p><a href="${link}">Acompanhar entrega</a></p>`,
      });
    },
  };
}
