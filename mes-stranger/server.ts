import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachApiRoutes, attachJsonErrorHandler } from './api/_app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  attachApiRoutes(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: 'index.html',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/[-_][a-f0-9]{8,}\.(js|css)$/i.test(path.basename(filePath))) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      }),
    );

    // Return a real 404 for missing static files/assets instead of index.html.
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        req.path.startsWith('/assets/') ||
        /\.(js|mjs|css|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|json|html|xml|txt)$/i.test(req.path)
      ) {
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      next();
    });

    app.use((_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  attachJsonErrorHandler(app);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MES Stranger server listening on http://localhost:${PORT}`);
  });
}

void startServer();
