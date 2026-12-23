import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AIProvider } from './provider.js';
import { ProviderResponseError, ProviderUnavailableError } from './provider.js';

const chatBody = z.object({
  model: z.string().trim().min(1).max(200),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().max(16_000),
  }).strict()).min(1).max(100),
}).strict();

export async function registerProviderRoutes(app: FastifyInstance, ollama: AIProvider): Promise<void> {
  app.get('/providers/ollama/models', async (_request, reply) => {
    try {
      return { provider: 'ollama', models: await ollama.listModels() };
    } catch (error) {
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      throw error;
    }
  });

  app.post('/providers/ollama/chat', async (request, reply) => {
    const parsed = chatBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      const content = await ollama.chat(parsed.data);
      return { provider: 'ollama', model: parsed.data.model, content };
    } catch (error) {
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      if (error instanceof ProviderResponseError) return reply.code(502).send({ error: 'provider_error' });
      throw error;
    }
  });
}
