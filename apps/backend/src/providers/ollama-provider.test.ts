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

  it('parses Ollama NDJSON incrementally and respects cancellation', async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"message":{"content":"one "},"done":false}\n{"message":{"content":"two"},"done":true}\n'));
        controller.close();
      },
    });
    const provider = new OllamaProvider({ fetchImpl: async () => new Response(body) });
    const chunks: string[] = [];
    for await (const chunk of provider.stream({ model: 'llama3.2:3b', messages: [{ role: 'user', content: 'Hi' }] })) chunks.push(chunk);
    expect(chunks).toEqual(['one ', 'two']);

    const controller = new AbortController();
    controller.abort(new Error('stopped'));
    const cancellableProvider = new OllamaProvider({ fetchImpl: async (_input, init) => {
      if (init?.signal?.aborted) throw init.signal.reason;
      return new Response(new ReadableStream<Uint8Array>({ start(stream) { stream.close(); } }));
    } });
    await expect(async () => {
      for await (const _chunk of cancellableProvider.stream({ model: 'llama3.2:3b', messages: [{ role: 'user', content: 'Hi' }], signal: controller.signal })) { /* no-op */ }
    }).rejects.toThrow('stopped');

    const inFlight = new AbortController();
    const activeProvider = new OllamaProvider({ fetchImpl: async (_input, init) => {
      const responseBody = new ReadableStream<Uint8Array>({
        start(stream) {
          stream.enqueue(encoder.encode('{"message":{"content":"first"},"done":false}\n'));
          init?.signal?.addEventListener('abort', () => stream.error(init.signal?.reason), { once: true });
        },
      });
      return new Response(responseBody);
    } });
    const iterator = activeProvider.stream({ model: 'llama3.2:3b', messages: [{ role: 'user', content: 'Hi' }], signal: inFlight.signal })[Symbol.asyncIterator]();
    await expect(iterator.next()).resolves.toMatchObject({ value: 'first', done: false });
    inFlight.abort(new Error('stopped in flight'));
    await expect(iterator.next()).rejects.toThrow('stopped in flight');
  });
});
