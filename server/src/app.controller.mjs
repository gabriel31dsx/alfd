import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { AppService } from './app.service.mjs';

export class AppController {
  constructor(service) {
    this.service = service;
  }

  health() {
    return this.service.health();
  }

  login(body = {}) {
    return this.service.login(body);
  }

  register(body = {}) {
    return this.service.register(body);
  }

  demo() {
    return this.service.demo();
  }

  forgotPassword(body = {}) {
    return this.service.forgotPassword(body);
  }

  resetPassword(body = {}) {
    return this.service.resetPassword(body);
  }

  me(authorization) {
    return this.service.me(authorization);
  }

  getCompany(authorization) {
    return this.service.getCompany(authorization);
  }

  saveCompany(authorization, body = {}) {
    return this.service.saveCompany(authorization, body);
  }

  getCustomsTestUrl(authorization) {
    return this.service.getCustomsTestUrl(authorization);
  }



  getPostage(authorization) {
    return this.service.getPostage(authorization);
  }

  previewPostage(authorization, body = {}) {
    return this.service.previewPostage(authorization, body);
  }

  saveCustomsTestUrl(authorization, body = {}) {
    return this.service.saveCustomsTestUrl(authorization, body);
  }

  savePostage(authorization, body = {}) {
    return this.service.savePostage(authorization, body);
  }

  getWidget(authorization) {
    return this.service.getWidget(authorization);
  }

  saveWidget(authorization, body) {
    return this.service.saveWidget(authorization, body);
  }

  getWidgetScript(id) {
    return this.service.getWidgetScript(id);
  }

  getManualOrders(authorization) {
    return this.service.getManualOrders(authorization);
  }

  createManualOrder(authorization, body = {}) {
    return this.service.createManualOrder(authorization, body);
  }

  getManualOrderInvoice(authorization, id, res) {
    return this.service.getManualOrderInvoice(authorization, id, res);
  }

  getApiToken(authorization) {
    return this.service.getApiToken(authorization);
  }

  issueApiToken(authorization) {
    return this.service.issueApiToken(authorization);
  }

  revokeApiToken(authorization) {
    return this.service.revokeApiToken(authorization);
  }

  createPublicOrder(authorization, body = {}, key) {
    return this.service.createPublicOrder(authorization, body, key);
  }

  getPublicOrder(authorization, id) {
    return this.service.getPublicOrder(authorization, id);
  }

  getPublicOrderInvoice(authorization, id, res) {
    return this.service.getPublicOrderInvoice(authorization, id, res);
  }

  dashboard(authorization) {
    return this.service.dashboard(authorization);
  }

  affiliate(authorization) {
    return this.service.affiliate(authorization);
  }

  rechargePackages(authorization) {
    return this.service.rechargePackages(authorization);
  }

  extract(authorization) {
    return this.service.extract(authorization);
  }

  adminListUsers(authorization, search, status) {
    return this.service.adminListUsers(authorization, search, status);
  }

  adminSetUserStatus(authorization, id, body = {}) {
    return this.service.adminSetUserStatus(authorization, id, body);
  }

  adminAddCredits(authorization, id, body = {}) {
    return this.service.adminAddCredits(authorization, id, body);
  }

  createPix(authorization, body = {}) {
    return this.service.createPix(authorization, body);
  }

  getPixStatus(authorization, id) {
    return this.service.getPixStatus(authorization, id);
  }

  pluggouWebhook(webhookCode, body = {}) {
    return this.service.pluggouWebhook(webhookCode, body);
  }
}

Reflect.defineMetadata('design:paramtypes', [AppService], AppController);

Controller('api')(AppController);

Get('health')(AppController.prototype, 'health', Object.getOwnPropertyDescriptor(AppController.prototype, 'health'));

Post('auth/login')(AppController.prototype, 'login', Object.getOwnPropertyDescriptor(AppController.prototype, 'login'));
HttpCode(200)(AppController.prototype, 'login', Object.getOwnPropertyDescriptor(AppController.prototype, 'login'));
Body()(AppController.prototype, 'login', 0);

Post('auth/register')(AppController.prototype, 'register', Object.getOwnPropertyDescriptor(AppController.prototype, 'register'));
Body()(AppController.prototype, 'register', 0);

Post('auth/demo')(AppController.prototype, 'demo', Object.getOwnPropertyDescriptor(AppController.prototype, 'demo'));

Post('auth/forgot-password')(AppController.prototype, 'forgotPassword', Object.getOwnPropertyDescriptor(AppController.prototype, 'forgotPassword'));
HttpCode(200)(AppController.prototype, 'forgotPassword', Object.getOwnPropertyDescriptor(AppController.prototype, 'forgotPassword'));
Body()(AppController.prototype, 'forgotPassword', 0);

