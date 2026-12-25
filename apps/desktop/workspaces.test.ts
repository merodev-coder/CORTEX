import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { WorkspaceFileService } from './src/main/workspaces.js';

test('protections survive restart, apply to overlapping grants and block parent operations', async t => {
  const dir = await mkdtemp(resolve('.pixel-test-'));
  t.after(() => rm(dir, {recursive:true,force:true}));
  const config = join(dir,'permissions.json');
  const project = join(dir,'project');
  const nested = join(project,'nested');
  const hidden = join(nested,'private');
  const file = join(nested,'notes.txt');
  await mkdir(hidden,{recursive:true});
  await writeFile(file,'original');
  await writeFile(join(hidden,'private.txt'),'hidden');
  const original = new WorkspaceFileService(config);
  const parent = await original.grantDirectory(project);
  const child = await original.grantDirectory(nested);
  await writeFile(config,JSON.stringify(original.listWorkspaces()));
  const migrated = new WorkspaceFileService(config);
  await migrated.initialize();
  assert.equal(migrated.listWorkspaces()[0].quickCreate,false);
  await migrated.setQuickCreate(parent.id,true);
  await migrated.protect([hidden,file]);
  const service = new WorkspaceFileService(config);
  await service.initialize();
  assert.equal(service.listWorkspaces()[0].quickCreate,true);
  assert.deepEqual(await service.list(child.id),[]);
  assert.deepEqual(await service.search(parent.id,'txt'),[]);
  await assert.rejects(service.inspectionRoot(parent.id),/Protected/);
  await assert.rejects(service.read(child.id,'notes.txt'),/Protected/);
  await assert.rejects(service.write(parent.id,'nested/notes.txt','changed'),/Protected/);
  await assert.rejects(service.createFile(child.id,'private/new.md','bad'),/Protected/);
  await assert.rejects(service.createFolder(child.id,'private/folder'),/Protected/);
  await assert.rejects(service.grantDirectory(hidden),/Protected/);
  await assert.rejects(service.move(parent.id,'nested','archive'),/Protected/);
  await assert.rejects(service.delete(parent.id,'nested'),/Protected/);
  if (process.platform==='win32') {
    await assert.rejects(service.read(child.id,'NOTES.TXT'),/Protected/);
    await assert.rejects(service.write(child.id,'notes.txt:stream','bad'));
  }
  assert.equal(await readFile(file,'utf8'),'original');
  await service.createFile(child.id,'public.md','allowed');
  await service.restore(await realpath(file));
  assert.equal((await service.read(child.id,'notes.txt')).content,'original');
  await assert.rejects(service.list(child.id,'private'),/Protected/);
});

test('sensitive filenames are excluded even inside a granted project',async t=>{
  const dir=await mkdtemp(resolve('.pixel-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const root=join(dir,'project');
  await mkdir(root);
  const files=new WorkspaceFileService(join(dir,'permissions.json'));
  const grant=await files.grantDirectory(root);
  for(const name of ['.env','.env.local','.npmrc','private.pem','token.KEY','.git-credentials']){
    await writeFile(join(root,name),'fixture');
    await assert.rejects(files.fileSnapshot(grant.id,name),/Protected/);
    await assert.rejects(files.validateNewFile(grant.id,name),/Protected/);
  }
  assert.deepEqual(await files.list(grant.id),[]);
  await mkdir(join(root,'.ssh'));
  await assert.rejects(files.grantDirectory(join(root,'.ssh')),/Protected/);
});
