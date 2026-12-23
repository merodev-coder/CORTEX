import { randomUUID } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export interface WorkspaceGrant {
  id: string;
  root: string;
}

export class WorkspaceAccessError extends Error {
  constructor(message = 'Path is outside the granted workspace') {
    super(message);
    this.name = 'WorkspaceAccessError';
  }
}

function isWithinRoot(root: string, candidate: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot === '' || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== '..' && !isAbsolute(pathFromRoot));
}

export class WorkspaceManager {
  private readonly grants = new Map<string, WorkspaceGrant>();

  async grant(directory: string): Promise<WorkspaceGrant> {
    const root = await realpath(resolve(directory));
    if (!(await stat(root)).isDirectory()) throw new WorkspaceAccessError('Workspace grant must be a directory');
    const grant = { id: randomUUID(), root };
    this.grants.set(grant.id, grant);
    return grant;
  }

  revoke(id: string): boolean {
    return this.grants.delete(id);
  }

  async resolvePath(workspaceId: string, requestedPath: string, allowMissing = false): Promise<string> {
    const grant = this.grants.get(workspaceId);
    if (!grant) throw new WorkspaceAccessError('Workspace is not granted');
    if (isAbsolute(requestedPath)) throw new WorkspaceAccessError('Absolute paths are not accepted');

    const candidate = resolve(grant.root, requestedPath);
    if (!isWithinRoot(grant.root, candidate)) throw new WorkspaceAccessError();

    try {
      const canonical = await realpath(candidate);
      if (!isWithinRoot(grant.root, canonical)) throw new WorkspaceAccessError();
      return canonical;
    } catch (error) {
      if (!allowMissing || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const existingParent = await this.nearestExistingParent(dirname(candidate), grant.root);
      if (!isWithinRoot(grant.root, existingParent)) throw new WorkspaceAccessError();
      return candidate;
    }
  }

  private async nearestExistingParent(directory: string, root: string): Promise<string> {
    let current = directory;
    while (isWithinRoot(root, current)) {
      try {
        return await realpath(current);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        const parent = dirname(current);
        if (parent === current) break;
        current = parent;
      }
    }
    throw new WorkspaceAccessError();
  }
}
