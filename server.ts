import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import {
  initDb,
  isRemoteTursoConfigured,
  getDbRevision,
  subscribeDbUpdates,
  syncFromTursoIfNeeded,
  formatNow,
} from './server/db.js';
import {
  attachApiErrorHandler,
  createApiApp,
  escapeXml,
  extractClientIp,
  isAllowedCorsOrigin,
  resolvePublicBaseUrl,
} from './server/app.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  await initDb();
  console.log(
    isRemoteTursoConfigured()
      ? 'Database connected: Turso (libSQL remote)'
      : 'Database connected: Local libSQL fallback (set TURSO_DATABASE_URL & TURSO_AUTH_TOKEN for Turso Cloud)'
  );

  const app = createApiApp();

  // ==========================================
  // VITE / STATIC SERVING
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get('*', (req, res) => {
        const htmlPath = path.join(distDir, 'index.html');
        if (!fs.existsSync(htmlPath)) {
          res.status(404).send('Not found');
          return;
        }
        const baseUrl = resolvePublicBaseUrl(req);
        const safePath = (req.path === '/' ? '/' : req.path).replace(/[\u0000-\u0020<>"'\\`]/g, '');
        const canonical = `${baseUrl}${safePath || '/'}`;
        const rawHtml = fs.readFileSync(htmlPath, 'utf-8');
        const hydrated = rawHtml
          .replace('</head>', `  <link rel="canonical" href="${escapeXml(canonical)}" />\n  </head>`)
          .replace(
            '<meta property="og:url" content="" />',
            `<meta property="og:url" content="${escapeXml(canonical)}" />`
          );
        res.type('text/html; charset=utf-8').send(hydrated);
      });
    }
  }

  attachApiErrorHandler(app);

  const httpServer = http.createServer(app);
  const MAX_WS_CLIENTS = 100;
  const MAX_WS_PER_IP = 10;
  const wsConnectionsByIp = new Map<string, number>();

  const wss = new WebSocketServer({
    server: httpServer,
    path: '/api/ws',
    maxPayload: 16 * 1024,
    verifyClient: (info, callback) => {
      const origin = info.origin;
      if (origin && !isAllowedCorsOrigin(origin, info.req.headers.host)) {
        callback(false, 403, 'Origin WebSocket tidak diizinkan');
        return;
      }
      if (!origin && process.env.NODE_ENV === 'production') {
        callback(false, 403, 'Header Origin wajib pada mode produksi');
        return;
      }
      const clientIp = extractClientIp(info.req as unknown as express.Request);
      const ipCount = wsConnectionsByIp.get(clientIp) || 0;
      if (wss.clients.size >= MAX_WS_CLIENTS || ipCount >= MAX_WS_PER_IP) {
        callback(false, 429, 'Batas koneksi real-time tercapai');
        return;
      }
      callback(true);
    },
  });

  interface AliveWebSocket extends WebSocket {
    isAlive?: boolean;
  }

  wss.on('connection', (socket: AliveWebSocket, req) => {
    const clientIp = extractClientIp(req as unknown as express.Request);
    const currentIpCount = wsConnectionsByIp.get(clientIp) || 0;
    if (wss.clients.size > MAX_WS_CLIENTS || currentIpCount >= MAX_WS_PER_IP) {
      try {
        socket.close(1013, 'Server real-time sibuk');
      } catch {
        // ignore close error
      }
      return;
    }
    wsConnectionsByIp.set(clientIp, currentIpCount + 1);
    socket.on('close', () => {
      const next = (wsConnectionsByIp.get(clientIp) || 1) - 1;
      if (next <= 0) {
        wsConnectionsByIp.delete(clientIp);
      } else {
        wsConnectionsByIp.set(clientIp, next);
      }
    });
    socket.isAlive = true;
    socket.on('pong', () => {
      socket.isAlive = true;
    });
    try {
      socket.send(
        JSON.stringify({
          type: 'db:hello',
          revision: getDbRevision(),
          at: formatNow(),
        })
      );
    } catch {
      // ignore closed socket on initial send
    }
  });

  const unsubscribeDb = subscribeDbUpdates((event) => {
    const serialized = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {
          // ignore send errors on closing clients
        }
      }
    }
  });

  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wss.clients as Set<AliveWebSocket>) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      try {
        client.ping();
      } catch {
        client.terminate();
      }
    }
  }, 25000);

  const tursoLiveSyncTimer = setInterval(() => {
    if (wss.clients.size > 0 && isRemoteTursoConfigured()) {
      syncFromTursoIfNeeded().catch(() => undefined);
    }
  }, 4000);

  httpServer.on('close', () => {
    clearInterval(wsHeartbeatTimer);
    clearInterval(tursoLiveSyncTimer);
    unsubscribeDb();
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SPM Farmasi Server running on http://0.0.0.0:${PORT} (WebSocket /api/ws enabled)`);
  });
}

startServer();
