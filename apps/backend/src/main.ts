import { buildApp } from './app.js';
import { resolve } from 'node:path';
import { openDatabase } from './db/client.js';
import { TaskService } from './tasks/task-service.js';
import { OllamaProvider } from './providers/ollama-provider.js';
import { ConversationService } from './conversations/conversation-service.js';

const port = Number(process.env.PORT ?? 4317);
const appDataDirectory = process.env.LOCALAPPDATA ?? process.cwd();
const databasePath = process.env.CORTEX_DATABASE_PATH ?? resolve(appDataDirectory, 'CORTEX', 'cortex.sqlite');
let app: ReturnType<typeof buildApp> | undefined;

try {
  const { client, db } = await openDatabase(databasePath);
  const ollama = new OllamaProvider();
  const taskService = new TaskService(db);
  const interruptedTasks = await taskService.recoverInterrupted();
  app = buildApp({ tasks: taskService, ollama, conversations: new ConversationService(db, ollama) });
  if (interruptedTasks > 0) app.log.info({ count: interruptedTasks }, 'Marked interrupted tasks as failed during startup recovery');
  app.addHook('onClose', async () => await client.close());
  await app.listen({ host: '127.0.0.1', port });
} catch (error) {
  app?.log.error(error, 'Backend failed to start');
  if (!app) console.error('Backend failed to start', error);
  process.exitCode = 1;
}
