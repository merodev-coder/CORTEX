import { describe, expect, it } from 'vitest';
import { openDatabase } from './client.js';

describe('local database', () => {
  it('creates and migrates a local database on open', async () => {
    const { client, db } = await openDatabase(':memory:');
    try {
      const result = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
      const tables = result.rows.map((row) => row.name);
      expect(tables).toContain('conversations');
      expect(tables).toContain('tasks');
      expect(db).toBeDefined();
    } finally {
      await client.close();
    }
  });
});
