import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { registerTaskRoutes } from './tasks/task-routes.js';
import type { TaskService } from './tasks/task-service.js';

const healthResponse = z.object({
  status: z.literal('ok'),
  service: z.literal('cortex-backend'),
  version: z.string(),
});

export function buildApp(options: { tasks?: TaskService } = {}): FastifyInstance {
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

  return app;
}
