import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function parseJson(value, fallback = null) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function legacyDbPath(dir) {
  return join(dir, 'db.json');
}

function sqliteDbPath(dir) {
  return join(dir, 'app.sqlite');
}

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      user_id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS postage_settings (
      user_id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customs_test_urls (
      user_id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tracking_widgets (
      user_id TEXT PRIMARY KEY,
      id TEXT NOT NULL UNIQUE,
      data_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS manual_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      inserted_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_status_jobs (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES manual_orders(id),
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      status TEXT NOT NULL,
      label TEXT NOT NULL,
      due_at TEXT NOT NULL,
      sent_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      locked_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(order_id, status)
    );

    CREATE INDEX IF NOT EXISTS idx_order_status_jobs_due
      ON order_status_jobs (due_at, sent_at, locked_at);

    CREATE INDEX IF NOT EXISTS idx_manual_orders_user_inserted
      ON manual_orders (user_id, inserted_at DESC);

    CREATE TABLE IF NOT EXISTS order_requests (
      user_id TEXT NOT NULL,
      request_key TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      order_id TEXT NOT NULL REFERENCES manual_orders(id),
      PRIMARY KEY (user_id, request_key)
    );

    CREATE TABLE IF NOT EXISTS credit_balances (
      user_id TEXT PRIMARY KEY,
      balance INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pix_payments (
      external_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      package_id TEXT NOT NULL,
      credits INTEGER NOT NULL,
      status TEXT NOT NULL,
      credited_at TEXT,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pix_payments_user_created
      ON pix_payments (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS api_tokens (
      user_id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      prefix TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      referred_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_adjustments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      admin_id TEXT NOT NULL,
      credits INTEGER NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_credit_adjustments_user_created
      ON credit_adjustments (user_id, created_at DESC);
  `);

  const userColumns = db.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
  if (!userColumns.includes('is_admin')) {
    db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColumns.includes('status')) {
    // Contas que já existiam continuam ativas; novos cadastros entram como 'pending'.
    db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
  }
  if (!userColumns.includes('status_updated_at')) {
    db.exec('ALTER TABLE users ADD COLUMN status_updated_at TEXT');
  }
}

export const USER_STATUSES = ['pending', 'active', 'blocked'];

function withAdminFlag(row) {
  if (!row) return null;
  return { ...row, isAdmin: Boolean(row.isAdmin) };
}

function tableCount(db, table) {
  return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
}

function migrateLegacyJson(db, dir) {
  const file = legacyDbPath(dir);
  if (!existsSync(file)) return;
  if (tableCount(db, 'companies') || tableCount(db, 'manual_orders') || tableCount(db, 'credit_balances') || tableCount(db, 'pix_payments')) return;

  const legacy = parseJson(readFileSync(file, 'utf8'), {});
  const now = new Date().toISOString();

  const insertCompany = db.prepare('INSERT INTO companies (user_id, data_json, updated_at) VALUES (?, ?, ?)');
  for (const [userId, company] of Object.entries(legacy.companies ?? {})) {
    insertCompany.run(userId, JSON.stringify(company), company.updatedAt ?? now);
  }

  const insertOrder = db.prepare('INSERT INTO manual_orders (id, user_id, data_json, inserted_at) VALUES (?, ?, ?, ?)');
  const base = Date.now();
  for (const [index, order] of (legacy.manualOrders ?? []).entries()) {
    insertOrder.run(order.id, order.userId, JSON.stringify(order), base - index);
  }

  const insertBalance = db.prepare('INSERT INTO credit_balances (user_id, balance, updated_at) VALUES (?, ?, ?)');
  for (const [userId, balance] of Object.entries(legacy.creditBalances ?? {})) {
    insertBalance.run(userId, Number(balance) || 0, now);
  }
}

export function createStore(dir) {
  mkdirSync(join(dir, 'invoices'), { recursive: true });
  const db = new DatabaseSync(sqliteDbPath(dir));
  ensureSchema(db);
  migrateLegacyJson(db, dir);

  return {
    close: () => db.close(),

    getCompany(userId) {
      const row = db.prepare('SELECT data_json FROM companies WHERE user_id = ?').get(userId);
      return parseJson(row?.data_json, null);
    },

    saveCompany(userId, company) {
      const updatedAt = company.updatedAt ?? new Date().toISOString();
      db.prepare(`
        INSERT INTO companies (user_id, data_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
      `).run(userId, JSON.stringify({ ...company, updatedAt }), updatedAt);
      return this.getCompany(userId);
    },

    getCustomsTestUrl(userId) {
      return db.prepare('SELECT url FROM customs_test_urls WHERE user_id = ?').get(userId)?.url ?? null;
    },

    saveCustomsTestUrl(userId, url) {
      if (url === null) {
        db.prepare('DELETE FROM customs_test_urls WHERE user_id = ?').run(userId);
        return null;
      }
      db.prepare(`
        INSERT INTO customs_test_urls (user_id, url, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET url=excluded.url, updated_at=excluded.updated_at
      `).run(userId, url, new Date().toISOString());
      return url;
    },

    getPostageSettings(userId) {
      const row = db.prepare('SELECT data_json FROM postage_settings WHERE user_id = ?').get(userId);
      return parseJson(row?.data_json, null);
    },

    savePostageSettings(userId, settings) {
      const updatedAt = settings.updatedAt ?? new Date().toISOString();
      db.prepare(`
        INSERT INTO postage_settings (user_id, data_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
      `).run(userId, JSON.stringify({ ...settings, updatedAt }), updatedAt);
      return this.getPostageSettings(userId);
    },

    getTrackingWidget(userId) {
      const row = db.prepare('SELECT id, data_json FROM tracking_widgets WHERE user_id = ?').get(userId);
      return row ? { id: row.id, settings: parseJson(row.data_json) } : null;
    },

    getTrackingWidgetSettings(id) {
      const row = db.prepare('SELECT data_json FROM tracking_widgets WHERE id = ?').get(id);
      return parseJson(row?.data_json);
    },

    saveTrackingWidget(userId, settings) {
      db.prepare(`
        INSERT INTO tracking_widgets (user_id, id, data_json) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json
      `).run(userId, randomUUID(), JSON.stringify(settings));
      return this.getTrackingWidget(userId);
    },

    getCreditBalance(userId) {
      const row = db.prepare('SELECT balance FROM credit_balances WHERE user_id = ?').get(userId);
      return Number(row?.balance ?? 0);
    },

    setCreditBalance(userId, balance) {
      const updatedAt = new Date().toISOString();
      db.prepare(`
        INSERT INTO credit_balances (user_id, balance, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET balance = excluded.balance, updated_at = excluded.updated_at
      `).run(userId, Number(balance) || 0, updatedAt);
      return this.getCreditBalance(userId);
    },

    addCredits(userId, credits) {
      const next = this.getCreditBalance(userId) + (Number(credits) || 0);
      return this.setCreditBalance(userId, next);
    },

    debitCredits(userId, credits) {
      const amount = Math.max(0, Number(credits) || 0);
      if (!amount) return this.getCreditBalance(userId);
      const updatedAt = new Date().toISOString();
      const result = db.prepare(`
        UPDATE credit_balances
        SET balance = balance - ?, updated_at = ?
        WHERE user_id = ? AND balance >= ?
      `).run(amount, updatedAt, userId, amount);
      return result.changes ? this.getCreditBalance(userId) : null;
    },

    savePixPayment(payment) {
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO pix_payments (external_id, user_id, package_id, credits, status, credited_at, data_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(external_id) DO UPDATE SET
          user_id = excluded.user_id,
          package_id = excluded.package_id,
          credits = excluded.credits,
          status = excluded.status,
          credited_at = COALESCE(pix_payments.credited_at, excluded.credited_at),
          data_json = excluded.data_json,
          updated_at = excluded.updated_at
      `).run(
        payment.externalId,
        payment.userId,
        payment.packageId,
        Number(payment.credits) || 0,
        payment.status,
        payment.creditedAt ?? null,
        JSON.stringify(payment),
        payment.createdAt ?? now,
        now,
      );
      return this.getPixPayment(payment.externalId);
    },

    getPixPayment(externalId) {
      const row = db.prepare('SELECT data_json FROM pix_payments WHERE external_id = ?').get(externalId);
      return parseJson(row?.data_json, null);
    },

    markPixPaymentPaid(externalId, payload = {}) {
      const payment = this.getPixPayment(externalId);
      if (!payment) return null;
      if (payment.status === 'paid' && payment.creditedAt) return { payment, credited: false, balance: this.getCreditBalance(payment.userId) };

      const creditedAt = new Date().toISOString();
      const updated = {
        ...payment,
        status: 'paid',
        creditedAt,
        providerPayload: payload,
      };
      const balance = this.addCredits(payment.userId, payment.credits);
      this.savePixPayment(updated);
      return { payment: updated, credited: true, balance };
    },

    listManualOrders(userId) {
      return db.prepare('SELECT data_json FROM manual_orders WHERE user_id = ? ORDER BY inserted_at DESC').all(userId).map((row) => parseJson(row.data_json));
    },

    getOrderRequest(userId, key) {
      const request = db.prepare('SELECT fingerprint, order_id FROM order_requests WHERE user_id = ? AND request_key = ?').get(userId, key);
      return request && { fingerprint: request.fingerprint, order: this.getManualOrder(userId, request.order_id) };
    },

    saveNewOrder(order, pdf, cost, request, statusJobs) {
      const invoicePath = this.invoicePath(order.id);
      const persist = () => {
        const existing = request && this.getOrderRequest(order.userId, request.key);
        if (existing) return { existing };
        if (this.debitCredits(order.userId, cost) === null) return {};
        db.prepare('INSERT INTO manual_orders (id, user_id, data_json, inserted_at) VALUES (?, ?, ?, ?)')
          .run(order.id, order.userId, JSON.stringify(order), Date.now());
        if (request) {
          db.prepare('INSERT INTO order_requests (user_id, request_key, fingerprint, order_id) VALUES (?, ?, ?, ?)')
            .run(order.userId, request.key, request.fingerprint, order.id);
        }
        this.scheduleOrderStatusJobs(order, statusJobs);
        writeFileSync(invoicePath, pdf);
        return { order };
      };
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = persist();
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        rmSync(invoicePath, { force: true });
        throw error;
      }
    },

    updateManualOrder(order) {
      db.prepare('UPDATE manual_orders SET data_json = ? WHERE user_id = ? AND id = ?')
        .run(JSON.stringify(order), order.userId, order.id);
      return this.getManualOrder(order.userId, order.id);
    },

    scheduleOrderStatusJobs(order, jobs) {
      const insert = db.prepare(`
        INSERT INTO order_status_jobs
          (id, order_id, user_id, email, status, label, due_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(order_id, status) DO NOTHING
      `);
      const now = new Date().toISOString();
      for (const job of jobs) {
        insert.run(randomUUID(), order.id, order.userId, order.email, job.status, job.label, job.dueAt, now);
      }
      return this.listOrderStatusJobs(order.id);
    },

    listOrderStatusJobs(orderId) {
      return db.prepare(`
        SELECT id, order_id AS orderId, user_id AS userId, email, status, label,
               due_at AS dueAt, sent_at AS sentAt, attempts, last_error AS lastError,
               locked_at AS lockedAt, created_at AS createdAt
        FROM order_status_jobs WHERE order_id = ? ORDER BY due_at ASC
      `).all(orderId);
    },

    claimDueOrderStatusJobs(limit = 25, now = new Date(), orderId = null) {
      const nowIso = now.toISOString();
      const staleIso = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
      const rows = db.prepare(`
        SELECT id, order_id AS orderId, user_id AS userId, email, status, label,
               due_at AS dueAt, sent_at AS sentAt, attempts, last_error AS lastError,
               locked_at AS lockedAt, created_at AS createdAt
        FROM order_status_jobs
        WHERE sent_at IS NULL AND due_at <= ?
          AND (? IS NULL OR order_id = ?)
          AND (locked_at IS NULL OR locked_at < ?)
          AND NOT EXISTS (
            SELECT 1 FROM order_status_jobs earlier
            WHERE earlier.order_id = order_status_jobs.order_id
              AND earlier.sent_at IS NULL AND earlier.due_at < order_status_jobs.due_at
          )
        ORDER BY due_at ASC LIMIT ?
      `).all(nowIso, orderId, orderId, staleIso, limit);
      const claim = db.prepare('UPDATE order_status_jobs SET locked_at = ?, attempts = attempts + 1 WHERE id = ? AND sent_at IS NULL');
      return rows.filter((row) => claim.run(nowIso, row.id).changes === 1).map((row) => ({ ...row, attempts: row.attempts + 1 }));
    },

    completeOrderStatusJob(jobId) {
      db.prepare('UPDATE order_status_jobs SET sent_at = ?, locked_at = NULL, last_error = NULL WHERE id = ?')
        .run(new Date().toISOString(), jobId);
    },

    failOrderStatusJob(jobId, error) {
      db.prepare('UPDATE order_status_jobs SET locked_at = NULL, last_error = ? WHERE id = ?')
        .run(String(error?.message || error).slice(0, 500), jobId);
    },

    getManualOrder(userId, orderId) {
      const row = db.prepare('SELECT data_json FROM manual_orders WHERE user_id = ? AND id = ?').get(userId, orderId);
      return parseJson(row?.data_json, null);
    },

    findManualOrderById(orderId) {
      const row = db.prepare('SELECT data_json FROM manual_orders WHERE id = ? LIMIT 1').get(orderId);
      return parseJson(row?.data_json, null);
    },

    findManualOrderByTracking(tracking) {
      const row = db.prepare("SELECT data_json FROM manual_orders WHERE json_extract(data_json, '$.tracking') = ? LIMIT 1")
        .get(String(tracking || '').trim());
      return parseJson(row?.data_json, null);
    },

    markOrderStatusJobSent(orderId, status) {
      db.prepare('UPDATE order_status_jobs SET sent_at = ?, locked_at = NULL, last_error = NULL WHERE order_id = ? AND status = ? AND sent_at IS NULL')
        .run(new Date().toISOString(), orderId, status);
    },

    invoicePath: (orderId) => join(dir, 'invoices', `${orderId}.pdf`),

    saveApiToken(userId, { tokenHash, prefix, createdAt }) {
      db.prepare(`
        INSERT INTO api_tokens (user_id, token_hash, prefix, created_at, last_used_at)
        VALUES (?, ?, ?, ?, NULL)
        ON CONFLICT(user_id) DO UPDATE SET
          token_hash = excluded.token_hash,
          prefix = excluded.prefix,
          created_at = excluded.created_at,
          last_used_at = NULL
      `).run(userId, tokenHash, prefix, createdAt);
      return this.getApiTokenMeta(userId);
    },

    getApiTokenMeta(userId) {
      const row = db.prepare('SELECT prefix, created_at, last_used_at FROM api_tokens WHERE user_id = ?').get(userId);
      if (!row) return null;
      return { prefix: row.prefix, createdAt: row.created_at, lastUsedAt: row.last_used_at };
    },

    revokeApiToken(userId) {
      db.prepare('DELETE FROM api_tokens WHERE user_id = ?').run(userId);
    },

    takeApiTokenUser(tokenHash) {
      const row = db.prepare('SELECT user_id FROM api_tokens WHERE token_hash = ?').get(tokenHash);
      if (!row) return null;
      const lastUsedAt = new Date().toISOString();
      db.prepare('UPDATE api_tokens SET last_used_at = ? WHERE user_id = ?').run(lastUsedAt, row.user_id);
      return row.user_id;
    },

    ensureSeedUser({ id, name, email, passwordHash }) {
      const existing = this.findUserByEmail(email);
      if (existing) return existing;
      return this.insertUser({ id, name, email, passwordHash, referredBy: null, status: 'active' });
    },

    findUserByEmail(email) {
      const row = db.prepare(`
        SELECT id, name, email, password_hash AS passwordHash, is_admin AS isAdmin, status, created_at AS createdAt
        FROM users WHERE email = ?
      `).get(String(email || '').trim().toLowerCase());
      return withAdminFlag(row);
    },

    findUserById(id) {
      const row = db.prepare(`
        SELECT id, name, email, is_admin AS isAdmin, status, created_at AS createdAt
        FROM users WHERE id = ?
      `).get(id);
      return withAdminFlag(row);
    },

    findUserByName(name) {
      const row = db.prepare(`
        SELECT id, name, email FROM users WHERE name = ? ORDER BY created_at ASC
      `).get(name);
      return row ?? null;
    },

    insertUser({ id, name, email, passwordHash, referredBy = null, status = 'pending' }) {
      const createdAt = new Date().toISOString();
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, referred_by, status, status_updated_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, name, String(email).trim().toLowerCase(), passwordHash, referredBy, status, createdAt, createdAt);
      return { id, name, email: String(email).trim().toLowerCase(), isAdmin: false, status, createdAt };
    },

    setUserStatus(userId, status) {
      if (!USER_STATUSES.includes(status)) throw new Error(`Status inválido: ${status}`);
      const result = db.prepare('UPDATE users SET status = ?, status_updated_at = ? WHERE id = ?')
        .run(status, new Date().toISOString(), userId);
      if (status !== 'active') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      return result.changes > 0;
    },

    countUsersByStatus() {
      const counts = { pending: 0, active: 0, blocked: 0 };
      for (const row of db.prepare('SELECT status, COUNT(*) AS count FROM users GROUP BY status').all()) {
        counts[row.status] = Number(row.count) || 0;
      }
      return counts;
    },

    setUserAdmin(email, isAdmin) {
      const result = isAdmin
        ? db.prepare("UPDATE users SET is_admin = 1, status = 'active' WHERE email = ?").run(String(email || '').trim().toLowerCase())
        : db.prepare('UPDATE users SET is_admin = 0 WHERE email = ?').run(String(email || '').trim().toLowerCase());
      return result.changes > 0;
    },

    listUsersWithBalance(search = '', status = '') {
      const term = `%${String(search || '').trim().toLowerCase()}%`;
      const statusFilter = USER_STATUSES.includes(status) ? status : null;
      return db.prepare(`
        SELECT u.id, u.name, u.email, u.is_admin AS isAdmin, u.status, u.status_updated_at AS statusUpdatedAt,
               u.created_at AS createdAt, COALESCE(b.balance, 0) AS balance
        FROM users u LEFT JOIN credit_balances b ON b.user_id = u.id
        WHERE (lower(u.name) LIKE ? OR lower(u.email) LIKE ?) AND (? IS NULL OR u.status = ?)
        ORDER BY u.created_at DESC
        LIMIT 200
      `).all(term, term, statusFilter, statusFilter).map((row) => ({ ...withAdminFlag(row), balance: Number(row.balance) || 0 }));
    },

    adminAddCredits({ userId, adminId, credits, note }) {
      const createdAt = new Date().toISOString();
      const adjustment = { id: randomUUID(), userId, adminId, credits, note: note || null, createdAt };
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`
          INSERT INTO credit_adjustments (id, user_id, admin_id, credits, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(adjustment.id, userId, adminId, credits, adjustment.note, createdAt);
        const balance = this.addCredits(userId, credits);
        db.exec('COMMIT');
        return { adjustment, balance };
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },

    listCreditAdjustments(userId) {
      return db.prepare(`
        SELECT id, user_id AS userId, admin_id AS adminId, credits, note, created_at AS createdAt
        FROM credit_adjustments WHERE user_id = ? ORDER BY created_at DESC
      `).all(userId);
    },

    setPassword(userId, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
    },

    listReferrals(userId) {
      return db.prepare(`
        SELECT id, name, email, created_at AS createdAt
        FROM users WHERE referred_by = ? ORDER BY created_at DESC
      `).all(userId);
    },

    createSession(userId) {
      const token = randomUUID();
      db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, new Date().toISOString());
      return token;
    },

    getSessionUser(token) {
      if (!token) return null;
      const row = db.prepare(`
        SELECT u.id, u.name, u.email, u.is_admin AS isAdmin, u.status
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
      `).get(token);
      return withAdminFlag(row);
    },

    savePasswordReset(userId, tokenHash, expiresAt) {
      db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(userId);
      db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt);
    },

    consumePasswordReset(tokenHash) {
      const row = db.prepare('SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?').get(tokenHash);
      if (!row) return null;
      db.prepare('DELETE FROM password_resets WHERE token_hash = ?').run(tokenHash);
      if (new Date(row.expires_at).getTime() < Date.now()) return null;
      return row.user_id;
    },

    listPixPayments(userId) {
      return db.prepare('SELECT data_json FROM pix_payments WHERE user_id = ? ORDER BY created_at DESC').all(userId).map((row) => parseJson(row.data_json));
    },
  };
}
