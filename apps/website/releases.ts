import { installerUrl } from './src/windows-release.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';

const repo = 'merodev-coder/PIXEL';
let cache: { until: number; url: string | null } | undefined;
let pending: Promise<string | null> | undefined;

async function lookup() {
  const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: { 'User-Agent': 'BacksolWebsite' }, signal: AbortSignal.timeout(5000), redirect: 'error'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Release service unavailable');
  return installerUrl(await response.json());
}

export async function releases(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (req.url !== '/api/windows') return next();
  res.setHeader('Content-Type','application/json');
  if (req.method !== 'GET') return res.writeHead(405).end('{}');
  try {
    if (!cache || Date.now() >= cache.until) {
      pending ??= lookup().finally(() => { pending = undefined; });
      cache = { until: Date.now()+300000, url: await pending };
    }
    res.end(JSON.stringify({ url: cache.url }));
  } catch {
    res.writeHead(503).end('{"url":null}');
  }
}
