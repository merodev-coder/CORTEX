import { buildApp } from './app.js';
import { resolve } from 'node:path';
import { openDatabase } from './db/client.js';

const app = buildApp();
const port = Number(process.env.PORT ?? 4317);
const appDataDirectory = process.env.LOCALAPPDATA ?? process.cwd();
const databasePath = process.env.CORTEX_DATABASE_PATH ?? resolve(appDataDirectory, 'CORTEX', 'cortex.sqlite');

try {
  const { client } = await openDatabase(databasePath);
  app.addHook('onClose', async () => await client.close());
  await app.listen({ host: '127.0.0.1', port });
} catch (error) {
  app.log.error(error, 'Backend failed to start');
  process.exitCode = 1;
}
