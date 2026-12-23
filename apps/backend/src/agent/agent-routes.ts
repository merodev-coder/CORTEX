import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ConversationNotFoundError, ModelUnavailableError } from '../conversations/conversation-service.js';
import { ProviderResponseError, ProviderUnavailableError } from '../providers/provider.js';
import { AgentPlanner, InvalidAgentResponseError } from './agent-planner.js';
import { TaskService, TaskNotFoundError, InvalidTaskTransitionError } from '../tasks/task-service.js';

const planBody = z.object({ goal: z.string().trim().min(3).max(4000) }).strict();

function requestSignal(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
  const controller = new AbortController();
  const timeout = AbortSignal.timeout(90_000);
  const signal = AbortSignal.any([controller.signal, timeout]);
  request.raw.once('aborted', () => controller.abort(new Error('Client cancelled planning')));
  reply.raw.once('close', () => {
    if (!reply.raw.writableEnded) controller.abort(new Error('Client cancelled planning'));
  });
  return { controller, timeout, signal };
}

function handleAgentError(error: unknown, controller: AbortController, timeout: AbortSignal, signal: AbortSignal, reply: FastifyReply) {
  if (controller.signal.aborted) return;
  if (timeout.aborted || (signal.aborted && signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError')) {
    return reply.code(504).send({ error: 'planning_timeout' });
  }
  if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' });
  if (error instanceof ModelUnavailableError) return reply.code(409).send({ error: 'model_unavailable', model: error.model });
  if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
  if (error instanceof ProviderResponseError && error.status === 404) return reply.code(409).send({ error: 'model_unavailable' });
  if (error instanceof ProviderResponseError || error instanceof InvalidAgentResponseError) {
    return reply.code(502).send({ error: 'planning_failed' });
  }
  throw error;
}

export async function registerAgentRoutes(app: FastifyInstance, planner: AgentPlanner, tasks?: TaskService): Promise<void> {
  const draftBody = z.object({ previousId: z.string().uuid().nullable() }).strict();
  if (tasks) app.post<{ Params: { id: string } }>('/tasks/:id/draft', async (request, reply) => {
    const body = draftBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' });
    const { controller, timeout, signal } = requestSignal(request, reply);
    const { id } = request.params;
    let claimed = false;
    try {
      const task = await tasks.get(id);
      const previous = body.data.previousId ? await tasks.get(body.data.previousId) : null;
      if (!task.conversationId || (previous && (previous.conversationId !== task.conversationId || previous.state !== 'completed'))) {
        return reply.code(409).send({ error: 'invalid_context' });
      }
      await tasks.transition(id, 'running');
      claimed = true;
      const result = await planner.draftStep(task.conversationId, task.description, previous?.result ?? '', signal);
      signal.throwIfAborted();
      return { task: await tasks.transition(id, 'completed', { result }) };
    } catch (error) {
      if (error instanceof TaskNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof InvalidTaskTransitionError) return reply.code(409).send({ error: 'task_state_changed' });
      if (claimed) {
        try {
          await tasks.transition(id, controller.signal.aborted ? 'cancelled' : 'failed',
            { errorCode: timeout.aborted ? 'draft_timeout' : 'draft_failed' });
        } catch (failure) {
          if (!(failure instanceof InvalidTaskTransitionError)) throw failure;
        }
      }
      return handleAgentError(error, controller, timeout, signal, reply);
    }
  });
  app.post<{ Params: { id: string } }>('/conversations/:id/plan', async (request, reply) => {
    const parsed = planBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    const { controller, timeout, signal } = requestSignal(request, reply);
    try {
      return { plan: await planner.createPlan(request.params.id, parsed.data.goal, signal) };
    } catch (error) {
      return handleAgentError(error, controller, timeout, signal, reply);
    }
  });

  app.post<{ Params: { id: string } }>('/conversations/:id/file-proposal', async (request, reply) => {
    const parsed = planBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    const { controller, timeout, signal } = requestSignal(request, reply);
    try {
      return { proposal: await planner.createFileProposal(request.params.id, parsed.data.goal, signal) };
    } catch (error) {
      return handleAgentError(error, controller, timeout, signal, reply);
    }
  });
}
