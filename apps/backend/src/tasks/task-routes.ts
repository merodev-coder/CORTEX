import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { InvalidTaskTransitionError, TaskNotFoundError, TaskService } from './task-service.js';

const createTaskBody = z.object({ description: z.string().trim().min(1).max(4000) }).strict();
const stateBody = z.object({
  state: z.enum(['running', 'completed', 'failed', 'cancelled']),
}).strict();

export async function registerTaskRoutes(app: FastifyInstance, tasks: TaskService): Promise<void> {
  app.get('/tasks', async () => ({ tasks: await tasks.list() }));

  app.post('/tasks', async (request, reply) => {
    const parsed = createTaskBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    const task = await tasks.create(parsed.data.description);
    return reply.code(201).send({ task });
  });

  app.patch<{ Params: { id: string } }>('/tasks/:id/state', async (request, reply) => {
    const parsed = stateBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    try {
      return { task: await tasks.transition(request.params.id, parsed.data.state) };
    } catch (error) {
      if (error instanceof TaskNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof InvalidTaskTransitionError) {
        return reply.code(409).send({ error: 'invalid_transition', message: error.message });
      }
      throw error;
    }
  });
}
