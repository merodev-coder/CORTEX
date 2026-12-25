// Offline walkthrough of the production services. No Electron, model, or network.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { buildApp } from './apps/backend/src/app.js';
import { openDatabase } from './apps/backend/src/db/client.js';
import { TaskService } from './apps/backend/src/tasks/task-service.js';
import { WorkspaceFileService } from './apps/desktop/src/main/workspaces.js';
import { projectPlan } from './apps/desktop/src/project-request.js';
import { replaceText } from './apps/desktop/src/main/code-file.js';

async function workspaceDemo(dir: string) {
  const files = new WorkspaceFileService(join(dir, 'grants.json'));
  const root = join(dir, 'workspace');
  await mkdir(root);
  await files.initialize();
  const grant = await files.grantDirectory(root);
  const command = 'Create a Node.js project named Orbit';
  const plan = projectPlan(command);
  assert.ok(plan);
  await files.createFolder(grant.id, plan.name);
  for (const file of plan.files) {
    await files.createFile(grant.id, join(plan.name, file.name), file.content);
  }
  const entries = await files.list(grant.id, plan.name);
  assert.equal(entries.length, 4);
  console.log('> ' + command);
  console.log('  Created ' + entries.map(e => e.name).join(', '));

  const path = join(plan.name, 'index.js');
  const before = await files.fileSnapshot(grant.id, path);
  const approve = async () => true; // Only for this disposable demo directory.
  const active = () => true;
  await replaceText(files, grant, path, 'Hello, ', 'Welcome, ', approve, active);
  assert.match((await files.fileSnapshot(grant.id, path)).toString(), /Welcome,/);
  await files.undoLastEdit(approve, active);
  assert.deepEqual(await files.fileSnapshot(grant.id, path), before);
  console.log('  Edited index.js and restored the original bytes with undo.');
  await files.protect([join(root, path)]);
  await assert.rejects(files.fileSnapshot(grant.id, path), /Protected/);
  console.log('  Protected index.js and verified that a later read was blocked.');
}

async function recoveryDemo(dir: string) {
  process.env.LOG_LEVEL = 'silent';
  const path = join(dir, 'tasks.sqlite');
  const first = await openDatabase(path);
  const token = randomUUID();
  const headers = { authorization: 'Bearer ' + token };
  const app = buildApp({ tasks: new TaskService(first.db), apiToken: token });
  let id: string;
  try {
    assert.equal((await app.inject({ method: 'GET', url: '/tasks' })).statusCode, 401);
    const created = await app.inject({ method: 'POST', url: '/tasks', headers,
      payload: { description: 'Review Orbit before release' } });
    assert.equal(created.statusCode, 201);
    id = created.json().task.id;
    const transition = (state: string) => app.inject({ method: 'PATCH',
      url: '/tasks/' + id + '/state', headers, payload: { state } });
    assert.equal((await transition('completed')).statusCode, 409);
    assert.equal((await transition('running')).statusCode, 200);
    console.log('> Simulate a restart with a task still running');
    console.log('  Rejected an unauthenticated request and an invalid task transition.');
  } finally {
    await app.close();
    first.client.close();
  }
  const second = await openDatabase(path);
  try {
    const tasks = new TaskService(second.db);
    assert.equal(await tasks.recoverInterrupted(), 1);
    assert.equal((await tasks.get(id)).errorCode, 'interrupted_by_restart');
    assert.equal(await tasks.recoverInterrupted(), 0);
    console.log('  Reopened SQLite and marked the interrupted task failed exactly once.');
  } finally {
    second.client.close();
  }
}

if (process.argv[2] === '--database') {
  const dir = process.argv[3];
  assert.ok(dir && /^\.pixel-demo-[\w-]{6}$/.test(dir.slice(resolve('.').length + 1)));
  assert.equal(resolve(dir), join(resolve('.'), dir.slice(resolve('.').length + 1)));
  await recoveryDemo(dir);
} else {
  const dir = await mkdtemp(resolve('.pixel-demo-'));
  try {
    await workspaceDemo(dir);
    // Windows may keep a native SQLite handle open until the process exits.
    execFileSync(process.execPath, ['--import','tsx',fileURLToPath(import.meta.url),'--database',dir], {stdio:'inherit'});
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
