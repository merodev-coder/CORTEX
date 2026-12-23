import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { registerTaskRoutes } from './tasks/task-routes.js';
import type { TaskService } from './tasks/task-service.js';
import { registerProviderRoutes } from './providers/provider-routes.js';
import type { AIProvider } from './providers/provider.js';
import { registerConversationRoutes } from './conversations/conversation-routes.js';
import type { ConversationService } from './conversations/conversation-service.js';

const healthResponse = z.object({
  status: z.literal('ok'),
  service: z.literal('cortex-backend'),
  version: z.string(),
});

export function buildApp(options: { tasks?: TaskService; ollama?: AIProvider; conversations?: ConversationService } = {}): FastifyInstance {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });

  app.get('/health', async (_request, reply) => {
    const payload = {
      status: 'ok' as const,
      service: 'cortex-backend' as const,
      version: process.env.npm_package_version ?? '0.1.0',
    };
    return reply.code(200).send(healthResponse.parse(payload));
  });

  if (options.tasks) void registerTaskRoutes(app, options.tasks);
  if (options.ollama) void registerProviderRoutes(app, options.ollama);
  if (options.ollama && options.conversations) void registerConversationRoutes(app, options.conversations, options.ollama);

  return app;
}
