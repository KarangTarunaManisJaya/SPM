import type { IncomingMessage, ServerResponse } from 'node:http';
import { initDb, syncFromTursoIfNeeded } from '../server/db.js';
import { attachApiErrorHandler, createApiApp } from '../server/app.js';

const app = createApiApp();
attachApiErrorHandler(app);

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await initDb();
  await syncFromTursoIfNeeded(true);
  await new Promise<void>((resolve, reject) => {
    res.on('finish', resolve);
    res.on('close', resolve);
    app(req as never, res as never, (err?: unknown) => {
      if (err) reject(err);
      else resolve();
    });
  });
}