Post('auth/reset-password')(AppController.prototype, 'resetPassword', Object.getOwnPropertyDescriptor(AppController.prototype, 'resetPassword'));
HttpCode(200)(AppController.prototype, 'resetPassword', Object.getOwnPropertyDescriptor(AppController.prototype, 'resetPassword'));
Body()(AppController.prototype, 'resetPassword', 0);

Get('me')(AppController.prototype, 'me', Object.getOwnPropertyDescriptor(AppController.prototype, 'me'));
Headers('authorization')(AppController.prototype, 'me', 0);

Get('company')(AppController.prototype, 'getCompany', Object.getOwnPropertyDescriptor(AppController.prototype, 'getCompany'));
Headers('authorization')(AppController.prototype, 'getCompany', 0);

Put('company')(AppController.prototype, 'saveCompany', Object.getOwnPropertyDescriptor(AppController.prototype, 'saveCompany'));
Headers('authorization')(AppController.prototype, 'saveCompany', 0);
Body()(AppController.prototype, 'saveCompany', 1);

Get('taxacao')(AppController.prototype, 'getCustomsTestUrl', Object.getOwnPropertyDescriptor(AppController.prototype, 'getCustomsTestUrl'));
Headers('authorization')(AppController.prototype, 'getCustomsTestUrl', 0);



Get('postage')(AppController.prototype, 'getPostage', Object.getOwnPropertyDescriptor(AppController.prototype, 'getPostage'));
Headers('authorization')(AppController.prototype, 'getPostage', 0);

Post('postage/preview')(AppController.prototype, 'previewPostage', Object.getOwnPropertyDescriptor(AppController.prototype, 'previewPostage'));
HttpCode(200)(AppController.prototype, 'previewPostage', Object.getOwnPropertyDescriptor(AppController.prototype, 'previewPostage'));
Headers('authorization')(AppController.prototype, 'previewPostage', 0);
Body()(AppController.prototype, 'previewPostage', 1);

Put('taxacao')(AppController.prototype, 'saveCustomsTestUrl', Object.getOwnPropertyDescriptor(AppController.prototype, 'saveCustomsTestUrl'));
Headers('authorization')(AppController.prototype, 'saveCustomsTestUrl', 0);
Body()(AppController.prototype, 'saveCustomsTestUrl', 1);

Put('postage')(AppController.prototype, 'savePostage', Object.getOwnPropertyDescriptor(AppController.prototype, 'savePostage'));
Headers('authorization')(AppController.prototype, 'savePostage', 0);
Body()(AppController.prototype, 'savePostage', 1);

Get('widget')(AppController.prototype, 'getWidget', Object.getOwnPropertyDescriptor(AppController.prototype, 'getWidget'));
Headers('authorization')(AppController.prototype, 'getWidget', 0);

Put('widget')(AppController.prototype, 'saveWidget', Object.getOwnPropertyDescriptor(AppController.prototype, 'saveWidget'));
Headers('authorization')(AppController.prototype, 'saveWidget', 0);
Body()(AppController.prototype, 'saveWidget', 1);

Get('widget/:id/script.js')(AppController.prototype, 'getWidgetScript', Object.getOwnPropertyDescriptor(AppController.prototype, 'getWidgetScript'));
Header('Content-Type', 'application/javascript; charset=utf-8')(AppController.prototype, 'getWidgetScript', Object.getOwnPropertyDescriptor(AppController.prototype, 'getWidgetScript'));
Header('Cache-Control', 'no-cache')(AppController.prototype, 'getWidgetScript', Object.getOwnPropertyDescriptor(AppController.prototype, 'getWidgetScript'));
Param('id')(AppController.prototype, 'getWidgetScript', 0);

Get('manual-orders')(AppController.prototype, 'getManualOrders', Object.getOwnPropertyDescriptor(AppController.prototype, 'getManualOrders'));
Headers('authorization')(AppController.prototype, 'getManualOrders', 0);

Post('manual-orders')(AppController.prototype, 'createManualOrder', Object.getOwnPropertyDescriptor(AppController.prototype, 'createManualOrder'));
Headers('authorization')(AppController.prototype, 'createManualOrder', 0);
Body()(AppController.prototype, 'createManualOrder', 1);

Get('manual-orders/:id/invoice')(AppController.prototype, 'getManualOrderInvoice', Object.getOwnPropertyDescriptor(AppController.prototype, 'getManualOrderInvoice'));
Headers('authorization')(AppController.prototype, 'getManualOrderInvoice', 0);
Param('id')(AppController.prototype, 'getManualOrderInvoice', 1);
Res()(AppController.prototype, 'getManualOrderInvoice', 2);

Get('api-tokens')(AppController.prototype, 'getApiToken', Object.getOwnPropertyDescriptor(AppController.prototype, 'getApiToken'));
Headers('authorization')(AppController.prototype, 'getApiToken', 0);

