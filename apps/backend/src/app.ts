import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';

const healthResponse = z.object({
  status: z.literal('ok'),
  service: z.literal('cortex-backend'),
  version: z.string(),
});

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });

  app.get('/health', async (_request, reply) => {
    const payload = {
      status: 'ok' as const,
      service: 'cortex-backend' as const,
      version: process.env.npm_package_version ?? '0.1.0',
    };
    return reply.code(200).send(healthResponse.parse(payload));
  });

  return app;
}
