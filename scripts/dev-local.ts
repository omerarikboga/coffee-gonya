import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import type EmbeddedPostgresType from 'embedded-postgres';
import pg from 'pg';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(rootDir, '.env') });

function isAscii(value: string): boolean {
  return /^[\x20-\x7E]+$/.test(value);
}

// PostgreSQL (Windows) çalıştırılabilir ve veri klasörü yollarında ASCII dışı
// karakter kabul etmez. Proje yolu örn. "C:\Users\ömer\..." ise Windows kısa
// yolunu (MER~1) kullan. ASCII yolda hiçbir şey değiştirmez.
function toAsciiSafePath(targetPath: string, isDir = false): string {
  if (process.platform !== 'win32' || isAscii(targetPath)) return targetPath;
  try {
    const dir = isDir ? targetPath : path.dirname(targetPath);
    const base = isDir ? '' : path.basename(targetPath);
    const shortDir = execFileSync(
      'cmd.exe',
      ['/d', '/c', 'for %I in (.) do @echo %~sfI'],
      { cwd: dir, encoding: 'utf8', windowsHide: true },
    )
      .trim()
      .replace(/\\+$/, '');
    const result = base ? path.join(shortDir, base) : shortDir;
    if (isAscii(result)) return result;
  } catch {
    // kısa yol alınamazsa aşağıdaki yedek konuma düş
  }
  return targetPath;
}

function resolveDataDir(): string {
  const preferred = path.join(rootDir, '.pgdata');
  if (process.platform !== 'win32') return preferred;
  const shortDir = path.join(toAsciiSafePath(rootDir, true), '.pgdata');
  if (isAscii(shortDir)) return shortDir;
  const tempDir = path.join(os.tmpdir(), 'coffee-gonya-pgdata');
  if (isAscii(tempDir)) return tempDir;
  return preferred;
}

const dataDir = resolveDataDir();
const schemaFile = path.join(rootDir, 'database', 'coffee_gonya.sql');
const tsxCli = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const port = Number(process.env['SQL_PORT'] || 5433);
const dbName = process.env['SQL_DB_NAME'] || 'coffee_gonya_dev';
const dbUser = process.env['SQL_USER'] || 'postgres';
const dbPassword = process.env['SQL_PASSWORD'] || 'postgres';
const appPort = Number(process.env['PORT'] || 3000);
const debugDb = process.env['DEBUG_DB'] === 'true';

if (process.argv.includes('--reset')) {
  console.log('Yerel veritabanı sıfırlanıyor (.pgdata siliniyor)...');
  fs.rmSync(dataDir, { recursive: true, force: true });
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: process.env['NODE_ENV'] || 'development',
  PORT: String(appPort),
  APP_URL: process.env['APP_URL'] || `http://localhost:${appPort}`,
  SQL_HOST: '127.0.0.1',
  SQL_PORT: String(port),
  SQL_USER: dbUser,
  SQL_PASSWORD: dbPassword,
  SQL_DB_NAME: dbName,
  SESSION_SECRET:
    process.env['SESSION_SECRET']?.trim() || 'coffee-gonya-local-dev-secret-change-me',
};

// embedded-postgres'i kısa (ASCII) modül yolu üzerinden yükle; aksi halde
// paketin içindeki postgres.exe yolu "ömer" gibi ASCII dışı karakter içerir.
const require = createRequire(import.meta.url);
const embeddedPostgresEntry = toAsciiSafePath(require.resolve('embedded-postgres'));
const { default: EmbeddedPostgres } = (await import(pathToFileURL(embeddedPostgresEntry).href)) as {
  default: typeof EmbeddedPostgresType;
};

const pgServer = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: dbUser,
  password: dbPassword,
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
  // Windows'ta sistem yerel ayarı ASCII olmayabilir (ör. Turkish_Türkiye.1254);
  // initdb bunu reddettiği için UTF-8 + C locale açıkça verilir.
  initdbFlags: ['--locale=C', '--encoding=UTF8'],
  onLog: debugDb ? (message) => process.stdout.write(`[db] ${message}`) : () => {},
  onError: (error) => console.error('[db hata]', error),
});

function runNode(args: string[], label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: rootDir, env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${label} başarısız oldu (çıkış kodu: ${code ?? 'bilinmiyor'}).`));
    });
  });
}

async function ensureDatabase(): Promise<void> {
  const admin = new pg.Client({
    host: '127.0.0.1',
    port,
    user: dbUser,
    password: dbPassword,
    database: 'postgres',
  });
  await admin.connect();
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
    }
  } finally {
    await admin.end();
  }

  const client = new pg.Client({
    host: '127.0.0.1',
    port,
    user: dbUser,
    password: dbPassword,
    database: dbName,
  });
  await client.connect();
  try {
    const sql = fs.readFileSync(schemaFile, 'utf8');
    await client.query(sql);
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  const initialised = fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (!initialised) {
    console.log('Yerel PostgreSQL veritabanı ilk kez hazırlanıyor (bu işlem birkaç saniye sürebilir)...');
    try {
      await pgServer.initialise();
    } catch (error) {
      fs.rmSync(dataDir, { recursive: true, force: true });
      throw error;
    }
  }

  console.log(`Yerel PostgreSQL başlatılıyor (port ${port})...`);
  await pgServer.start();

  await ensureDatabase();
  console.log('Veritabanı şeması ve başlangıç verileri kontrol ediliyor...');
  await runNode([tsxCli, 'src/db/seed.ts'], 'Veritabanı seed işlemi');

  console.log(`Coffee Gonya geliştirme sunucusu başlatılıyor: http://localhost:${appPort}`);
  const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
    cwd: rootDir,
    env,
    stdio: 'inherit',
  });

  let shuttingDown = false;
  const shutdown = async (exitCode: number) => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      server.kill();
    } catch {
      // ignore
    }
    try {
      await pgServer.stop();
    } catch {
      // ignore
    }
    process.exitCode = exitCode;
  };

  process.on('SIGINT', () => void shutdown(0));
  process.on('SIGTERM', () => void shutdown(0));
  server.on('error', (error) => {
    console.error('Sunucu başlatılamadı:', error);
    void shutdown(1);
  });
  server.on('exit', (code) => {
    void shutdown(code ?? 0);
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error ?? 'bilinmeyen hata');
  console.error('\nYerel geliştirme ortamı başlatılamadı:', message);
  console.error(`İpucu: ${port} portu kullanımda olabilir. SQL_PORT ortam değişkeni ile farklı bir port deneyin.`);
  process.exitCode = 1;
});
