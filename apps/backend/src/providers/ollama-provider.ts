import { z } from 'zod';
import type { AIProvider, ChatMessage } from './provider.js';
import { ProviderResponseError, ProviderUnavailableError } from './provider.js';

const modelListResponse = z.object({ models: z.array(z.object({ name: z.string().min(1) })) });
const chatResponse = z.object({ message: z.object({ content: z.string() }) });
const streamChunk = z.object({ message: z.object({ content: z.string() }), done: z.boolean() });
const chatRequest = z.object({
  model: z.string().trim().min(1).max(200),
  format: z.literal('json').optional(),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().max(16_000),
  }).strict()).min(1).max(100),
}).strict();

export interface OllamaProviderOptions {
  baseUrl?: string;
  timeoutMs?: number;
  modelListTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function localBaseUrl(candidate: string): URL {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch (error) {
    throw new Error('Ollama URL must be a valid local HTTP URL', { cause: error });
  }
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Ollama must use a loopback HTTP address; remote hosts are not allowed in offline mode');
  }
  url.pathname = url.pathname.replace(/\/$/, '');
  url.search = '';
  url.hash = '';
  return url;
}

export class OllamaProvider implements AIProvider {
  readonly id = 'ollama';
  private readonly baseUrl: URL;
  private readonly timeoutMs: number;
  private readonly modelListTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaProviderOptions = {}) {
    this.baseUrl = localBaseUrl(options.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434');
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.modelListTimeoutMs = options.modelListTimeoutMs ?? 10_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    const payload = await this.request('/api/tags', { method: 'GET' }, signal, this.modelListTimeoutMs);
    const parsed = modelListResponse.safeParse(payload);
    if (!parsed.success) throw new ProviderResponseError('Ollama returned an invalid model list');
    return parsed.data.models.map((model) => model.name);
  }

  async chat(input: { model: string; messages: ChatMessage[]; signal?: AbortSignal; format?: 'json' }): Promise<string> {
    const parsedInput = chatRequest.safeParse({ model: input.model, messages: input.messages, ...(input.format ? { format: input.format } : {}) });
    if (!parsedInput.success) throw new ProviderResponseError('Chat request failed validation');
    const payload = await this.request('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...parsedInput.data, stream: false }),
    }, input.signal);
    const parsed = chatResponse.safeParse(payload);
    if (!parsed.success) throw new ProviderResponseError('Ollama returned an invalid chat response');
    return parsed.data.message.content;
  }

  async *stream(input: { model: string; messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string> {
    const parsedInput = chatRequest.safeParse({ model: input.model, messages: input.messages });
    if (!parsedInput.success) throw new ProviderResponseError('Chat request failed validation');
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
    let response: Response;
    try {
      response = await this.fetchImpl(new URL('/api/chat', this.baseUrl), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...parsedInput.data, stream: true }),
        signal,
      });
    } catch (error) {
      if (input.signal?.aborted) throw error;
      throw new ProviderUnavailableError('Ollama is unavailable on this device', { cause: error });
    }
    if (!response.ok) {
      if (response.status >= 500) throw new ProviderUnavailableError(`Ollama returned HTTP ${response.status}`);
      throw new ProviderResponseError(`Ollama rejected the request with HTTP ${response.status}`, response.status);
    }
    if (!response.body) throw new ProviderResponseError('Ollama returned no response stream');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        if (input.signal?.aborted) throw input.signal.reason;
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const parsed = streamChunk.safeParse(JSON.parse(line));
          if (!parsed.success) throw new ProviderResponseError('Ollama returned an invalid stream chunk');
          if (parsed.data.message.content) yield parsed.data.message.content;
          if (parsed.data.done) return;
        }
      }
      if (buffer.trim()) {
        const parsed = streamChunk.safeParse(JSON.parse(buffer));
        if (!parsed.success) throw new ProviderResponseError('Ollama returned an invalid stream chunk');
        if (parsed.data.message.content) yield parsed.data.message.content;
      }
    } catch (error) {
      if (input.signal?.aborted) throw error;
      if (timeout.aborted) throw new ProviderUnavailableError('Ollama response timed out', { cause: error });
      throw error;
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }

  private async request(path: string, init: RequestInit, signal?: AbortSignal, timeoutMs = this.timeoutMs): Promise<unknown> {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await this.fetchImpl(new URL(path, this.baseUrl), { ...init, signal: combined });
      if (!response.ok) {
        if (response.status >= 500) throw new ProviderUnavailableError(`Ollama returned HTTP ${response.status}`);
        throw new ProviderResponseError(`Ollama rejected the request with HTTP ${response.status}`, response.status);
      }
      return await response.json();
    } catch (error) {
      if (error instanceof ProviderResponseError || error instanceof ProviderUnavailableError) throw error;
      const timedOut = timeout.aborted || signal?.aborted;
      const callerCancelled = signal?.aborted
        && !(signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError');
      if (callerCancelled) throw error;
      throw new ProviderUnavailableError(timedOut ? 'Ollama request timed out' : 'Ollama is unavailable on this device', { cause: error });
    }
  }
}
