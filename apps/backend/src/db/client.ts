import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { schema } from './schema.js';

export type CortexDatabase = LibSQLDatabase<typeof schema>;

export async function openDatabase(databasePath: string): Promise<{
  client: ReturnType<typeof createClient>;
  db: CortexDatabase;
}> {
  const isMemoryDatabase = databasePath === ':memory:';
  const absolutePath = isMemoryDatabase ? undefined : resolve(databasePath);
  if (absolutePath) await mkdir(dirname(absolutePath), { recursive: true });
  const client = createClient({ url: isMemoryDatabase ? 'file::memory:' : `file:${absolutePath}` });
  await client.execute('PRAGMA foreign_keys = ON');
  const db = drizzle(client, { schema });
  const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
  await migrate(db, { migrationsFolder });
  return { client, db };
}
