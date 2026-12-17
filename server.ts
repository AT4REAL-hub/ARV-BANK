import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { app } from './src/server-app';

const DEFAULT_OG_ORIGIN = 'https://arv.shadow';

function resolvePublicBaseUrl(req: Request): string {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim();
  const rawProto = (req.get('x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (
    rawHost &&
    !rawHost.startsWith('localhost') &&
    !rawHost.startsWith('127.0.0.1') &&
    !rawHost.startsWith('0.0.0.0')
  ) {
    const proto = rawProto === 'http' ? 'https' : rawProto || 'https';
    return `${proto}://${rawHost}`.replace(/\/+$/, '');
  }

  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envAppUrl && /^https?:\/\/[^/]+$/i.test(envAppUrl) && !envAppUrl.includes('MY_APP_URL')) {
    return envAppUrl.replace(/^http:\/\//i, 'https://');
  }

  const vercelUrl = (process.env.VERCEL_URL || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }

  return DEFAULT_OG_ORIGIN;
}

function injectSiteMetaUrls(html: string, req: Request): string {
  const baseUrl = resolvePublicBaseUrl(req);
  const pathSuffix = req.path && req.path !== '/' ? req.path : '/';
  const pageUrl = `${baseUrl}${pathSuffix.startsWith('/') ? pathSuffix : `/${pathSuffix}`}`;
  const imageUrl = `${baseUrl}/share-preview.jpg`;

  return html
    .replaceAll(`${DEFAULT_OG_ORIGIN}/share-preview.jpg`, imageUrl)
    .replaceAll(`${DEFAULT_OG_ORIGIN}/`, pageUrl)
    .replaceAll(DEFAULT_OG_ORIGIN, baseUrl);
}

function isHtmlPageRequest(req: Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path;
  if (
    p.startsWith('/api') ||
    p.startsWith('/@') ||
    p.startsWith('/__') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/assets/')
  ) {
    return false;
  }
  return p === '/' || !path.extname(p);
}

async function startServer(): Promise<void> {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');
  const publicDir = path.resolve(process.cwd(), 'public');

  app.get('/share-preview.jpg', (_req: Request, res: Response) => {
    const prodFile = path.join(distDir, 'share-preview.jpg');
    const publicFile = path.join(publicDir, 'share-preview.jpg');
    const filePath = isProd && fs.existsSync(prodFile) ? prodFile : publicFile;
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req: Request, res: Response, next) => {
      if (!isHtmlPageRequest(req)) {
        next();
        return;
      }
      try {
        const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const finalHtml = injectSiteMetaUrls(transformed, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        const rawHtml = fs.readFileSync(indexFile, 'utf-8');
        const finalHtml = injectSiteMetaUrls(rawHtml, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARIVANIA BANK server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app };
export default app;
