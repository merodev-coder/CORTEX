import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { CortexDatabase } from '../db/client.js';
import { conversations, tasks } from '../db/schema.js';

export type TaskState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type TaskRecord = typeof tasks.$inferSelect;
export interface TaskOutcome { result?: string; errorCode?: string }

const transitions: Record<TaskState, ReadonlySet<TaskState>> = {
  pending: new Set(['running', 'cancelled']),
  running: new Set(['completed', 'failed', 'cancelled']),
  completed: new Set(),
  failed: new Set(),
  cancelled: new Set(),
};

export class TaskNotFoundError extends Error {
  constructor(id: string) {
    super(`Task ${id} was not found`);
    this.name = 'TaskNotFoundError';
  }
}

export class TaskConversationNotFoundError extends Error {
  constructor() {
    super('Task conversation was not found');
    this.name = 'TaskConversationNotFoundError';
  }
}

export class InvalidTaskTransitionError extends Error {
  constructor(from: TaskState, to: TaskState) {
    super(`Cannot transition a task from ${from} to ${to}`);
    this.name = 'InvalidTaskTransitionError';
  }
}

export class TaskService {
  constructor(private readonly db: CortexDatabase) {}

  async create(description: string, conversationId: string | null = null): Promise<TaskRecord> {
    if (conversationId) {
      const [conversation] = await this.db.select({ id: conversations.id }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
      if (!conversation) throw new TaskConversationNotFoundError();
    }
    const now = new Date();
    const task = {
      id: randomUUID(),
      conversationId,
      description,
      state: 'pending' as const,
      result: null,
      errorCode: null,
      startedAt: null,
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.insert(tasks).values(task);
    return task;
  }

  async createMany(descriptions: string[], conversationId: string | null = null): Promise<TaskRecord[]> {
    if (descriptions.length < 1 || descriptions.length > 12) throw new Error('A task batch must contain 1 to 12 tasks');
    if (conversationId) {
      const [conversation] = await this.db.select({ id: conversations.id }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
      if (!conversation) throw new TaskConversationNotFoundError();
    }
    const now = Date.now();
    const records = descriptions.map((description, index) => {
      const createdAt = new Date(now - index);
      return {
        id: randomUUID(),
        conversationId,
        description,
        state: 'pending' as const,
        result: null,
        errorCode: null,
        startedAt: null,
        finishedAt: null,
        createdAt,
        updatedAt: createdAt,
      };
    });
    const inserted = await this.db.insert(tasks).values(records).returning();
    const byId = new Map(inserted.map((record) => [record.id, record]));
    return records.map((record) => {
      const saved = byId.get(record.id);
      if (!saved) throw new Error('A planned task was not returned after insert');
      return saved;
    });
  }

  async list(): Promise<TaskRecord[]> {
    return this.db.select().from(tasks).orderBy(desc(tasks.updatedAt), desc(tasks.createdAt));
  }

  async get(id: string): Promise<TaskRecord> {
    const [task] = await this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    if (!task) throw new TaskNotFoundError(id);
    return task;
  }

  async transition(id: string, nextState: TaskState, outcome: TaskOutcome = {}): Promise<TaskRecord> {
    const [current] = await this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    if (!current) throw new TaskNotFoundError(id);
    if (!transitions[current.state].has(nextState)) {
      throw new InvalidTaskTransitionError(current.state, nextState);
    }

    const now = new Date();
    const terminal = nextState === 'completed' || nextState === 'failed' || nextState === 'cancelled';
    const [updated] = await this.db.update(tasks)
      .set({
        state: nextState,
        updatedAt: now,
        startedAt: nextState === 'running' ? current.startedAt ?? now : current.startedAt,
        finishedAt: terminal ? now : null,
        result: nextState === 'completed' ? outcome.result ?? null : null,
        errorCode: nextState === 'failed' ? outcome.errorCode ?? 'task_failed' : null,
      })
      .where(and(eq(tasks.id, id), eq(tasks.state, current.state)))
      .returning();
    if (!updated) throw new InvalidTaskTransitionError(current.state, nextState);
    return updated;
  }

  async recoverInterrupted(): Promise<number> {
    const now = new Date();
    const interrupted = await this.db.update(tasks)
      .set({ state: 'failed', errorCode: 'interrupted_by_restart', finishedAt: now, updatedAt: now })
      .where(eq(tasks.state, 'running'))
      .returning({ id: tasks.id });
    return interrupted.length;
  }
}
