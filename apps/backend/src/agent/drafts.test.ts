import { expect, it } from 'vitest';
import { openDatabase } from '../db/client.js';
import { buildApp } from '../app.js';
import { TaskService } from '../tasks/task-service.js';
import { ConversationService } from '../conversations/conversation-service.js';
import { AgentPlanner } from './agent-planner.js';
import type { AIProvider } from '../providers/provider.js';

it('keeps drafts in one conversation, prevents duplicate execution and records invalid output', async () => {
  const { client, db } = await openDatabase(':memory:');
  const prompts: string[] = [];
  const provider: AIProvider = {
    id: 'test',
    async listModels() { return ['local']; },
    async chat({ messages }) {
      prompts.push(messages.at(-1)!.content);
      return ['first draft', 'second draft'][prompts.length - 1] ?? ' ';
    },
    async *stream() { throw new Error('not used'); },
  };
  const tasks = new TaskService(db);
  const conversations = new ConversationService(db, provider);
  const planner = new AgentPlanner(conversations, provider);
  const app = buildApp({ tasks, planner });
  const draft = (id: string, previousId: string | null = null) =>
    app.inject({ method: 'POST', url: '/tasks/' + id + '/draft', payload: { previousId } });
  try {
    const { id } = await conversations.create('local');
    const [one, two, three] = await tasks.createMany(['Outline', 'Revise', 'Finish'], id);
    const other = await tasks.create('Other', (await conversations.create('local')).id);
    expect((await draft(one!.id)).statusCode).toBe(200);
    expect((await draft(one!.id)).statusCode).toBe(409);
    expect((await draft(other.id, one!.id)).statusCode).toBe(409);
    expect((await tasks.get(other.id)).state).toBe('pending');
    expect((await draft(two!.id, one!.id)).json().task.result).toBe('second draft');
    expect(prompts[1]).toContain('first draft');
    expect((await draft(three!.id)).statusCode).toBe(502);
    expect((await tasks.get(three!.id)).state).toBe('failed');
  } finally {
    await app.close();
    client.close();
  }
});
