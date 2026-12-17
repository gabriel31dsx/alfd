import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { json, static as serveStatic, urlencoded } from 'express';
import { trackingAssetsPath, renderTrackingPage } from './tracking-page.mjs';
import { resolve } from 'node:path';
import { PluggouGateway } from './pluggou-gateway.mjs';
import { createMailer } from './mailer.mjs';
import { createStore } from './store.mjs';
import { TRACKING_CARRIERS } from './tracking-carriers.mjs';

import { createAppModule } from './src/app.module.mjs';

const MAX_BODY_BYTES = '10mb';
const trackingRoutes = Object.values(TRACKING_CARRIERS).map(({ path }) => path.slice(0, -1));
const dedicatedTrackingCarriers = new Map([
  ['rodopaexpress.com', 'RodoIpa Transportes'],
  ['javloglogistics.com', 'Javlog'],
]);

export async function createApp({
  gateway = new PluggouGateway(),
  store = createStore(process.env.DATA_DIR || resolve(process.cwd(), 'server/data')),
  mailer = createMailer(),
} = {}) {
  const app = await NestFactory.create(createAppModule({ gateway, store, mailer }), {
    bodyParser: false,
    logger: false,
  });

  app.use(json({ limit: MAX_BODY_BYTES }));
  app.use(urlencoded({ limit: MAX_BODY_BYTES, extended: true }));
  app.use(trackingRoutes, (req, res, next) => {
    if (req.method !== 'GET' || !['/', ''].includes(req.path)) return next();
    const tracking = String(req.query.codigo || '').trim().toUpperCase();
    const matchingOrder = tracking ? store.findManualOrderByTracking(tracking) : null;
    const dedicatedCarrier = dedicatedTrackingCarriers.get(req.hostname);
    const order = dedicatedCarrier && matchingOrder?.carrier !== dedicatedCarrier
      ? null
      : matchingOrder;
    const jobs = order ? store.listOrderStatusJobs(order.id) : [];
    const testUrl = order?.currentStatus === 'customs_hold' && order.finalResult === 'retido_alfandega'
      ? store.getCustomsTestUrl(order.userId) : null;
    res.type('html').send(renderTrackingPage(req.baseUrl, tracking, order, jobs, undefined, testUrl));
  });
  app.use('/rastreamento', serveStatic(trackingAssetsPath));
  app.enableCors({
    origin: '*',
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Webhook-Code'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  await app.init();

  const server = app.getHttpServer();
  server.store = store;
  server.mailer = mailer;
  const closeServer = server.close.bind(server);
  let closing = false;
  server.close = (callback) => {
    if (closing) {
      if (callback) process.nextTick(() => callback());
      return server;
    }
    closing = true;
    closeServer((error) => {
      Promise.resolve(app.close()).finally(() => {
        try { store.close?.(); } catch { /* o banco já foi fechado */ }
        if (callback) callback(error);
      });
    });
    server.closeAllConnections?.();
    return server;
  };
  return server;
}
