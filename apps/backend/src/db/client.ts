import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { schema } from './schema.js';

export async function openDatabase(databasePath: string) {
  const absolutePath = resolve(databasePath);
  await mkdir(dirname(absolutePath), { recursive: true });
  const client = createClient({ url: `file:${absolutePath}` });
  await client.execute('PRAGMA foreign_keys = ON');
  return { client, db: drizzle(client, { schema }) };
}
