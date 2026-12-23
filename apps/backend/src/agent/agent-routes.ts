import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ConversationNotFoundError, ModelUnavailableError } from '../conversations/conversation-service.js';
import { ProviderResponseError, ProviderUnavailableError } from '../providers/provider.js';
import { AgentPlanner, InvalidAgentPlanError } from './agent-planner.js';

const planBody = z.object({ goal: z.string().trim().min(3).max(4000) }).strict();

export async function registerAgentRoutes(app: FastifyInstance, planner: AgentPlanner): Promise<void> {
  app.post<{ Params: { id: string } }>('/conversations/:id/plan', async (request, reply) => {
    const parsed = planBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
    const controller = new AbortController();
    const timeout = AbortSignal.timeout(90_000);
    const signal = AbortSignal.any([controller.signal, timeout]);
    request.raw.once('aborted', () => controller.abort(new Error('Client cancelled planning')));
    reply.raw.once('close', () => {
      if (!reply.raw.writableEnded) controller.abort(new Error('Client cancelled planning'));
    });

    try {
      return { plan: await planner.createPlan(request.params.id, parsed.data.goal, signal) };
    } catch (error) {
      if (controller.signal.aborted) return;
      if (timeout.aborted || (signal.aborted && signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError')) {
        return reply.code(504).send({ error: 'planning_timeout' });
      }
      if (error instanceof ConversationNotFoundError) return reply.code(404).send({ error: 'not_found' });
      if (error instanceof ModelUnavailableError) return reply.code(409).send({ error: 'model_unavailable', model: error.model });
      if (error instanceof ProviderUnavailableError) return reply.code(503).send({ error: 'provider_unavailable' });
      if (error instanceof ProviderResponseError && error.status === 404) return reply.code(409).send({ error: 'model_unavailable' });
      if (error instanceof ProviderResponseError || error instanceof InvalidAgentPlanError) {
        return reply.code(502).send({ error: 'planning_failed' });
      }
      throw error;
    }
  });
}
