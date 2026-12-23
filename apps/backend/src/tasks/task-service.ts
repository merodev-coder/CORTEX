import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { CortexDatabase } from '../db/client.js';
import { tasks } from '../db/schema.js';

export type TaskState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type TaskRecord = typeof tasks.$inferSelect;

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

export class InvalidTaskTransitionError extends Error {
  constructor(from: TaskState, to: TaskState) {
    super(`Cannot transition a task from ${from} to ${to}`);
    this.name = 'InvalidTaskTransitionError';
  }
}

export class TaskService {
  constructor(private readonly db: CortexDatabase) {}

  async create(description: string): Promise<TaskRecord> {
    const now = new Date();
    const task = {
      id: randomUUID(),
      conversationId: null,
      description,
      state: 'pending' as const,
      createdAt: now,
      updatedAt: now,
    };
    await this.db.insert(tasks).values(task);
    return task;
  }

  async list(): Promise<TaskRecord[]> {
    return this.db.select().from(tasks).orderBy(tasks.createdAt);
  }

  async transition(id: string, nextState: TaskState): Promise<TaskRecord> {
    const [current] = await this.db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    if (!current) throw new TaskNotFoundError(id);
    if (!transitions[current.state].has(nextState)) {
      throw new InvalidTaskTransitionError(current.state, nextState);
    }

    const [updated] = await this.db.update(tasks)
      .set({ state: nextState, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.state, current.state)))
      .returning();
    if (!updated) throw new InvalidTaskTransitionError(current.state, nextState);
    return updated;
  }
}
