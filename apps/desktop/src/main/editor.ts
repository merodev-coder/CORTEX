import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {cp,mkdir,readdir,readFile,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {basename,isAbsolute,join,relative,sep} from 'node:path';
import {z} from 'zod';
import type {WorkspaceFileService,WorkspaceGrant} from './workspaces.js';
import type {editorCommand} from '../editor-command.js';

type Plan=NonNullable<ReturnType<typeof editorCommand>>;
type Recent={last?:{id:string;base:string;name:string};lastFile?:{id:string;path:string}};
type Item={grant:WorkspaceGrant;path:string;kind:'folder'|'file';snapshot?:string};
const state=z.object({path:z.string().max(4096),focused:z.number().positive(),dirty:z.boolean(),version:z.number()});

export async function connectEditor(review:(s:string)=>Promise<boolean>){
  const root=join(homedir(),'.vscode/extensions');
  const target=join(root,'pixel-local.pixel-editor-0.1.0');
  if(existsSync(target))return 'Pixel Editor Link is installed. Restart VS Code and focus your saved file.';
  if(!await review('Install Pixel Editor Link in your VS Code extensions? It stores the active file path, focus time, document version and unsaved status locally while VS Code runs. No code is shared by the extension.'))return 'Cancelled.';
  await mkdir(root,{recursive:true});
  await cp(join(import.meta.dirname,'../native/editor-bridge'),target,{recursive:true,force:false,errorOnExist:true});
  return 'Installed Pixel Editor Link. Restart VS Code, select a saved file and say “Improve this code”.';
}

async function readEditors(){
  const dir=join(process.env.LOCALAPPDATA!,'PixelEditorLink');
  const names=await readdir(dir).catch(()=>[]);
  const entries=[];
  for(const name of names.filter(n=>/^\d{1,10}\.json$/.test(n))){
    const pid=Number(name.split('.')[0]);
    try{process.kill(pid,0)}catch{continue}
    const file=join(dir,name);
    if((await stat(file)).size>16384)throw Error('Invalid editor metadata');
    const current=state.safeParse(JSON.parse(await readFile(file,'utf8')));
    if(current.success)entries.push({...current.data,pid});
  }
  return entries.sort((a,b)=>b.focused-a.focused);
}

export async function editorUnchanged(item:Item){
  const entries=await readEditors();
  if(item.snapshot&&JSON.stringify(entries[0])!==item.snapshot)return false;
  const file=join(item.grant.root,item.path);
  return !entries.some(e=>e.dirty&&e.path.toLowerCase()===file.toLowerCase());
}

export async function resolveEditor(files:WorkspaceFileService,plan:Plan,grants:WorkspaceGrant[],
  target:{grant:WorkspaceGrant;base:string}|undefined,context:Recent,workspace:string|null):Promise<Item|string>{
  const {last,lastFile}=context;
  if(plan.kind==='unknown')return 'Try “Open that folder in VS Code” or “Open script.js in VS Code”.';
  if(plan.kind==='current'){
    const [current,other]=await readEditors();
    if(!current)return 'Say “Connect VS Code” once, restart VS Code and select a saved file. Or say “Edit that file and improve it” for the last Pixel file.';
    if(current.dirty||!current.path||!isAbsolute(current.path)||current.focused===other?.focused)
      return 'Save your file and focus one local VS Code editor first.';
    for(const grant of grants){
      if(workspace&&workspace!==grant.id)continue;
      const path=relative(grant.root,current.path);
      if(!path||isAbsolute(path)||path==='..'||path.startsWith('..'+sep))continue;
      if(await files.itemKind(grant.id,path)==='file')return {grant,path,kind:'file',snapshot:JSON.stringify(current)};
    }
    return 'Allow the current file’s folder in Files first.';
  }
  const folder=plan.kind==='folder'||(plan.kind==='recent'&&!lastFile);
  const recent=folder?last&&{id:last.id,path:join(last.base,last.name)}:lastFile;
  let dest=target,path='';
  if(!plan.place&&recent&&(!workspace||workspace===recent.id)&&!plan.folder&&
    (!plan.name||basename(recent.path).toLowerCase()===plan.name.toLowerCase())){
    const grant=grants.find(g=>g.id===recent.id);
    if(!grant)return 'Previous access was removed.';
    dest={grant,base:''};
    path=recent.path;
  }else{
    if(!plan.name)return 'Name the file or folder you want to open.';
    if(!folder&&!plan.place&&last&&(!workspace||workspace===last.id)&&(!plan.folder||plan.folder.toLowerCase()===last.name.toLowerCase())){
      const grant=grants.find(g=>g.id===last.id);
      if(!grant)return 'Previous access was removed.';
      dest={grant,base:join(last.base,last.name)};
    }else if(plan.folder&&dest)dest={...dest,base:join(dest.base,plan.folder)};
    if(dest)path=join(dest.base,plan.name);
  }
  if(!dest)return 'Allow this location in Files first.';
  const {grant}=dest;
  const kind=await files.itemKind(grant.id,path);
  if(kind!==(folder?'folder':'file'))return 'Check whether the target is a file or folder.';
  if(kind==='folder'&&plan.edit){
    const entries=(await files.list(grant.id,path)).filter(e=>e.kind==='file'&&/\.(?:jsx?|tsx?|py|css|html)$/i.test(e.name));
    if(entries.length>1)return 'Name the file to edit. Found '+entries.slice(0,4).map(e=>e.name).join(', ')+'.';
    if(entries.length===1)return {grant,path:join(path,entries[0].name),kind:'file'};
  }
  return {grant,path,kind};
}

export async function openEditor(item:Item){
  const candidates=[join(process.env.LOCALAPPDATA!,'Programs'),process.env.ProgramFiles,process.env['ProgramFiles(x86)']];
  const exe=candidates.filter((root):root is string=>!!root).map(root=>join(root,'Microsoft VS Code','Code.exe')).find(p=>existsSync(p));
  if(!exe)return 'VS Code was not found in its standard Windows locations.';
  const path=join(item.grant.root,item.path);
  await new Promise<void>((resolve,reject)=>{
    const proc=spawn(exe,[item.kind==='folder'?'--new-window':'--reuse-window',path],{shell:false,detached:true,stdio:'ignore'});
    proc.once('error',reject).once('spawn',()=>{proc.unref();resolve()});
  });
  return 'Opened '+basename(path)+' in VS Code.';
}
