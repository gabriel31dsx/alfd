import { loadEnv } from './env.mjs';

loadEnv();

const { createApp } = await import('./app.mjs');
const { processStatusJobs } = await import('./status-worker.mjs');

const port = Number(process.env.PORT || 8787);
const server = await createApp();

const automationEnabled = !['0', 'false', 'off'].includes(String(process.env.STATUS_AUTOMATION ?? 'true').toLowerCase());
const cronIntervalMs = Math.max(10_000, Number(process.env.STATUS_CRON_INTERVAL_MS || 60_000));
let statusTimer;
if (automationEnabled) {
  const runStatusJobs = () => processStatusJobs({ server, store: server.store, mailer: server.mailer }).catch((error) => {
    console.error('Falha no worker de status:', error.message);
  });
  // createApp exposes the runtime dependencies for the background worker below.
  statusTimer = setInterval(runStatusJobs, cronIntervalMs);
  statusTimer.unref?.();
}

server.listen(port, '0.0.0.0', () => {
  console.log(`RastroCode backend listening on http://localhost:${port}`);
  if (automationEnabled) console.log(`Status automation enabled every ${cronIntervalMs}ms`);
});
