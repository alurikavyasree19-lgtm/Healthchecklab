import type { Request, Response } from 'express';
import { createApiApp } from '../src/server/app.ts';
import { initDatabase } from '../src/server/db.ts';
import { connectMongoIfConfigured } from '../src/server/mongooseModels.ts';

let readyPromise: Promise<ReturnType<typeof createApiApp>> | null = null;

async function getApp() {
  if (!readyPromise) {
    readyPromise = (async () => {
      initDatabase();
      await connectMongoIfConfigured();
      return createApiApp();
    })();
  }
  return readyPromise;
}

export default async function handler(req: Request, res: Response) {
  const app = await getApp();
  return app(req, res);
}
