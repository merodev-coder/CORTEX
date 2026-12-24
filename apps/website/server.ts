import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { releases } from './releases.ts';

const types = new Map(Object.entries({
  html:'text/html; charset=utf-8', js:'text/javascript', css:'text/css',
  ico:'image/x-icon', png:'image/png', svg:'image/svg+xml', woff2:'font/woff2'
}));
createServer((req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Permissions-Policy','microphone=(), camera=()');
  void releases(req,res,async () => {
    const path = req.url?.split('?')[0] || '/';
    const file = path === '/' ? '/index.html' : path;
    const type = types.get(file.split('.').pop()!);
    if (!type || !/^\/(assets\/)?[\w-]+\.[\w-]+$/.test(file)) return res.writeHead(404).end();
    try {
      const data = await readFile(new URL('./dist'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':type}).end(data);
    } catch { res.writeHead(404).end(); }
  });
}).listen(Number(process.env.PORT ?? 4173), process.env.HOST ?? '127.0.0.1');
