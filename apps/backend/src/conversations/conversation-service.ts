import { randomUUID } from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import type { CortexDatabase } from '../db/client.js';
import { conversations, messages } from '../db/schema.js';
import type { AIProvider, ChatMessage } from '../providers/provider.js';

export const DEFAULT_LOCAL_MODEL = process.env.OLLAMA_DEFAULT_MODEL ?? 'llama3.2:3b';
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;

export class ConversationNotFoundError extends Error {
  constructor() { super('Conversation was not found'); this.name = 'ConversationNotFoundError'; }
}
export class ModelUnavailableError extends Error {
  constructor(readonly model: string) { super(`Model ${model} is not installed in Ollama`); this.name = 'ModelUnavailableError'; }
}
export class MessageNotRetryableError extends Error {
  constructor() { super('The last conversation message cannot be retried'); this.name = 'MessageNotRetryableError'; }
}

export class ConversationService {
  constructor(private readonly db: CortexDatabase, private readonly provider: AIProvider) {}

  async list(): Promise<Conversation[]> {
    return this.db.select().from(conversations).orderBy(desc(conversations.updatedAt), desc(conversations.createdAt));
  }

  async get(id: string): Promise<{ conversation: Conversation; messages: Message[] }> {
    const [conversation] = await this.db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
    if (!conversation) throw new ConversationNotFoundError();
    const history = await this.db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(asc(messages.createdAt));
    return { conversation, messages: history };
  }

  async create(model = DEFAULT_LOCAL_MODEL): Promise<Conversation> {
    await this.assertModelAvailable(model);
    const now = new Date();
    const conversation = { id: randomUUID(), title: 'New conversation', model, createdAt: now, updatedAt: now };
    await this.db.insert(conversations).values(conversation);
    return conversation;
  }

  async delete(id: string): Promise<void> {
    const deleted = await this.db.delete(conversations).where(eq(conversations.id, id)).returning({ id: conversations.id });
    if (deleted.length === 0) throw new ConversationNotFoundError();
  }

  async selectModel(id: string, model: string): Promise<Conversation> {
    await this.assertModelAvailable(model);
    const [conversation] = await this.db.update(conversations).set({ model, updatedAt: new Date() })
      .where(eq(conversations.id, id)).returning();
    if (!conversation) throw new ConversationNotFoundError();
    return conversation;
  }

  async appendUserMessage(id: string, content: string): Promise<{ conversation: Conversation; history: ChatMessage[] }> {
    const { conversation, messages: previous } = await this.get(id);
    await this.assertModelAvailable(conversation.model);
    const now = new Date();
    await this.db.insert(messages).values({
      id: randomUUID(), conversationId: id, role: 'user', content, model: null, createdAt: now,
    });
    await this.db.update(conversations).set({
      title: conversation.title === 'New conversation' ? content.replace(/\s+/g, ' ').slice(0, 72) : conversation.title,
      updatedAt: now,
    }).where(eq(conversations.id, id));
    return {
      conversation: { ...conversation, title: conversation.title === 'New conversation' ? content.replace(/\s+/g, ' ').slice(0, 72) : conversation.title, updatedAt: now },
      history: this.limitContext([...previous.map(({ role, content: messageContent }) => ({ role, content: messageContent })), { role: 'user', content }]),
    };
  }

  async saveAssistantMessage(id: string, model: string, content: string): Promise<Message> {
    const message = { id: randomUUID(), conversationId: id, role: 'assistant' as const, content, model, createdAt: new Date() };
    await this.db.insert(messages).values(message);
    await this.db.update(conversations).set({ updatedAt: message.createdAt }).where(eq(conversations.id, id));
    return message;
  }

  async prepareRetry(id: string, content: string): Promise<{ conversation: Conversation; history: ChatMessage[] }> {
    const { conversation, messages: previous } = await this.get(id);
    await this.assertModelAvailable(conversation.model);
    const last = previous.at(-1);
    if (!last || last.role !== 'user' || last.content !== content) throw new MessageNotRetryableError();
    return {
      conversation,
      history: this.limitContext(previous.map(({ role, content: messageContent }) => ({ role, content: messageContent }))),
    };
  }

  private async assertModelAvailable(model: string): Promise<void> {
    const installed = await this.provider.listModels();
    if (!installed.includes(model)) throw new ModelUnavailableError(model);
  }

  private limitContext(history: ChatMessage[]): ChatMessage[] {
    const selected: ChatMessage[] = [];
    let characters = 0;
    for (const message of [...history].reverse()) {
      if (selected.length >= 24 || characters + message.content.length > 32_000) break;
      selected.push(message);
      characters += message.content.length;
    }
    return selected.reverse();
  }
}
