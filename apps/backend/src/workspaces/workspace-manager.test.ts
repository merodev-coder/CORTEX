import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WorkspaceAccessError, WorkspaceManager } from './workspace-manager.js';

describe('WorkspaceManager', () => {
  let root: string | undefined;

  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true });
    root = undefined;
  });

  it('allows contained paths and rejects traversal and symlink escapes', async () => {
    root = await mkdtemp(join(process.cwd(), '.workspace-test-'));
    const allowed = join(root, 'allowed');
    const outside = join(root, 'outside');
    await mkdir(allowed);
    await mkdir(outside);
    await writeFile(join(outside, 'secret.txt'), 'secret');
    await symlink(outside, join(allowed, 'linked'), 'junction');

    const manager = new WorkspaceManager();
    const grant = await manager.grant(allowed);
    expect(await manager.resolvePath(grant.id, 'new/file.txt', true)).toBe(join(allowed, 'new', 'file.txt'));
    await expect(manager.resolvePath(grant.id, '../outside/secret.txt')).rejects.toBeInstanceOf(WorkspaceAccessError);
    await expect(manager.resolvePath(grant.id, 'linked/secret.txt')).rejects.toBeInstanceOf(WorkspaceAccessError);
  });
});
