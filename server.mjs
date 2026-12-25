import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './lib/api.mjs';
import { HttpError, send } from './lib/http.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml' };

function validateHost(req, env) {
  const host = req.headers.host ?? '';
  const allowed = ['localhost', '127.0.0.1', ...(env.ALLOWED_HOSTS ?? '').split(',').map(host => host.trim()).filter(Boolean)];
  if (!allowed.includes(host.replace(/:\d+$/, ''))) throw new HttpError(403, '请使用本站配置的访问地址');
}
export function createApp({ api, env = process.env, fetcher = fetch } = {}) {
  api ??= createApi({ env, fetcher });
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        validateHost(req, env);
        return await api(req, res, url);
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, '请求方式不受支持');
      const vendor = url.pathname.startsWith('/vendor/');
      const base = resolve(root, vendor ? 'node_modules/leaflet/dist' : 'public');
      const path = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(vendor ? 8 : 1));
      const file = resolve(base, path);
      const mime = type[extname(file)];
      if (!mime || !file.startsWith(base + sep)) throw new HttpError(404, '文件不存在');
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) throw new HttpError(404, '文件不存在');
      res.writeHead(200, {
        'content-type': mime, 'content-length': info.size,
        'cache-control': vendor || path.startsWith('geo/') ? 'public, max-age=86400' : 'no-cache',
        'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://wprd01.is.autonavi.com; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        'x-content-type-options': 'nosniff'
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch (error) {
      if (!res.headersSent) send(res, error.status ?? (error instanceof URIError ? 400 : 500), {
        error: error.status ? error.message : '请求暂时无法处理'
      });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787);
  const host = process.env.HOST || '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT 须为 1–65535 之间的整数');
  const app = createApp();
  app.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? '端口已被占用，请在 .env 中修改 PORT。' : error.message);
    process.exitCode = 1;
  });
  app.listen(port, host, () => console.log('中国观察者已启动 → http://127.0.0.1:' + port));
}




