import { createHash } from 'node:crypto';
import { z } from 'zod';
import { type AIProvider, ProviderResponseError, ProviderUnavailableError } from './provider.js';

export const connectionInput = z.object({
  url: z.string().trim().max(2048).url(),
  model: z.string().trim().min(1).max(128).regex(/^[\w./:@+-]+$/),
  key: z.string().trim().max(4096).regex(/^[\x21-\x7e]*$/),
  consent: z.literal(true)
}).strict();

export function chatUrl(value: string) {
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || !url.hostname) throw new Error('Invalid endpoint');
  url.pathname = url.pathname.replace(/\/+$/, '');
  if (!url.pathname.endsWith('/chat/completions')) {
    url.pathname = (url.pathname === '/' ? '/v1' : url.pathname) + '/chat/completions';
  }
  return url;
}

type Request = Parameters<AIProvider['chat']>[0];
const result = z.object({ choices: z.array(z.object({
  message: z.object({ content: z.string().trim().min(1).max(128000) })
})).min(1) });

export class Connection implements AIProvider {
  private active?: { url: URL; model: string; key: string; alias: string };
  private lifetime = new AbortController();
  constructor(private readonly local: AIProvider, private readonly request = fetch) {}
  get id() { return this.active ? 'compatible' : this.local.id; }
  get info() {
    const a = this.active;
    return a ? { origin: a.url.origin, alias: a.alias, model: a.model } : null;
  }
  configure(input: unknown) {
    if (input === null) {
      this.lifetime.abort();
      delete this.active;
      return;
    }
    const { model, key, url: value } = connectionInput.parse(input);
    const url = chatUrl(value);
    // A conversation cannot silently follow a model name to a different endpoint.
    const alias = 'api:' + createHash('sha256').update(url.href).digest('hex').slice(0,24) + ':' + model;
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.active = { url, model, key, alias };
  }
  async listModels(signal?: AbortSignal) {
    if (this.active) return [this.active.alias];
    return (await this.local.listModels(signal)).filter(name => !name.startsWith('api:'));
  }
  async chat(input: Request): Promise<string> {
    const endpoint = this.active;
    if (!endpoint && !input.model.startsWith('api:')) return this.local.chat(input);
    if (!endpoint || input.model !== endpoint.alias) throw new ProviderResponseError('Start a chat for this provider');
    const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(90000), ...(input.signal ? [input.signal] : [])]);
    try {
      const response = await this.request(endpoint.url, {
        method:'POST', redirect:'error', signal,
        headers:{ 'Content-Type':'application/json', ...(endpoint.key ? {Authorization:'Bearer ' + endpoint.key} : {}) },
        body: JSON.stringify({model:endpoint.model, messages:input.messages, stream:false,
          ...(input.format ? {response_format:{type:'json_object'}} : {})})
      });
      if (!response.ok || !response.body) throw new ProviderResponseError('API request rejected',response.status);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = '', size = 0;
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 1048576) { await reader.cancel(); throw new ProviderResponseError('Response too large'); }
        text += decoder.decode(value,{stream:true});
      }
      const parsed = result.safeParse(JSON.parse(text + decoder.decode()));
      if (!parsed.success) throw new ProviderResponseError('Invalid chat response');
      return parsed.data.choices[0]!.message.content;
    } catch(error) {
      input.signal?.throwIfAborted();
      if (error instanceof ProviderResponseError) throw error;
      throw new ProviderUnavailableError('Check your API connection');
    }
  }
  async *stream(input: Request) {
    if (this.active || input.model.startsWith('api:')) yield await this.chat(input);
    else yield* this.local.stream(input);
  }
}
