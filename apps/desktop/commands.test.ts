import {desktopCommand,appMatches} from './src/desktop-command.js';
import {editorCommand} from './src/editor-command.js';
import {resolveEditor,editorUnchanged} from './src/main/editor.js';
import {renameItem} from './src/main/rename.js';
import {projectPlan} from './src/project-request.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,mkdir,rm,writeFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {existingEdit,needsChatModel,literalRequest,followUp,browserCommand,fileCommand,actionRequest,location,folderPhrase} from './src/commands.js';
import {folderPlan} from './src/folder-request.js';
import {WorkspaceFileService} from './src/main/workspaces.js';
import {replaceText,appendLine,saveRequest,generatedText,starter} from './src/main/code-file.js';

test('browser follow-ups inherit a successful launch and allow an explicit override',()=>{
  const brave=browserCommand('open Brave')?.browser;
  assert.deepEqual(browserCommand('Search up YouTube.com.',brave),{browser:'Brave',url:'https://www.youtube.com/'});
  assert.equal(browserCommand('Search up TypeScript',brave)?.url,'https://search.brave.com/search?q=TypeScript');
  assert.equal(browserCommand('go to github.com in Chrome',brave)?.browser,'Chrome');
  assert.equal(browserCommand('open app.js',brave),undefined);
  assert.equal(browserCommand('search my files',brave),undefined);
  assert.equal(needsChatModel('Search up YouTube.com'),false);
});

test('editor commands route before app launch and request AI only for code generation',()=>{
  assert.equal(folderPlan('Create a JavaScript folder')?.name,'JavaScript');
  assert.equal(fileCommand('Create a JavaScript folder'),undefined);
  assert.equal(editorCommand('Open that folder in Visual Studio Code')?.kind,'folder');
  assert.equal(editorCommand('Open that file in VS Code and edit it and add 100 lines of code')?.edit,'edit it and add 100 lines of code');
  assert.equal(editorCommand('Open VS Code and open app dot js')?.name,'app.js');
  assert.equal(editorCommand('Hey Pixel, improve this code.')?.kind,'current');
  assert.equal(editorCommand('How can I open this file in VS Code?'),undefined);
  assert.equal(needsChatModel('Open that folder in VS Code'),false);
  assert.equal(needsChatModel('Open that file in VS Code and edit it'),true);
});

test('saved active tab stays in scope and a switch or wrong line count cancels the edit',async t=>{
  const dir=await mkdtemp(resolve('.pixel-editor-'));
  const old=process.env.LOCALAPPDATA;
  t.after(async()=>{
    if(old===undefined)delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=old;
    await rm(dir,{recursive:true,force:true});
  });
  process.env.LOCALAPPDATA=dir;
  const store=new WorkspaceFileService(join(dir,'grants.json'));
  await store.initialize();
  const root=join(dir,'code');
  await mkdir(root);
  await store.setPersonal([root]);
  const grants=store.listWorkspaces(),grant=grants[0];
  const file=join(root,'app.js');
  await writeFile(file,'original');
  await mkdir(join(dir,'PixelEditorLink'));
  const publish=(path:string,dirty=false)=>writeFile(join(dir,'PixelEditorLink',process.pid+'.json'),
    JSON.stringify({path,dirty,version:1,focused:1}));
  const resolveTab=()=>resolveEditor(store,editorCommand('Improve this code')!,grants,undefined,{},null);
  await publish(join(dir,'outside.js'));
  assert.match(String(await resolveTab()),/Allow/);
  await publish(file,true);
  assert.match(String(await resolveTab()),/Save/);
  await publish(file);
  const item=await resolveTab();
  assert.ok(typeof item!=='string');
  assert.equal(item.path,'app.js');
  const save=(lines?:number)=>saveRequest(store,grant,'app.js',{name:'app.js',edit:true,content:true},
    async()=>'\x60\x60\x60js\noriginal\nupdated\n\x60\x60\x60',async()=>true,()=>true,'',undefined,()=>editorUnchanged(item),lines);
  assert.match(await save(100),/Original unchanged/);
  await publish(join(root,'other.js'));
  assert.match(await save(),/Editor changed/);
  assert.equal(await readFile(file,'utf8'),'original');
  await publish(file);
  assert.match(await save(1),/^Updated/);
});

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

test('quoted text is data, not a second request or a location',()=>{
  const literal=literalRequest('Create notes.txt containing "Open Brave and make a folder in Documents"');
  assert.equal(literal?.value,'Open Brave and make a folder in Documents');
  assert.equal(literal?.command.name,'notes.txt');
  assert.equal(location(literal!.request).place,undefined);
  assert.deepEqual(followUp('Append “ship tomorrow” to it.'),{kind:'append',value:'ship tomorrow'});
  assert.equal(followUp('can you undo my last edit?')?.kind,'undo');
  assert.equal(followUp('Show it in Explorer')?.kind,'show');
  assert.equal(followUp('How do I undo the last edit?'),undefined);
});

