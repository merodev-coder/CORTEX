import { randomBytes } from 'node:crypto';
import { buildApp } from './app.js';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { openDatabase } from './db/client.js';
import { loadOrCreateApiToken } from './security/api-token.js';
import { TaskService } from './tasks/task-service.js';
import { OllamaProvider } from './providers/ollama-provider.js';
import { Connection } from './providers/connection.js';
import { ConversationService } from './conversations/conversation-service.js';
import { AgentPlanner } from './agent/agent-planner.js';

const port = Number(process.env.PORT ?? 4317);
const dataDirectory = getCortexDataDirectory();
const databasePath = process.env.CORTEX_DATABASE_PATH ?? join(dataDirectory, 'cortex.sqlite');
let app: ReturnType<typeof buildApp> | undefined;

function getCortexDataDirectory(): string {
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'CORTEX');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'CORTEX');
  return join(process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'CORTEX');
}

try {
  const { client, db } = await openDatabase(databasePath);
  const parent = (process as NodeJS.Process & {parentPort?:{postMessage:(value:unknown)=>void}}).parentPort;
  const apiToken = parent ? randomBytes(32).toString('base64url') : await loadOrCreateApiToken(join(dataDirectory, 'desktop-api-token'));
  const ollama = new Connection(new OllamaProvider());
  const taskService = new TaskService(db);
  const conversationService = new ConversationService(db, ollama);
  const planner = new AgentPlanner(conversationService, ollama);
  const interruptedTasks = await taskService.recoverInterrupted();
  app = buildApp({ tasks: taskService, ollama, conversations: conversationService, planner, apiToken });
  if (interruptedTasks > 0) app.log.info({ count: interruptedTasks }, 'Marked interrupted tasks as failed during startup recovery');
  app.addHook('onClose', async () => await client.close());
  await app.listen({ host: '127.0.0.1', port });
  const address = app.server.address();
  if (address && typeof address !== 'string') parent?.postMessage({port:address.port,apiToken});
} catch (error) {
  app?.log.error(error, 'Backend failed to start');
  if (!app) console.error('Backend failed to start', error);
  process.exitCode = 1;
}
