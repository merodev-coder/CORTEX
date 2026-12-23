import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { InvalidTaskTransitionError, TaskConversationNotFoundError, TaskNotFoundError, TaskService } from './task-service.js';

const createTaskBody = z.object({
  description: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().nullable().optional(),
}).strict();
const createTasksBody = z.object({
  descriptions: z.array(z.string().trim().min(1).max(4000)).min(1).max(12),
  conversationId: z.string().uuid().nullable().optional(),
}).strict();
const stateBody = z.object({
  state: z.enum(['running', 'completed', 'failed', 'cancelled']),
  result: z.string().max(16_000).optional(),
  errorCode: z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9_.-]+$/).optional(),
}).strict().superRefine((value, context) => {
  if (value.result !== undefined && value.state !== 'completed') context.addIssue({ code: 'custom', path: ['result'], message: 'Result is only valid for completed tasks' });
  if (value.errorCode !== undefined && value.state !== 'failed') context.addIssue({ code: 'custom', path: ['errorCode'], message: 'Error code is only valid for failed tasks' });
});

export async function registerTaskRoutes(app: FastifyInstance, tasks: TaskService): Promise<void> {
  app.get('/tasks', async () => ({ tasks: await tasks.list() }));

  app.get<{ Params: { id: string } }>('/tasks/:id', async (request, reply) => {
    try { return { task: await tasks.get(request.params.id) }; }
    catch (error) {
      if (error instanceof TaskNotFoundError) return reply.code(404).send({ error: 'not_found' });
      throw error;
    }
  });

  app.post('/tasks', async (request, reply) => {
    const parsed = createTaskBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      const task = await tasks.create(parsed.data.description, parsed.data.conversationId ?? null);
      return reply.code(201).send({ task });
    } catch (error) {
      if (error instanceof TaskConversationNotFoundError) return reply.code(404).send({ error: 'conversation_not_found' });
      throw error;
    }
  });

  app.post('/tasks/batch', async (request, reply) => {
    const parsed = createTasksBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      const tasksCreated = await tasks.createMany(parsed.data.descriptions, parsed.data.conversationId ?? null);
      return reply.code(201).send({ tasks: tasksCreated });
    } catch (error) {
      if (error instanceof TaskConversationNotFoundError) return reply.code(404).send({ error: 'conversation_not_found' });
      throw error;
    }
  });

  app.patch<{ Params: { id: string } }>('/tasks/:id/state', async (request, reply) => {
    const parsed = stateBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      const outcome = {
        ...(parsed.data.result !== undefined ? { result: parsed.data.result } : {}),
        ...(parsed.data.errorCode !== undefined ? { errorCode: parsed.data.errorCode } : {}),
      };
      return { task: await tasks.transition(request.params.id, parsed.data.state, outcome) };
    } catch (error) {
      if (error instanceof TaskNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof InvalidTaskTransitionError) {
        return reply.code(409).send({ error: 'invalid_transition', message: error.message });
      }
      throw error;
    }
  });
}
