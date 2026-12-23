import Fastify, { type FastifyInstance } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { registerTaskRoutes } from './tasks/task-routes.js';
import type { TaskService } from './tasks/task-service.js';
import { registerProviderRoutes } from './providers/provider-routes.js';
import type { AIProvider } from './providers/provider.js';
import { registerConversationRoutes } from './conversations/conversation-routes.js';
import type { ConversationService } from './conversations/conversation-service.js';
import { registerAgentRoutes } from './agent/agent-routes.js';
import type { AgentPlanner } from './agent/agent-planner.js';

const healthResponse = z.object({
  status: z.literal('ok'),
  service: z.literal('cortex-backend'),
  version: z.string(),
});

export function buildApp(options: { tasks?: TaskService; ollama?: AIProvider; conversations?: ConversationService; planner?: AgentPlanner; apiToken?: string } = {}): FastifyInstance {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });

  const apiToken = options.apiToken;
  if (!apiToken && process.env.NODE_ENV !== 'test') throw new Error('A desktop API token is required outside the test environment');
  if (apiToken) {
    app.addHook('preHandler', async (request, reply) => {
      if (request.routeOptions.url === '/health') return;
      const header = request.headers.authorization;
      const supplied = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
      const expectedBytes = Buffer.from(apiToken, 'utf8');
      const suppliedBytes = Buffer.from(supplied, 'utf8');
      if (suppliedBytes.byteLength !== expectedBytes.byteLength || !timingSafeEqual(suppliedBytes, expectedBytes)) {
        return reply.header('www-authenticate', 'Bearer').code(401).send({ error: 'unauthorized' });
      }
    });
  }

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
  if (options.planner) void registerAgentRoutes(app, options.planner, options.tasks);

  return app;
}
