import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { openDatabase } from '../db/client.js';
import type { AIProvider, ChatMessage } from '../providers/provider.js';
import { ConversationService } from './conversation-service.js';

class LocalTestProvider implements AIProvider {
  readonly id = 'local-test';
  failNext = false;
  async listModels(): Promise<string[]> { return ['llama3.2:3b', 'llama3.1:8b']; }
  async chat(): Promise<string> { return 'unused'; }
  async *stream(_input: { model: string; messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string> {
    if (this.failNext) { this.failNext = false; throw new Error('transient'); }
    yield 'Hello ';
    yield 'from LLaMA.';
  }
}

describe('conversation API', () => {
  it('reports local model inventory and a hardware-based recommendation', async () => {
    const { client, db } = await openDatabase(':memory:');
    const provider = new LocalTestProvider();
    const app = buildApp({ ollama: provider, conversations: new ConversationService(db, provider) });
    try {
      const response = await app.inject({ method: 'GET', url: '/providers/ollama/status' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ running: true, models: ['llama3.2:3b', 'llama3.1:8b'], defaultModel: 'llama3.2:3b' });
      expect(response.json().recommendedModel).toMatch(/^llama/);
      expect(response.json().memoryGiB).toBeGreaterThan(0);
    } finally {
      await app.close();
      client.close();
    }
  });

  it('persists conversations and streams generated messages into history', async () => {
    const { client, db } = await openDatabase(':memory:');
    const provider = new LocalTestProvider();
    const app = buildApp({ ollama: provider, conversations: new ConversationService(db, provider) });
    try {
      const created = await app.inject({ method: 'POST', url: '/conversations', payload: { model: 'llama3.2:3b' } });
      expect(created.statusCode).toBe(201);
      const { id } = created.json().conversation as { id: string };

      const streamed = await app.inject({
        method: 'POST',
        url: `/conversations/${id}/messages/stream`,
        payload: { content: 'Say hello' },
      });
      expect(streamed.statusCode).toBe(200);
      expect(streamed.body).toContain('event: chunk');
      expect(streamed.body).toContain('Hello ');
      expect(streamed.body).toContain('event: done');

      const history = await app.inject({ method: 'GET', url: `/conversations/${id}` });
      expect(history.statusCode).toBe(200);
      expect(history.json().messages.map((message: { role: string; content: string }) => [message.role, message.content]))
        .toEqual([['user', 'Say hello'], ['assistant', 'Hello from LLaMA.']]);
    } finally {
      await app.close();
      client.close();
    }
  });

  it('rejects model selection when the model is not installed', async () => {
    const { client, db } = await openDatabase(':memory:');
    const provider = new LocalTestProvider();
    const app = buildApp({ ollama: provider, conversations: new ConversationService(db, provider) });
    try {
      const response = await app.inject({ method: 'POST', url: '/conversations', payload: { model: 'missing-model' } });
      expect(response.statusCode).toBe(409);
      expect(response.json().error).toBe('model_unavailable');
    } finally {
      await app.close();
      client.close();
    }
  });

  it('retries a failed response without duplicating the user message', async () => {
    const { client, db } = await openDatabase(':memory:');
    const provider = new LocalTestProvider();
    const app = buildApp({ ollama: provider, conversations: new ConversationService(db, provider) });
    try {
      const created = await app.inject({ method: 'POST', url: '/conversations', payload: { model: 'llama3.2:3b' } });
      const id = (created.json().conversation as { id: string }).id;
      provider.failNext = true;
      const failed = await app.inject({ method: 'POST', url: `/conversations/${id}/messages/stream`, payload: { content: 'Retry me' } });
      expect(failed.body).toContain('event: error');
      const retried = await app.inject({ method: 'POST', url: `/conversations/${id}/messages/stream`, payload: { content: 'Retry me', retry: true } });
      expect(retried.body).toContain('event: done');
      const history = await app.inject({ method: 'GET', url: `/conversations/${id}` });
      expect(history.json().messages.map((message: { role: string }) => message.role)).toEqual(['user', 'assistant']);
    } finally {
      await app.close();
      client.close();
    }
  });
});
