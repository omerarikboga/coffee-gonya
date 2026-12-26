import * as dotenv from 'dotenv';
dotenv.config();

import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { publicRouter } from './src/server/publicRoutes.ts';
import { authRouter } from './src/server/authRoutes.ts';
import { adminRouter, operationsRouter } from './src/server/adminRoutes.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Serve user-uploaded assets safely from src/assets/uploads
  const uploadsPath = path.resolve(process.cwd(), 'src', 'assets', 'uploads');
  app.use('/src/assets/uploads', express.static(uploadsPath));

  // API routes
  app.use('/api', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', operationsRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API uç noktası bulunamadı.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssets = path.resolve(process.cwd(), 'src', 'assets');
    app.use(express.static(distDir));
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Coffee Gonya sunucusu http://0.0.0.0:${port} adresinde çalışıyor.`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatma hatası:', err);
  process.exit(1);
});
