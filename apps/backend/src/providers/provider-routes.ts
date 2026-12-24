import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { cpus, totalmem } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AIProvider } from './provider.js';
import { ProviderResponseError, ProviderUnavailableError } from './provider.js';
import { DEFAULT_LOCAL_MODEL } from '../conversations/conversation-service.js';
import { Connection } from './connection.js';

const runFile = promisify(execFile);

const chatBody = z.object({
  model: z.string().trim().min(1).max(200),
  format: z.literal('json').optional(),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().max(16_000),
  }).strict()).min(1).max(100),
}).strict();

export async function registerProviderRoutes(app: FastifyInstance, ollama: AIProvider): Promise<void> {
  if (ollama instanceof Connection) {
    app.post('/providers/connection', async (request, reply) => {
      try { ollama.configure(request.body); }
      catch { return reply.code(400).send({error:'invalid_endpoint'}); }
      return { connection: ollama.info };
    });
  }
  app.get('/providers/ollama/status', async () => {
    if (ollama instanceof Connection && ollama.info) {
      const connection = ollama.info;
      return { connection, running:true, installed:false, models:[connection.alias], defaultModel:connection.alias };
    }
    const memoryGiB = Math.round(totalmem() / (1024 ** 3));
    const recommendedModel = memoryGiB >= 24 ? 'llama3.1:8b' : memoryGiB >= 10 ? 'llama3.2:3b' : 'llama3.2:1b';
    let installed = false;
    try {
      await runFile(process.platform === 'win32' ? 'ollama.exe' : 'ollama', ['--version'], { timeout: 2000, windowsHide: true });
      installed = true;
    } catch { installed = false; }
    const statusTimeout = AbortSignal.timeout(5000);
    try {
      const models = await ollama.listModels(statusTimeout);
      return { installed, running: true, models, defaultModel: DEFAULT_LOCAL_MODEL, recommendedModel, memoryGiB, logicalCpus: cpus().length };
    } catch (error) {
      if (!(error instanceof ProviderUnavailableError) && !statusTimeout.aborted) throw error;
      return { installed, running: false, models: [], defaultModel: DEFAULT_LOCAL_MODEL, recommendedModel, memoryGiB, logicalCpus: cpus().length };
    }
  });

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
      const content = await ollama.chat({
        model: parsed.data.model,
        messages: parsed.data.messages,
        ...(parsed.data.format ? { format: parsed.data.format } : {}),
      });
      return { provider: 'ollama', model: parsed.data.model, content };
    } catch (error) {
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      if (error instanceof ProviderResponseError) {
        if (error.status === 404) return reply.code(409).send({ error: 'model_unavailable' });
        return reply.code(502).send({ error: 'provider_error' });
      }
      throw error;
    }
  });
}
