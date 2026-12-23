import { describe, expect, it } from 'vitest';
import { OllamaProvider } from './ollama-provider.js';
import { ProviderResponseError } from './provider.js';

describe('OllamaProvider', () => {
  it('only accepts loopback HTTP endpoints', () => {
    expect(() => new OllamaProvider({ baseUrl: 'https://localhost:11434' })).toThrow();
    expect(() => new OllamaProvider({ baseUrl: 'http://192.168.1.4:11434' })).toThrow();
  });

  it('lists local models and sends a non-streaming chat request', async () => {
    const calls: Array<{ url: string; body?: string }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = typeof init?.body === 'string' ? init.body : undefined;
      calls.push(body === undefined ? { url } : { url, body });
      if (url.endsWith('/api/tags')) {
        return Response.json({ models: [{ name: 'qwen-local' }] });
      }
      return Response.json({ message: { content: 'Hello locally.' } });
    };
    const provider = new OllamaProvider({ fetchImpl });

    await expect(provider.listModels()).resolves.toEqual(['qwen-local']);
    await expect(provider.chat({ model: 'qwen-local', messages: [{ role: 'user', content: 'Hi' }] }))
      .resolves.toBe('Hello locally.');
    expect(calls[1]?.body).toContain('"stream":false');
  });

  it('rejects malformed provider responses', async () => {
    const provider = new OllamaProvider({ fetchImpl: async () => Response.json({ message: {} }) });
    await expect(provider.chat({ model: 'qwen-local', messages: [{ role: 'user', content: 'Hi' }] }))
      .rejects.toBeInstanceOf(ProviderResponseError);
  });
});
