import { renderPostagePreview } from '../tracking-page.mjs';
import { HttpException, HttpStatus } from '@nestjs/common';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  creditRows,
  pluggouGateway,
  publicUser,
  rechargePackages,
  users,
} from '../mock-data.mjs';
import { createInvoicePdf } from './invoice-pdf.mjs';
import { buildStatusJobs, processStatusJobs } from '../status-worker.mjs';
import { STATUS_TEMPLATE_IDS, STATUS_TEMPLATES } from '../status-templates.mjs';
import { trackingCarrier } from '../tracking-carriers.mjs';
import { defaultWidgetSettings, trackingPageBaseUrl, trackingWidgetScript } from '../tracking-widget.mjs';

const MAX_INVOICE_BYTES = 5 * 1024 * 1024;
const ORDER_CREDIT_COST = 1;
const companyFields = ['cnpj', 'stateRegistration', 'legalName', 'zipCode', 'street', 'number', 'district', 'city', 'state', 'complement'];

const postageTypes = ['nacional', 'internacional'];
const defaultPostageSettings = {
  carrier: 'Venice Logística',
  shippingType: 'nacional',
  city: 'Ribeirão Preto',
  state: 'SP',
  deliveryDays: 15,
  processingHours: 8,
  postingDelayHours: 24,
  deliveryAttemptDays: [1],
  finalResult: 'entregue',
  statusTemplate: 'fast',
};
const demoCompany = {
  cnpj: '49.563.479/0001-63',
  stateRegistration: '',
  legalName: 'Queijos do Mineiro LTDA',
  zipCode: '37902-377',
  street: 'Rua Três Corações',
  number: '454',
  district: 'Exposição',
  city: 'Passos',
  state: 'MG',
  complement: '',
};

function apiError(status, error, message) {
  throw new HttpException({ error, message }, status);
}

function validationError(message) {
  apiError(HttpStatus.BAD_REQUEST, 'validation_error', message);
}

function insufficientCreditsError() {
  apiError(HttpStatus.PAYMENT_REQUIRED, 'insufficient_credits', 'Você não tem créditos suficientes para criar um envio. Recarregue créditos para continuar.');
}

function normalizeState(value) {
  return String(value || '').trim().toUpperCase().slice(0, 2);
}

function withoutInvoiceEvent(statusEvents) {
  return statusEvents?.filter((event) => !/^nf-?e(?:\s+emitida)?$/i.test(event.trim()));
}

function normalizePostageSettings(body, current) {
  const carrier = trackingCarrier(body.carrier) ? body.carrier : defaultPostageSettings.carrier;
  const shippingType = postageTypes.includes(body.shippingType) ? body.shippingType : defaultPostageSettings.shippingType;
  const city = String(body.city || '').trim();
  const state = normalizeState(body.state);
  const deliveryDays = Number(body.deliveryDays);
  if (!city || !state) validationError('Cidade e UF de postagem são obrigatórias.');
  if (!Number.isInteger(deliveryDays) || deliveryDays < 1 || deliveryDays > 120) validationError('O prazo precisa ser entre 1 e 120 dias úteis.');
  const { postingDelayHours = current.postingDelayHours } = body;
  if (!Number.isInteger(postingDelayHours) || postingDelayHours < 0 || postingDelayHours > 120 * 24) {
    validationError('O prazo para postagem deve ser de 0 horas a 120 dias.');
  }
  const { processingHours = current.processingHours, deliveryAttemptDays = current.deliveryAttemptDays, finalResult = current.finalResult } = body;
  if (![1, 2, 4, 8, 12, 24, 48, 96].includes(processingHours)) validationError('Selecione um prazo de processamento válido.');
  if (!Array.isArray(deliveryAttemptDays) || deliveryAttemptDays.length > 2 ||
      deliveryAttemptDays.some((days) => !Number.isInteger(days) || days < 1 || days > 120)) {
    validationError('Informe até duas tentativas, com intervalos de 1 a 120 dias.');
  }
  if (!['vizinho', 'destinatario', 'erro_operacional', 'retido_alfandega', 'entregue', 'devolvido', 'extraviado'].includes(finalResult)) validationError('Selecione um resultado final válido.');
  const statusTemplate = STATUS_TEMPLATE_IDS.includes(body.statusTemplate) ? body.statusTemplate : (current.statusTemplate || (shippingType === 'internacional' ? 'international_complete' : 'fast'));
  const statusEvents = withoutInvoiceEvent(Array.isArray(body.statusEvents)
    ? body.statusEvents.map((event) => String(event || '').trim()).filter(Boolean).slice(0, 30)
    : statusTemplate === current.statusTemplate ? current.statusEvents : undefined);
  if (statusEvents && (statusEvents.length < 2 || statusEvents.length > 30)) validationError('A dinâmica precisa ter entre 2 e 30 eventos.');
  const intervalMinutes = body.intervalMinutes;
  const eventCount = (statusEvents || STATUS_TEMPLATES[statusTemplate].events).length;
  if (intervalMinutes !== undefined && (!Array.isArray(intervalMinutes) ||
      intervalMinutes.length !== eventCount - 1 ||
      intervalMinutes.some(value => !Number.isSafeInteger(value) || value < 1 || value > 172800))) {
    validationError('Informe um intervalo de 1 a 172800 minutos entre cada par de etapas.');
  }
  return { postingDelayHours, intervalMinutes, carrier, shippingType, city, state, deliveryDays, processingHours, deliveryAttemptDays, finalResult, statusTemplate, ...(statusEvents ? { statusEvents } : {}) };
}