Post('api-tokens')(AppController.prototype, 'issueApiToken', Object.getOwnPropertyDescriptor(AppController.prototype, 'issueApiToken'));
Headers('authorization')(AppController.prototype, 'issueApiToken', 0);

Delete('api-tokens')(AppController.prototype, 'revokeApiToken', Object.getOwnPropertyDescriptor(AppController.prototype, 'revokeApiToken'));
Headers('authorization')(AppController.prototype, 'revokeApiToken', 0);

Post('v1/orders')(AppController.prototype, 'createPublicOrder', Object.getOwnPropertyDescriptor(AppController.prototype, 'createPublicOrder'));
Headers('authorization')(AppController.prototype, 'createPublicOrder', 0);
Body()(AppController.prototype, 'createPublicOrder', 1);
Headers('idempotency-key')(AppController.prototype, 'createPublicOrder', 2);

Get('v1/orders/:id')(AppController.prototype, 'getPublicOrder', Object.getOwnPropertyDescriptor(AppController.prototype, 'getPublicOrder'));
Headers('authorization')(AppController.prototype, 'getPublicOrder', 0);
Param('id')(AppController.prototype, 'getPublicOrder', 1);

Get('v1/orders/:id/invoice')(AppController.prototype, 'getPublicOrderInvoice', Object.getOwnPropertyDescriptor(AppController.prototype, 'getPublicOrderInvoice'));
Headers('authorization')(AppController.prototype, 'getPublicOrderInvoice', 0);
Param('id')(AppController.prototype, 'getPublicOrderInvoice', 1);
Res()(AppController.prototype, 'getPublicOrderInvoice', 2);

Get('dashboard')(AppController.prototype, 'dashboard', Object.getOwnPropertyDescriptor(AppController.prototype, 'dashboard'));
Headers('authorization')(AppController.prototype, 'dashboard', 0);

Get('affiliate')(AppController.prototype, 'affiliate', Object.getOwnPropertyDescriptor(AppController.prototype, 'affiliate'));
Headers('authorization')(AppController.prototype, 'affiliate', 0);

Get('recharge/packages')(AppController.prototype, 'rechargePackages', Object.getOwnPropertyDescriptor(AppController.prototype, 'rechargePackages'));
Headers('authorization')(AppController.prototype, 'rechargePackages', 0);

Get('extract')(AppController.prototype, 'extract', Object.getOwnPropertyDescriptor(AppController.prototype, 'extract'));
Headers('authorization')(AppController.prototype, 'extract', 0);

Get('admin/users')(AppController.prototype, 'adminListUsers', Object.getOwnPropertyDescriptor(AppController.prototype, 'adminListUsers'));
Headers('authorization')(AppController.prototype, 'adminListUsers', 0);
Query('search')(AppController.prototype, 'adminListUsers', 1);
Query('status')(AppController.prototype, 'adminListUsers', 2);

Put('admin/users/:id/status')(AppController.prototype, 'adminSetUserStatus', Object.getOwnPropertyDescriptor(AppController.prototype, 'adminSetUserStatus'));
Headers('authorization')(AppController.prototype, 'adminSetUserStatus', 0);
Param('id')(AppController.prototype, 'adminSetUserStatus', 1);
Body()(AppController.prototype, 'adminSetUserStatus', 2);

Post('admin/users/:id/credits')(AppController.prototype, 'adminAddCredits', Object.getOwnPropertyDescriptor(AppController.prototype, 'adminAddCredits'));
Headers('authorization')(AppController.prototype, 'adminAddCredits', 0);
Param('id')(AppController.prototype, 'adminAddCredits', 1);
Body()(AppController.prototype, 'adminAddCredits', 2);

Post('payments/pluggou/pix')(AppController.prototype, 'createPix', Object.getOwnPropertyDescriptor(AppController.prototype, 'createPix'));
Headers('authorization')(AppController.prototype, 'createPix', 0);
Body()(AppController.prototype, 'createPix', 1);

Get('payments/pluggou/pix/:id')(AppController.prototype, 'getPixStatus', Object.getOwnPropertyDescriptor(AppController.prototype, 'getPixStatus'));
Headers('authorization')(AppController.prototype, 'getPixStatus', 0);
Param('id')(AppController.prototype, 'getPixStatus', 1);

Post('webhooks/pluggou')(AppController.prototype, 'pluggouWebhook', Object.getOwnPropertyDescriptor(AppController.prototype, 'pluggouWebhook'));
HttpCode(200)(AppController.prototype, 'pluggouWebhook', Object.getOwnPropertyDescriptor(AppController.prototype, 'pluggouWebhook'));
Headers('x-webhook-code')(AppController.prototype, 'pluggouWebhook', 0);
Body()(AppController.prototype, 'pluggouWebhook', 1);