test('undo preserves original bytes, refuses external changes and rechecks exclusions',async t=>{
  const dir=await mkdtemp(resolve('.pixel-history-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const files=new WorkspaceFileService(join(dir,'policy.json'));
  const root=join(dir,'files');
  await mkdir(root);
  await files.initialize();
  await files.setPersonal([root]);
  const grant=files.listWorkspaces()[0];
  const file=join(root,'notes.txt');
  const initial='\ufeffFirst\r\nSecond';
  const active=()=>true;
  const confirm=async()=>assert.fail('No prompt expected');
  const undo=()=>files.undoLastEdit(confirm,active);
  const append=()=>appendLine(files,grant,'notes.txt','Third',confirm,active);
  await writeFile(file,initial);
  await append();
  assert.equal(await readFile(file,'utf8'),initial+'\r\nThird\r\n');
  assert.match(await undo(),/^Restored/);
  assert.equal(await readFile(file,'utf8'),initial);
  assert.match(await undo(),/^No file/);
  await append();
  await writeFile(file,'manual');
  assert.match(await undo(),/changed/);
  assert.equal(await readFile(file,'utf8'),'manual');
  assert.deepEqual(await readdir(root),['notes.txt']);
  await files.protect([file]);
  assert.match(await undo(),/^No file/);
  await assert.rejects(append(),/Protected/);
});

test('editing leaves the original intact if the file changes while AI is generating',async t=>{
  const dir=await mkdtemp(resolve('.pixel-edit-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const files=new WorkspaceFileService(join(dir,'grants.json'));
  await files.initialize();
  const grant=await files.grantDirectory(dir);
  const path=join(dir,'main.js');
  await writeFile(path,'original');
  const result=await saveRequest(files,grant,'main.js',fileCommand('Replace main.js with a demo')!,
    async()=>{await writeFile(path,'changed');return '\x60\x60\x60js\nconsole.log(1);\n\x60\x60\x60';},async()=>true,()=>true);
  assert.match(result,/File changed/);
  assert.equal(await readFile(path,'utf8'),'changed');
});
test('offline templates and named file lists do not need a model',()=>{
  for(const phrase of ['Create a Node.js project called orchard on my Desktop','Make a Python project named utilities','Show it in Explorer','Undo my last edit','Create a file named todo.txt containing "Monday"']){
    assert.ok(actionRequest(phrase),phrase);
    assert.equal(needsChatModel(phrase),false,phrase);
  }
  const js=projectPlan('Create a Node.js project named orchard')!;
  assert.equal(fileCommand('Create a Node.js project named orchard on my Desktop'),undefined);
  assert.deepEqual(js.files.map(f=>f.name),['index.js','package.json','index.test.js','README.md']);
  assert.equal(JSON.parse(js.files[1].content).private,true);
  assert.equal(projectPlan('How can I make a Python project?'),undefined);
  assert.equal(projectPlan('Create a Python project named ../outside'),undefined);
  const plan=folderPlan('Create a folder named zoo with a JavaScript file, a CSS file, and an HTML file');
  assert.deepEqual(plan?.files.map(f=>f.name),['script.js','styles.css','index.html']);
});

test('spoken browser and current-file commands route locally',()=>{
  for(const command of ['Open Brave browser and search up YouTube.','Yeah, open Brave browser and search up YouTube','Open Brave, then search up You Tube']){
    assert.deepEqual(browserCommand(command),{browser:'Brave',url:'https://www.youtube.com/'});
    assert.equal(needsChatModel(command),false);
  }
  assert.equal(browserCommand('Open Brave browser and search up YouTube for CSS grid')?.url,'https://www.youtube.com/results?search_query=CSS%20grid');
  assert.equal(existingEdit('Edit that file and add a greeting function')?.target.last,true);
  assert.equal(existingEdit('Put some JavaScript code in it')?.operation.kind,'generate');
  assert.deepEqual(existingEdit('Change hello to goodbye in notes dot txt')?.operation,{kind:'replace',find:'hello',value:'goodbye'});
  assert.equal(existingEdit('Append a second line to notes.txt')?.operation.kind,'append');
  assert.equal(existingEdit('How do I edit this file?'),undefined);
  assert.equal(existingEdit('Create a file in the hi folder and put JavaScript in it'),undefined);
  assert.equal(existingEdit('Edit ../secret.txt and add this'),undefined);
  assert.equal(needsChatModel('Edit that file and change hello to goodbye'),false);
  assert.equal(needsChatModel('Edit script.js to add a function'),true);
});

test('literal changes, generated changes and undo operate on the checked contents',async t=>{
  const dir=await mkdtemp(resolve('.pixel-replace-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const files=new WorkspaceFileService(join(dir,'grants.json'));
  await files.initialize();
  const grant=await files.grantDirectory(dir);
  const path=join(dir,'app.js');
  const yes=()=>true,confirm=async()=>true;
  await writeFile(path,'// title\nconst x = 1;\n');
  const swap=(find:string,value:string)=>replaceText(files,grant,'app.js',find,value,confirm,yes);
  assert.match(await swap('title','demo'),/^Updated/);
  assert.match(await swap('missing','oops'),/not found/);
  const cmd=fileCommand('Edit app.js and add a function')!;
  const reply=await saveRequest(files,grant,'app.js',cmd,async original=>{
    assert.equal(original,'// demo\nconst x = 1;\n');
    return '\x60\x60\x60js\n'+original+'function getX(){return x;}\n\x60\x60\x60';
  },confirm,yes);
  assert.match(reply,/^Updated/);
  assert.match(await readFile(path,'utf8'),/function getX/);
  await files.undoLastEdit(confirm,yes);
  assert.equal(await readFile(path,'utf8'),'// demo\nconst x = 1;\n');
  assert.match(await swap(' ','-'),/More than one/);
});

test('route misheard Brave, registered apps and Paint without a model',()=>{
  assert.deepEqual(desktopCommand('List buttons in Calculator'),{kind:'buttons',app:'Calculator'});
  assert.deepEqual(desktopCommand('Press the Seven button in Calculator'),{kind:'press',app:'Calculator',label:'Seven'});
  for(const text of ['Open Prave and search up YouTube','Open the Prave browser and search You Tube','Hey Pixel, open Brave, and then look up YouTube.']){
    assert.deepEqual(browserCommand(text),{browser:'Brave',url:'https://www.youtube.com/'});
    assert.equal(needsChatModel(text),false);
  }
  assert.deepEqual(desktopCommand('Open the Paint app'),{kind:'paint'});
  assert.deepEqual(desktopCommand('Draw a face'),{kind:'sketch',shape:'face'});
  assert.deepEqual(desktopCommand('Open Paint and draw a cat face'),{kind:'sketch',shape:'cat'});
  assert.equal(desktopCommand('How do I open Notepad?'),undefined);
  assert.equal(desktopCommand('Start a Python project called Nova'),undefined);
  assert.deepEqual(appMatches('VS Code',['Word','Visual Studio Code']),['Visual Studio Code']);
  assert.deepEqual(appMatches('Word & calc',['Word','Calculator']),[]);
  assert.deepEqual(appMatches('note',['Notepad']),[]);
  assert.equal(needsChatModel('Open Calculator'),false);
});

test('rename preserves extensions, follow-up and undo, rejects collisions and protection bypasses',async t=>{
  const dir=await mkdtemp(resolve('.pixel-rename-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const files=new WorkspaceFileService(join(dir,'grants.json'));
  await files.initialize();
  const root=join(dir,'Desktop');
  await mkdir(root);
  await files.setPersonal([root]);
  const grant=files.listWorkspaces()[0],id=grant.id;
  await files.createFolder(id,'hi');
  const path=join('hi','draft.txt');
  await files.createFile(id,path,'Hello');
  const context={last:{id,base:'',name:'hi'},lastFile:{id,path}};
  const yes=()=>true,confirm=async()=>assert.fail('No confirmation expected');
  const rename=(text:string)=>renameItem(files,text,context,{grant,base:''},false,confirm,yes);
  await appendLine(files,grant,path,'World',confirm,yes);
  assert.match(await rename('rename the file draft dot txt to notes'),/^Renamed/);
  assert.match(await rename('rename that folder to Work'),/^Renamed/);
  assert.equal(context.lastFile.path,join('Work','notes.txt'));
  assert.match(await files.undoLastEdit(confirm,yes),/^Restored/);
  assert.equal(await readFile(join(root,'Work','notes.txt'),'utf8'),'Hello');
  await files.createFile(id,'Work/exists.txt','keep');
  assert.match(await rename('rename notes.txt to exists.txt'),/taken/);
  assert.match(await rename('rename notes.txt to unsafe.exe'),/extension/);
  assert.match(await rename('rename that file to ../outside'),/Try/);
  await files.protect([join(root,'Work','notes.txt')]);
  await assert.rejects(rename('rename that folder to Other'),/Protected/);
});

test('route browser names, queries and destinations independently',()=>{
  for(const [browser,name,host] of [['Chrome','Google Chrome','www.google.com'],['Edge','Microsoft Edge','www.bing.com'],['Firefox','Mozilla Firefox','www.google.com'],['Brave','Brave','search.brave.com']]){
    assert.deepEqual(browserCommand('Open '+browser),{browser,url:''});
    assert.deepEqual(browserCommand('Please launch '+name+' browser and search up jazz & blues'),{browser,url:'https://'+host+'/search?q=jazz%20%26%20blues'});
    assert.deepEqual(browserCommand('Open YouTube in '+browser),{browser,url:'https://www.youtube.com/'});
    assert.deepEqual(browserCommand('Go to github.com using '+browser),{browser,url:'https://github.com/'});
    assert.equal(browserCommand('Open '+browser+' and go to file:///secret'),undefined);
    assert.equal(needsChatModel('Search YouTube for cats in '+browser),false);
  }
});