function trackingCode() {
  return `${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}BR`;
}

const SEED_USER = users[0];
const MAX_ADMIN_CREDITS = 100000;

const statusMessages = {
  pending: 'Sua conta ainda está aguardando aprovação de um administrador.',
  blocked: 'Sua conta está bloqueada. Fale com o suporte.',
};

function statusError(status, httpStatus = HttpStatus.FORBIDDEN) {
  apiError(httpStatus, status === 'blocked' ? 'account_blocked' : 'account_pending', statusMessages[status] ?? statusMessages.pending);
}

function adminEmailsFromEnv() {
  return String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function hashApiToken(secret) {
  return createHash('sha256').update(secret).digest('hex');
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(password), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [algo, salt, hash] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const actual = scryptSync(String(password), salt, 32);
  const expected = Buffer.from(hash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso || '');
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function publicOrder(order) {
  const { userId, ...rest } = order;
  if (rest.carrier === 'Corvia Logística') rest.carrier = defaultPostageSettings.carrier;
  return rest;
}

function replayOrder(existing, request) {
  if (existing.fingerprint !== request.fingerprint) {
    apiError(HttpStatus.CONFLICT, 'idempotency_conflict', 'Esta chave já foi usada com outros dados de envio.');
  }
  return { order: existing.order };
}

function parseMoneyCents(value) {
  const raw = String(value ?? '').replace(/[^\d,.-]/g, '');
  if (!raw) return 0;
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const number = Number(normalized);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

function formatCurrency(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
}

function parseOrderDate(order) {
  const [datePart = ''] = String(order.date ?? '').split(',');
  const [day, month, year] = datePart.trim().split('/').map(Number);
  if (!day || !month || !year) return null;
  return new Date(year, month - 1, day);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function dashboardChart(userOrders, now = new Date()) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = startOfDay(now);
    date.setDate(date.getDate() - (6 - index));
    return {
      date,
      day: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      revenueCents: 0,
      orders: 0,
    };
  });
  const byKey = new Map(days.map((day) => [dayKey(day.date), day]));

  for (const order of userOrders) {
    const date = parseOrderDate(order);
    if (!date) continue;
    const bucket = byKey.get(dayKey(date));
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenueCents += parseMoneyCents(order.value);
  }

  const maxRevenue = Math.max(...days.map((day) => day.revenueCents), 0);
  return days.map((day) => ({
    day: day.day.charAt(0).toUpperCase() + day.day.slice(1),
    value: maxRevenue ? Math.max(4, Math.round((day.revenueCents / maxRevenue) * 100)) : 0,
    revenue: formatCurrency(day.revenueCents),
    orders: day.orders,
  }));
}

function dashboardOrder(order) {
  return {
    id: `#${String(order.id).slice(0, 6).toUpperCase()}`,
    customer: order.customer,
    email: order.email,
    product: order.product,
    value: formatCurrency(parseMoneyCents(order.value)),
    date: order.date,
    tracking: order.tracking,
    nfeStatus: order.nfeStatus,
    emailStatus: order.emailStatus,
  };
}

function dashboardPayload({ creditsAvailable, userOrders }) {
  const today = startOfDay(new Date());
  const todayOrders = userOrders.filter((order) => {
    const date = parseOrderDate(order);
    return date && dayKey(date) === dayKey(today);
  });
  const totalRevenueCents = userOrders.reduce((sum, order) => sum + parseMoneyCents(order.value), 0);
  const todayRevenueCents = todayOrders.reduce((sum, order) => sum + parseMoneyCents(order.value), 0);
  const chart = dashboardChart(userOrders);
  const last7DaysRevenueCents = chart.reduce((sum, day) => sum + parseMoneyCents(day.revenue), 0);
  const last7DaysOrders = chart.reduce((sum, day) => sum + day.orders, 0);

  return {
    stats: {
      creditsAvailable,
      pendingShipments: userOrders.filter((order) => !order.tracking).length,
      todayOrders: todayOrders.length,
      totalRevenue: formatCurrency(totalRevenueCents),
      todayRevenue: formatCurrency(todayRevenueCents),
      processedOrders: userOrders.length,
      last7DaysRevenue: formatCurrency(last7DaysRevenueCents),
      last7DaysOrders,
    },
    aiNotice: {
      title: 'Chat de atendimento com IA',
      description: 'Menos suporte para você: o chat já responde o lead na hora.',
    },
    chart,
    recentOrders: userOrders.slice(0, 5).map(dashboardOrder),
  };
}

function affiliatePayload(user, referrals) {
  return {
    totalReferrals: referrals.length,
    commissionRate: 20,
    programStatus: 'Ativo',
    referralLink: `https://app.rastrocode.site/cadastrar/${encodeURIComponent(user.name)}`,
    referrals,
  };
}

function extractPayload(user, payments, adjustments = []) {
  const paymentRows = payments.map((payment) => ({
    id: payment.externalId,
    description: payment.status === 'paid' ? 'Recarga via PIX' : 'Recarga via PIX (pendente)',
    credits: `+${payment.credits}`,
    date: formatWhen(payment.creditedAt || payment.createdAt),
    type: 'credit',
  }));
  const adjustmentRows = adjustments.map((adjustment) => ({
    id: adjustment.id,
    description: adjustment.note ? `Recarga manual: ${adjustment.note}` : 'Recarga manual',
    credits: `+${adjustment.credits}`,
    date: formatWhen(adjustment.createdAt),
    sortAt: adjustment.createdAt,
    type: 'credit',
  }));
  const history = user.id === SEED_USER.id ? creditRows : [];
  const timedRows = [
    ...paymentRows.map((row, index) => ({ ...row, sortAt: payments[index].creditedAt || payments[index].createdAt })),
    ...adjustmentRows,
  ].sort((a, b) => String(b.sortAt).localeCompare(String(a.sortAt)))
    .map(({ sortAt, ...row }) => row);
  const rows = [...timedRows, ...history];
  return {
    rows,
    summary: {
      totalCredits: 0,
      pendingCredits: payments.filter((payment) => payment.status !== 'paid').reduce((sum, payment) => sum + (Number(payment.credits) || 0), 0),
    },
  };
}

export class AppService {
  constructor({ gateway, store, mailer }) {
    this.gateway = gateway;
    this.store = store;
    this.mailer = mailer;
    if (process.env.NODE_ENV !== 'production') {
      this.store.ensureSeedUser({
        id: SEED_USER.id,
        name: SEED_USER.name,
        email: SEED_USER.email,
        passwordHash: hashPassword(SEED_USER.password),
      });
    }
    for (const email of adminEmailsFromEnv()) {
      this.store.setUserAdmin(email, true);
    }
  }

  isAdminUser(user) {
    return Boolean(user?.isAdmin) || adminEmailsFromEnv().includes(String(user?.email || '').toLowerCase());
  }

  isActiveUser(user) {
    return this.isAdminUser(user) || (user?.status ?? 'active') === 'active';
  }

  authAdmin(authorization) {
    const user = this.authUser(authorization);
    if (!this.isAdminUser(user)) apiError(HttpStatus.FORBIDDEN, 'forbidden', 'Acesso restrito a administradores.');
    return user;
  }

  adminListUsers(authorization, search, status) {
    this.authAdmin(authorization);
    const users = this.store.listUsersWithBalance(search, status)
      .map((user) => ({ ...user, isAdmin: this.isAdminUser(user) }));
    return { users, counts: this.store.countUsersByStatus() };
  }

  adminSetUserStatus(authorization, userId, body) {
    const admin = this.authAdmin(authorization);
    const status = String(body.status || '');
    if (!['active', 'blocked'].includes(status)) validationError('Ação inválida. Use aprovar/desbloquear ou bloquear.');
    const target = this.store.findUserById(String(userId || ''));
    if (!target) apiError(HttpStatus.NOT_FOUND, 'not_found', 'Usuário não encontrado.');
    if (target.id === admin.id) apiError(HttpStatus.BAD_REQUEST, 'self_update', 'Você não pode alterar o status da sua própria conta.');
    if (status === 'blocked' && this.isAdminUser(target)) {
      apiError(HttpStatus.BAD_REQUEST, 'admin_protected', 'Contas de administrador não podem ser bloqueadas.');
    }
    const previous = target.status;
    this.store.setUserStatus(target.id, status);
    console.log(`[admin] ${admin.email} alterou ${target.email}: ${previous} -> ${status}`);
    const [updated] = this.store.listUsersWithBalance(target.email).filter((user) => user.id === target.id);
    return { user: { ...updated, isAdmin: this.isAdminUser(updated) }, counts: this.store.countUsersByStatus() };
  }

  adminAddCredits(authorization, userId, body) {
    const admin = this.authAdmin(authorization);
    const credits = Number(body.credits);
    if (!Number.isInteger(credits) || credits < 1 || credits > MAX_ADMIN_CREDITS) {
      validationError(`Informe uma quantidade inteira de créditos entre 1 e ${MAX_ADMIN_CREDITS}.`);
    }
    const note = String(body.note || '').trim().slice(0, 140);
    const target = this.store.findUserById(String(userId || ''));
    if (!target) apiError(HttpStatus.NOT_FOUND, 'not_found', 'Usuário não encontrado.');
    const { adjustment, balance } = this.store.adminAddCredits({ userId: target.id, adminId: admin.id, credits, note });
    console.log(`[admin] ${admin.email} adicionou ${credits} créditos para ${target.email} (saldo ${balance})`);
    return { adjustment, balance, user: { ...publicUser(target), balance } };
  }

  health() {
    return { ok: true, service: 'rastrocode-backend' };
  }

  login(body) {
    const email = normalizeEmail(body.email);
    const user = this.store.findUserByEmail(email);
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      apiError(HttpStatus.UNAUTHORIZED, 'invalid_credentials', 'E-mail ou senha inválidos.');
    }
    if (!this.isActiveUser(user)) statusError(user.status);
    const token = this.store.createSession(user.id);
    return { token, user: { ...publicUser(user), isAdmin: this.isAdminUser(user) } };
  }

  register(body) {
    const email = normalizeEmail(body.email);
    const name = String(body.name || '').trim();
    const password = String(body.password || '');
    if (!email || !password || !name) validationError('Nome, e-mail e senha são obrigatórios.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) validationError('Informe um e-mail válido.');
    if (password.length < 8) validationError('A senha precisa ter pelo menos 8 caracteres.');
    if (this.store.findUserByEmail(email)) apiError(HttpStatus.CONFLICT, 'email_exists', 'Já existe uma conta com este e-mail.');

    const referrer = body.referral ? this.store.findUserByName(String(body.referral).trim()) : null;
    const isAdmin = adminEmailsFromEnv().includes(email);
    const user = this.store.insertUser({
      id: randomUUID(),
      name,
      email,
      passwordHash: hashPassword(password),
      referredBy: referrer?.id ?? null,
      status: isAdmin ? 'active' : 'pending',
    });
    if (isAdmin) this.store.setUserAdmin(email, true);
    if (user.status !== 'active' && !isAdmin) {
      return {
        pending: true,
        message: 'Cadastro recebido! Sua conta será liberada assim que um administrador aprovar o acesso.',
        user: { ...publicUser(user), isAdmin: false },
      };
    }
    const token = this.store.createSession(user.id);
    return { token, user: { ...publicUser(user), isAdmin: this.isAdminUser(user) } };
  }

  demo() {
    apiError(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Faça login para continuar.');
  }

  forgotPassword(body) {
    const email = normalizeEmail(body.email);
    const message = 'Se o e-mail estiver cadastrado, enviamos as instruções de redefinição.';
    if (!email) validationError('Informe o e-mail da conta.');
    const user = this.store.findUserByEmail(email);
    if (!user) return { message };

    const raw = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    this.store.savePasswordReset(user.id, hashApiToken(raw), expiresAt);
    const resetUrl = `${process.env.APP_URL || 'http://localhost:5174'}/redefinir-senha?token=${raw}`;
    if (this.mailer?.sendPasswordReset) {
      return this.mailer.sendPasswordReset(user.email, resetUrl).then(() => ({ message }));
    }
    if (process.env.NODE_ENV === 'production') return { message };
    return { message, devResetUrl: resetUrl };
  }

  resetPassword(body) {
    const password = String(body.password || '');
    if (password.length < 8) validationError('A senha precisa ter pelo menos 8 caracteres.');
    const userId = this.store.consumePasswordReset(hashApiToken(String(body.token || '')));
    if (!userId) apiError(HttpStatus.BAD_REQUEST, 'invalid_reset', 'Link de redefinição inválido ou expirado.');
    this.store.setPassword(userId, hashPassword(password));
    const user = this.store.findUserById(userId);
    if (!this.isActiveUser(user)) statusError(user.status);
    return { token: this.store.createSession(user.id), user: { ...publicUser(user), isAdmin: this.isAdminUser(user) } };
  }

  me(authorization) {
    const user = this.authUser(authorization);
    return { user: { ...publicUser(user), isAdmin: this.isAdminUser(user) } };
  }

  authUser(authorization) {
    const header = authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const user = this.store.getSessionUser(token);
    if (!user) apiError(HttpStatus.UNAUTHORIZED, 'unauthorized', 'Faça login para continuar.');
    if (!this.isActiveUser(user)) statusError(user.status, HttpStatus.UNAUTHORIZED);
    return user;
  }

  getCompanyForUser(user) {
    return this.store.getCompany(user.id) ?? (user.id === SEED_USER.id ? demoCompany : null);
  }

  getCreditBalance(user) {
    const balance = Number(this.store.getCreditBalance(user.id));
    return Number.isFinite(balance) ? balance : 0;
  }

  getCompany(authorization) {
    const user = this.authUser(authorization);
    return { company: this.getCompanyForUser(user) };
  }

  saveCompany(authorization, body) {
    const user = this.authUser(authorization);
    const company = Object.fromEntries(companyFields.map((field) => [field, String(body[field] ?? '').trim()]));
    if (!company.cnpj || !company.legalName) validationError('CNPJ e Razão Social são obrigatórios.');
    return { company: this.store.saveCompany(user.id, { ...company, updatedAt: new Date().toISOString() }) };
  }

  getPostageSettingsForUser(user) {
    const settings = { ...defaultPostageSettings, ...this.store.getPostageSettings(user.id) };
    if (settings.carrier === 'Corvia Logística') settings.carrier = defaultPostageSettings.carrier;
    const statusEvents = withoutInvoiceEvent(settings.statusEvents);
    if (statusEvents && statusEvents.length < 2) delete settings.statusEvents;
    else if (statusEvents) settings.statusEvents = statusEvents;
    return settings;
  }

  getCustomsTestUrl(authorization) {
    return { url: this.store.getCustomsTestUrl(this.authUser(authorization).id) };
  }

  saveCustomsTestUrl(authorization, body) {
    const user = this.authUser(authorization);
    if (body?.url === null) return { url: this.store.saveCustomsTestUrl(user.id, null) };
    const url = typeof body?.url === 'string' ? URL.parse(body.url.trim()) : null;
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048)
      validationError('Informe uma URL HTTPS válida, sem credenciais.');
    return { url: this.store.saveCustomsTestUrl(user.id, url.href) };
  }

  getPostage(authorization) {
    const user = this.authUser(authorization);
    return { postage: this.getPostageSettingsForUser(user) };
  }

  previewPostage(authorization, { postage, view, index = 0 }) {
    const user = this.authUser(authorization);
    const settings = normalizePostageSettings(postage || {}, this.getPostageSettingsForUser(user));
    const count = (settings.statusEvents || STATUS_TEMPLATES[settings.statusTemplate].events).length;
    if (!['home', 'tracking', 'taxed'].includes(view) || !Number.isInteger(index) || index < 0 || index >= count) {
      validationError('Selecione uma página e uma etapa válidas.');
    }
    return renderPostagePreview(settings, view, index);
  }

  savePostage(authorization, body) {
    const user = this.authUser(authorization);
    const settings = normalizePostageSettings(body, this.getPostageSettingsForUser(user));
    return { postage: this.store.savePostageSettings(user.id, { ...settings, updatedAt: new Date().toISOString() }) };
  }

  getWidget(authorization) {
    const user = this.authUser(authorization);
    const widget = this.store.getTrackingWidget(user.id);
    return { widget: widget || { id: null, settings: defaultWidgetSettings }, trackingUrl: trackingPageBaseUrl() };
  }

  saveWidget(authorization, body) {
    const user = this.authUser(authorization);
    const settings = {};
    for (const [key, maxLength] of Object.entries({ color: 7, title: 100, subtitle: 180, buttonText: 60, placeholder: 100 })) {
      const value = typeof body?.[key] === 'string' ? body[key].trim() : '';
      if (value.length > maxLength || (!value && key !== 'subtitle')) validationError('Preencha os campos do widget e respeite o limite de caracteres.');
      settings[key] = value;
    }
    if (!/^#[0-9a-f]{6}$/i.test(settings.color)) validationError('Escolha uma cor válida para o widget.');
    return { widget: this.store.saveTrackingWidget(user.id, settings), trackingUrl: trackingPageBaseUrl() };
  }

  getWidgetScript(id) {
    const settings = this.store.getTrackingWidgetSettings(id);
    if (!settings) apiError(HttpStatus.NOT_FOUND, 'widget_not_found', 'Widget não encontrado.');
    return trackingWidgetScript(settings);
  }

  getManualOrders(authorization) {
    const user = this.authUser(authorization);
    return { orders: this.store.listManualOrders(user.id) };
  }

  async createManualOrder(authorization, body) {
    const user = this.authUser(authorization);
    return this.createManualOrderForUser(user, body, 'tela');
  }

  async createManualOrderForUser(user, body, source, request) {
    const { customer, email, product, value, invoice } = body;
    const postage = this.getPostageSettingsForUser(user);
    if (!customer || !email || !product || !value) validationError('Cliente, e-mail, produto e valor são obrigatórios.');
    const company = this.getCompanyForUser(user);
    if (!company) validationError('Cadastre os dados da empresa na tela Nota Fiscal antes de gerar a nota.');

    const order = {
      id: randomUUID(),
      userId: user.id,
      customer,
      email,
      product,
      value,
      carrier: postage.carrier,
      shippingType: postage.shippingType,
      city: postage.city,
      state: postage.state,
      deliveryDays: postage.deliveryDays,
      processingHours: postage.processingHours,
      deliveryAttemptDays: postage.deliveryAttemptDays,
      finalResult: postage.finalResult,
      statusTemplate: postage.statusTemplate,
      statusEvents: postage.statusEvents,
      intervalMinutes: postage.intervalMinutes,
      currentStatus: 'posted',
      currentStatusLabel: 'Pedido postado',
      statusUpdatedAt: new Date().toISOString(),
      date: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
      tracking: trackingCode(),
      invoiceName: `nota-fiscal-${Date.now()}.pdf`,
      nfeStatus: 'Gerada',
      postingDelayHours: postage.postingDelayHours,
      emailStatus: 'Agendado',
      source,
    };
    const pdf = invoice?.base64 ? Buffer.from(invoice.base64, 'base64') : createInvoicePdf({ company, order });
    if (pdf.subarray(0, 5).toString() !== '%PDF-') validationError('A nota fiscal precisa ser um PDF.');
    if (pdf.length > MAX_INVOICE_BYTES) validationError('A nota fiscal deve ter no máximo 5 MB.');
    if (invoice?.name) order.invoiceName = String(invoice.name);
    if (invoice?.base64) order.nfeStatus = 'Anexada';

    const start = Date.now() + order.postingDelayHours * 3_600_000;
    const statusJobs = buildStatusJobs(order, start);
    order.currentStatus = statusJobs[0].status;
    order.currentStatusLabel = statusJobs[0].label;
    const saved = this.store.saveNewOrder(order, pdf, ORDER_CREDIT_COST, request, statusJobs);
    if (saved.existing) return replayOrder(saved.existing, request);
    if (!saved.order) insufficientCreditsError();
    if (order.postingDelayHours === 0) {
      await processStatusJobs({ store: this.store, mailer: this.mailer, orderId: order.id, limit: 1 });
      return { order: this.store.findManualOrderById(order.id) };
    }
    return { order };
  }

  getApiToken(authorization) {
    const user = this.authUser(authorization);
    return { apiToken: this.store.getApiTokenMeta(user.id) };
  }

  issueApiToken(authorization) {
    const user = this.authUser(authorization);
    const secret = `rk_${randomBytes(24).toString('base64url')}`;
    const apiToken = this.store.saveApiToken(user.id, {
      tokenHash: hashApiToken(secret),
      prefix: secret.slice(0, 11),
      createdAt: new Date().toISOString(),
    });
    return { token: secret, apiToken };
  }

  revokeApiToken(authorization) {
    const user = this.authUser(authorization);
    this.store.revokeApiToken(user.id);
    return { apiToken: null };
  }

  authApiUser(authorization) {
    const header = authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token.startsWith('rk_')) apiError(HttpStatus.UNAUTHORIZED, 'invalid_api_token', 'Token de API inválido.');
    const userId = this.store.takeApiTokenUser(hashApiToken(token));
    const user = userId ? this.store.findUserById(userId) : null;
    if (!user) apiError(HttpStatus.UNAUTHORIZED, 'invalid_api_token', 'Token de API inválido.');
    if (!this.isActiveUser(user)) statusError(user.status);
    return user;
  }

  async createPublicOrder(authorization, body, key) {
    const user = this.authApiUser(authorization);
    if (!body || typeof body !== 'object' || Array.isArray(body)) validationError('Envie um objeto JSON com os dados do envio.');
    const { customer, email, product, value, invoice } = body;
    const textFields = [customer, email, product];
    if (textFields.some((field) => typeof field !== 'string' || !field.trim())) {
      validationError('Cliente, e-mail e produto são obrigatórios.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) validationError('Informe um e-mail válido.');
    if (!['string', 'number'].includes(typeof value) || !/^(?:\d+(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(String(value).trim()) || parseMoneyCents(value) <= 0) {
      validationError('Informe um valor positivo em reais.');
    }
    if (invoice != null && (typeof invoice.base64 !== 'string' || !invoice.base64.trim() ||
      (invoice.name != null && typeof invoice.name !== 'string'))) validationError('Envie a nota fiscal em PDF codificado em base64.');
    const shipment = {
      customer: customer.trim(), email: email.trim(), product: product.trim(), value: String(value).trim(),
      invoice: invoice == null ? undefined : { base64: invoice.base64, name: invoice.name },
    };
    let request;
    if (key !== undefined) {
      if (!/^[!-~]{1,128}$/.test(key)) validationError('Use uma chave de idempotência de 1 a 128 caracteres, sem espaços.');
      request = { key, fingerprint: createHash('sha256').update(JSON.stringify(shipment)).digest('hex') };
      const existing = this.store.getOrderRequest(user.id, key);
      if (existing) return { order: publicOrder(replayOrder(existing, request).order) };
    }
    const { order } = await this.createManualOrderForUser(user, shipment, 'api', request);
    return { order: publicOrder(order) };
  }

  getPublicOrder(authorization, id) {
    const user = this.authApiUser(authorization);
    const order = this.store.getManualOrder(user.id, id);
    if (!order) apiError(HttpStatus.NOT_FOUND, 'not_found', 'Pedido não encontrado.');
    return { order: publicOrder(order) };
  }

  getManualOrderInvoice(authorization, id, res) {
    const user = this.authUser(authorization);
    return this.sendInvoice(user, id, res);
  }

  getPublicOrderInvoice(authorization, id, res) {
    const user = this.authApiUser(authorization);
    return this.sendInvoice(user, id, res);
  }

  sendInvoice(user, id, res) {
    const order = this.store.getManualOrder(user.id, id);
    if (!order) apiError(HttpStatus.NOT_FOUND, 'not_found', 'Pedido não encontrado.');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(order.invoiceName)}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(readFileSync(this.store.invoicePath(order.id)));
  }

  dashboard(authorization) {
    const user = this.authUser(authorization);
    const userOrders = this.store.listManualOrders(user.id);
    return dashboardPayload({ creditsAvailable: this.getCreditBalance(user), userOrders });
  }

  affiliate(authorization) {
    const user = this.authUser(authorization);
    return affiliatePayload(user, this.store.listReferrals(user.id));
  }

  rechargePackages(authorization) {
    this.authUser(authorization);
    return { packages: rechargePackages, gateway: { provider: 'pluggou', label: 'Pluggou', methods: ['pix'] } };
  }

  extract(authorization) {
    const user = this.authUser(authorization);
    const payload = extractPayload(user, this.store.listPixPayments(user.id), this.store.listCreditAdjustments(user.id));
    payload.summary.totalCredits = this.getCreditBalance(user);
    return payload;
  }

  async createPix(authorization, body) {
    const user = this.authUser(authorization);
    const selected = rechargePackages.find((item) => item.id === body.packageId) ?? rechargePackages[0];
    const payment = await this.gateway.createPix(pluggouGateway, {
      amount: selected.amountCents,
      description: selected.title,
      reference: `recharge-${selected.id}`,
      customer: {
        name: body.customer?.name ?? 'Cliente RastroCode',
        email: body.customer?.email ?? 'cliente@example.com',
        document: body.customer?.document ?? '480.015.828-17',
        phone: body.customer?.phone ?? '(18) 99999-9999',
      },
    });
    this.store.savePixPayment({
      externalId: payment.externalId,
      userId: user.id,
      packageId: selected.id,
      credits: selected.credits,
      status: payment.status,
      creditedAt: null,
      providerPayload: payment,
      createdAt: new Date().toISOString(),
    });
    return { package: selected, payment };
  }

  getPixStatus(authorization, externalId) {
    const user = this.authUser(authorization);
    const payment = this.store.getPixPayment(String(externalId));
    if (!payment || payment.userId !== user.id) apiError(HttpStatus.NOT_FOUND, 'payment_not_found', 'Pagamento não encontrado.');
    return { externalId: payment.externalId, status: payment.status, credits: payment.credits, balance: this.getCreditBalance(user) };
  }

  pluggouWebhook(webhookCode, body) {
    if (webhookCode !== pluggouGateway.webhookSecret) {
      throw new HttpException({ error: 'invalid_webhook_code' }, HttpStatus.UNAUTHORIZED);
    }
    const externalId = body?.transaction?.id ?? body?.data?.id ?? body?.id ?? null;
    const status = body?.transaction?.status ?? body?.data?.status ?? body?.status ?? 'paid';
    let payment = externalId ? this.store.getPixPayment(String(externalId)) : null;

    if (!payment && externalId && body.packageId) {
      const selected = rechargePackages.find((item) => item.id === body.packageId) ?? rechargePackages[0];
      payment = this.store.savePixPayment({
        externalId: String(externalId),
        userId: body.userId ?? SEED_USER.id,
        packageId: selected.id,
        credits: selected.credits,
        status: 'pending',
        creditedAt: null,
        providerPayload: body,
        createdAt: new Date().toISOString(),
      });
    }

    const paid = ['paid', 'PAID', 'completed', 'COMPLETED', 'approved', 'APPROVED'].includes(status);
    const creditResult = paid && externalId ? this.store.markPixPaymentPaid(String(externalId), body) : null;

    return {
      success: true,
      externalId,
      status,
      credited: Boolean(creditResult?.credited),
      creditsAdded: creditResult?.credited ? creditResult.payment.credits : 0,
      balance: creditResult?.balance ?? (payment ? this.store.getCreditBalance(payment.userId) : null),
      paymentFound: Boolean(payment),
    };
  }
}
