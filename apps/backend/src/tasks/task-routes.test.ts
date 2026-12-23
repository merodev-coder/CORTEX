import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { openDatabase } from '../db/client.js';
import { TaskService } from './task-service.js';

describe('task API', () => {
  const database = openDatabase(':memory:');
  let closeDatabase: (() => void) | undefined;
  let app: ReturnType<typeof buildApp> | undefined;

  afterEach(async () => {
    if (app) await app.close();
    if (closeDatabase) closeDatabase();
    app = undefined;
    closeDatabase = undefined;
  });

  it('creates tasks and enforces valid state transitions', async () => {
    const { client, db } = await database;
    closeDatabase = () => client.close();
    app = buildApp({ tasks: new TaskService(db) });

    const created = await app.inject({ method: 'POST', url: '/tasks', payload: { description: 'Build workspace' } });
    expect(created.statusCode).toBe(201);
    const task = created.json().task as { id: string; state: string };
    expect(task.state).toBe('pending');

    const invalid = await app.inject({ method: 'PATCH', url: `/tasks/${task.id}/state`, payload: { state: 'completed' } });
    expect(invalid.statusCode).toBe(409);

    const started = await app.inject({ method: 'PATCH', url: `/tasks/${task.id}/state`, payload: { state: 'running' } });
    expect(started.statusCode).toBe(200);
    expect(started.json().task.state).toBe('running');
  });
});
