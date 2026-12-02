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
        const canonical = `${baseUrl}${req.path === '/' ? '/' : req.path}`;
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
  const wss = new WebSocketServer({ server: httpServer, path: '/api/ws' });

  interface AliveWebSocket extends WebSocket {
    isAlive?: boolean;
  }

  const MAX_WS_CLIENTS = 100;
  wss.on('connection', (socket: AliveWebSocket) => {
    if (wss.clients.size > MAX_WS_CLIENTS) {
      try {
        socket.close(1013, 'Server real-time sibuk');
      } catch {
        // ignore close error
      }
      return;
    }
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
