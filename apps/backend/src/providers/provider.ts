export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface AIProvider {
  readonly id: string;
  listModels(signal?: AbortSignal): Promise<string[]>;
  chat(input: { model: string; messages: ChatMessage[]; signal?: AbortSignal; format?: 'json' }): Promise<string>;
  stream(input: { model: string; messages: ChatMessage[]; signal?: AbortSignal }): AsyncIterable<string>;
}

export class ProviderUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ProviderUnavailableError';
  }
}

export class ProviderResponseError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'ProviderResponseError';
  }
}
