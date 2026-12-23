import { z } from 'zod';
import type { AIProvider, ChatMessage } from './provider.js';
import { ProviderResponseError, ProviderUnavailableError } from './provider.js';

const modelListResponse = z.object({ models: z.array(z.object({ name: z.string().min(1) })) });
const chatResponse = z.object({ message: z.object({ content: z.string() }) });
const chatRequest = z.object({
  model: z.string().trim().min(1).max(200),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().max(16_000),
  }).strict()).min(1).max(100),
}).strict();

export interface OllamaProviderOptions {
  baseUrl?: string;
  timeoutMs?: number;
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
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaProviderOptions = {}) {
    this.baseUrl = localBaseUrl(options.baseUrl ?? process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434');
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    const payload = await this.request('/api/tags', { method: 'GET' }, signal);
    const parsed = modelListResponse.safeParse(payload);
    if (!parsed.success) throw new ProviderResponseError('Ollama returned an invalid model list');
    return parsed.data.models.map((model) => model.name);
  }

  async chat(input: { model: string; messages: ChatMessage[]; signal?: AbortSignal }): Promise<string> {
    const parsedInput = chatRequest.safeParse({ model: input.model, messages: input.messages });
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

  private async request(path: string, init: RequestInit, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await this.fetchImpl(new URL(path, this.baseUrl), { ...init, signal: combined });
      if (!response.ok) {
        if (response.status >= 500) throw new ProviderUnavailableError(`Ollama returned HTTP ${response.status}`);
        throw new ProviderResponseError(`Ollama rejected the request with HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (error instanceof ProviderResponseError || error instanceof ProviderUnavailableError) throw error;
      if (signal?.aborted) throw error;
      throw new ProviderUnavailableError('Ollama is unavailable on this device', { cause: error });
    }
  }
}
