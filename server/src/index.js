import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, livekitConfigured } from './config/env.js';
import { pool } from './config/db.js';
import { migrate } from './db/migrate.js';
import api from './routes/index.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { initSockets } from './sockets/index.js';
import { startScheduler } from './services/scheduler.js';

const app = express();
app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct rate-limit IPs
app.use(helmet());
app.use(cors({
  origin(origin, cb) { // allow same-origin tools (no Origin header) and configured frontends only
    if (!origin || env.clientUrls.includes(origin)) return cb(null, true);
    cb(new Error('Origin not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '100kb' }));

app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', db: 'up', livekit: livekitConfigured() ? 'configured' : 'not-configured' }); }
  catch { res.status(503).json({ status: 'degraded', db: 'down' }); }
});
app.use('/api', apiLimiter, api);
app.use(notFoundHandler);
app.use(errorHandler);

const server = http.createServer(app);
initSockets(server);

async function main() {
  if (process.env.AUTO_MIGRATE !== 'false') await migrate();
  server.listen(env.port, () => console.log(`[skilllive] API + sockets on :${env.port} (${env.isProd ? 'production' : 'development'}) · LiveKit ${livekitConfigured() ? 'configured' : 'NOT configured'}`));
  startScheduler();
}
main().catch((e) => { console.error('[fatal]', e); process.exit(1); });

const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
process.on('SIGTERM', shutdown);
