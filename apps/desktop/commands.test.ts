import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,mkdir,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {browserCommand,fileCommand,actionRequest,location,folderPhrase} from './src/commands.js';
import {folderPlan} from './src/folder-request.js';
import {WorkspaceFileService} from './src/main/workspaces.js';
import {saveRequest,generatedText,starter} from './src/main/code-file.js';

test('route direct requests and preserve chat questions',()=>{
  const folder='Create a folder in the desktop with the name hi.';
  assert.equal(location(folder).place,'desktop');
  assert.equal(folderPlan(folderPhrase(folder))?.name,'hi');
  assert.equal(actionRequest('How do I create a file named app.js?'),false);
  assert.equal(fileCommand('create ../outside.js'),undefined);
  assert.equal(fileCommand('write a tutorial about app.js'),undefined);
  assert.equal(browserCommand('Open Brave and search for YouTube.')?.url,'https://www.youtube.com/');
  assert.equal(browserCommand('Open Brave and search YouTube for jazz & blues')?.url,'https://www.youtube.com/results?search_query=jazz%20%26%20blues');
  assert.equal(browserCommand('Open Brave and run cmd'),undefined);
  assert.equal(generatedText("I can't create files."),'');
});

test('personal permission persists, create protects existing files and exclusions apply before generation',async t=>{
  const dir=await mkdtemp(resolve('.pixel-action-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=join(dir,'grants.json'),desktop=join(dir,'Desktop');
  await mkdir(desktop);
  const first=new WorkspaceFileService(store);
  await first.initialize();
  await first.setPersonal([desktop]);
  const files=new WorkspaceFileService(store);
  await files.initialize();
  const grant=files.listWorkspaces()[0];
  assert.ok(files.askedPersonal&&grant.personal&&grant.quickCreate);
  const command=fileCommand('Create a file in the hi folder and name it script dot JS and put some JavaScript code in it.')!;
  assert.deepEqual(command,{name:'script.js',folder:'hi',edit:false,content:true});
  await files.createFolder(grant.id,'hi');
  const path='hi/script.js';
  let calls=0;
  const run=(edit=false)=>saveRequest(files,grant,path,{...command,edit},async()=>{
    calls++;
    return "Here is the file:\n```js\nconsole.log("+calls+");\n```";
  },async()=>assert.fail('Unnecessary prompt'),()=>true);
  assert.match(await run(),/^Created/);
  assert.match(await run(),/already exists/);
  assert.equal(await readFile(join(desktop,path),'utf8'),'console.log(1);\n');
  assert.match(await run(true),/^Updated/);
  await files.protect([join(desktop,'hi')]);
  assert.match(await run(true),/protected/);
  assert.equal(calls,2);
  await files.setPersonal([]);
  assert.equal(files.listWorkspaces().length,0);
});
test('spoken file requests can omit names without losing the destination',()=>{
  for(const phrase of [
    'Create a JavaScript file in the hi folder with some random code.',
    'Make a file in the hi folder and put some JavaScript code in it',
    'In the hi folder, create a file with some JavaScript',
    'Save some JavaScript in a new file in the hi folder'
  ])assert.deepEqual(fileCommand(phrase),{name:'script.js',folder:'hi',content:true,edit:false},phrase);
  assert.equal(fileCommand('Create a file in that folder')?.folder,'same');
  assert.equal(fileCommand('Create a JavaScript file called demo')?.name,'demo.js');
  assert.equal(fileCommand('Create a Python file in that folder')?.name,'script.py');
  assert.equal(fileCommand('Make a file explorer'),undefined);
  assert.equal(fileCommand('Create a file named evil.exe'),undefined);
  assert.equal(fileCommand('Edit a JavaScript file'),undefined);
  const sample='Create a file with random JavaScript code';
  assert.match(starter(sample,fileCommand(sample)!),/console.log/);
});

test('extract only the matching source from a multi-language reply',()=>{
  const block=(lang:string,code:string)=>'\x60\x60\x60'+lang+'\n'+code+'\n\x60\x60\x60';
  const code=block('javascript','console.log(42);');
  const reply=['Copy this example:',code,'Run this:',block('bash','node example.js'),block('html','<html></html>')].join('\n');
  assert.equal(generatedText(reply,'example.js'),'console.log(42);\n');
  assert.equal(generatedText(reply,'example.py'),'');
  assert.equal(generatedText(reply+'\n'+code,'example.js'),'');
});
