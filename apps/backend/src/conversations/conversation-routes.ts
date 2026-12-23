import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ConversationNotFoundError, ConversationService, MessageNotRetryableError, ModelUnavailableError, type FileAttachment } from './conversation-service.js';
import { ProviderResponseError, ProviderUnavailableError, type AIProvider } from '../providers/provider.js';

const createBody = z.object({ model: z.string().trim().min(1).max(200).optional() }).strict();
const modelBody = z.object({ model: z.string().trim().min(1).max(200) }).strict();
const attachmentBody = z.object({ name: z.string().trim().min(1).max(255), content: z.string().max(12_000) }).strict();
const messageBody = z.object({
  content: z.string().trim().min(1).max(16_000),
  retry: z.boolean().optional(),
  attachments: z.array(attachmentBody).max(1).optional(),
}).strict().superRefine((value, context) => {
  if (value.retry && value.attachments?.length) context.addIssue({ code: 'custom', path: ['attachments'], message: 'Retry uses the saved attachments' });
});

function sendEvent(response: NodeJS.WritableStream, event: string, payload: unknown): void {
  response.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

export async function registerConversationRoutes(app: FastifyInstance, conversations: ConversationService, provider: AIProvider): Promise<void> {
  const activeGenerations = new Set<string>();

  app.get('/conversations', async () => ({ conversations: await conversations.list() }));
  app.post('/conversations', async (request, reply) => {
    const parsed = createBody.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      return reply.code(201).send({ conversation: await conversations.create(parsed.data.model) });
    } catch (error) {
      if (error instanceof ModelUnavailableError) return reply.code(409).send({ error: 'model_unavailable', model: error.model });
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      throw error;
    }
  });
  app.get<{ Params: { id: string } }>('/conversations/:id', async (request, reply) => {
    try { return await conversations.get(request.params.id); }
    catch (error) { if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' }); throw error; }
  });
  app.delete<{ Params: { id: string } }>('/conversations/:id', async (request, reply) => {
    if (activeGenerations.has(request.params.id)) return reply.code(409).send({ error: 'generation_in_progress' });
    try { await conversations.delete(request.params.id); return reply.code(204).send(); }
    catch (error) { if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' }); throw error; }
  });
  app.patch<{ Params: { id: string } }>('/conversations/:id/model', async (request, reply) => {
    const parsed = modelBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    if (activeGenerations.has(request.params.id)) return reply.code(409).send({ error: 'generation_in_progress' });
    try { return { conversation: await conversations.selectModel(request.params.id, parsed.data.model) }; }
    catch (error) {
      if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof ModelUnavailableError) return reply.code(409).send({ error: 'model_unavailable', model: error.model });
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      throw error;
    }
  });
  app.post<{ Params: { id: string } }>('/conversations/:id/messages/stream', async (request, reply) => {
    const parsed = messageBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    const conversationId = request.params.id;
    if (activeGenerations.has(conversationId)) return reply.code(409).send({ error: 'generation_in_progress' });
    activeGenerations.add(conversationId);
    const controller = new AbortController();
    request.raw.once('aborted', () => controller.abort(new Error('Client cancelled generation')));
    reply.raw.once('close', () => {
      if (!reply.raw.writableEnded) controller.abort(new Error('Client cancelled generation'));
    });
    let prepared;
    try {
      prepared = parsed.data.retry
        ? await conversations.prepareRetry(request.params.id, parsed.data.content, controller.signal)
        : await conversations.appendUserMessage(request.params.id, parsed.data.content, (parsed.data.attachments ?? []) as FileAttachment[], controller.signal);
    }
    catch (error) {
      activeGenerations.delete(conversationId);
      if (controller.signal.aborted) return;
      if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof ModelUnavailableError) return reply.code(409).send({ error: 'model_unavailable', model: error.model });
      if (error instanceof MessageNotRetryableError) return reply.code(409).send({ error: 'message_not_retryable' });
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      throw error;
    }
    if (controller.signal.aborted) {
      activeGenerations.delete(conversationId);
      return;
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    let answer = '';
    try {
      sendEvent(reply.raw, 'start', { conversationId: request.params.id, model: prepared.conversation.model });
      for await (const chunk of provider.stream({
        model: prepared.conversation.model,
        messages: prepared.history,
        signal: controller.signal,
      })) {
        answer += chunk;
        sendEvent(reply.raw, 'chunk', { content: chunk });
      }
      const message = await conversations.saveAssistantMessage(request.params.id, prepared.conversation.model, answer);
      sendEvent(reply.raw, 'done', { message, cancelled: false });
    } catch (error) {
      if (controller.signal.aborted) {
        if (answer) await conversations.saveAssistantMessage(request.params.id, prepared.conversation.model, answer);
        if (!reply.raw.destroyed) sendEvent(reply.raw, 'done', { cancelled: true });
      } else {
        sendEvent(reply.raw, 'error', {
          error: error instanceof ProviderUnavailableError
            ? 'provider_unavailable'
            : error instanceof ProviderResponseError && error.status === 404
              ? 'model_unavailable'
              : 'generation_failed',
          message: error instanceof Error ? error.message : 'Generation failed',
        });
      }
    } finally {
      activeGenerations.delete(conversationId);
      if (!reply.raw.destroyed) reply.raw.end();
    }
  });
}
