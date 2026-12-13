import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

/**
 * Serves an optional, git-ignored `personal-pack/` folder at /personal-pack/ on the
 * dev and preview servers ONLY. It is never copied into `dist/`, so it cannot end
 * up in a deployed or shared build. Without the folder an empty manifest is served.
 */
function personalPack(): Plugin {
  const dir = resolve(__dirname, 'personal-pack');
  const types: Record<string, string> = { '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    const url = decodeURIComponent((req.url ?? '').split('?')[0]);
    const m = url.match(/\/personal-pack\/(.+)$/);
    if (!m) return next();
    const file = resolve(dir, m[1]);
    if (!file.startsWith(dir + sep) || !types[extname(file).toLowerCase()]) {
      res.statusCode = 404;
      return res.end();
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      if (m[1] === 'manifest.json') {
        res.setHeader('Content-Type', 'application/json');
        return res.end('{"version":1,"entries":[]}');
      }
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('Content-Type', types[extname(file).toLowerCase()]);
    res.setHeader('Cache-Control', 'no-store');
    res.end(readFileSync(file));
  };
  return {
    name: 'rr-personal-pack',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}

// base './' keeps the build portable (Vercel, static hosts, sub-paths).
export default defineConfig({
  base: './',
  plugins: [react(), personalPack()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/private/**/*.test.ts'],
    environment: 'node',
  },
});
