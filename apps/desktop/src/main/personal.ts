import {app,dialog,type BrowserWindow} from 'electron';
import {realpath} from 'node:fs/promises';
import {relative,isAbsolute,sep,parse} from 'node:path';
import type {WorkspaceFileService,WorkspaceGrant} from './workspaces.js';

const places=['desktop','documents','downloads','pictures','music','videos','home'] as const;
export async function personalAccess(win:BrowserWindow,files:WorkspaceFileService){
  const roots=new Set<string>();
  for(const key of places){
    try{
      const path=await realpath(app.getPath(key));
      if(!isAbsolute(path)||path.startsWith('\\\\')||path===parse(path).root)continue;
      roots.add(path);
    }catch{/* Ignore unavailable Windows libraries. */}
  }
  const selected=[...roots].filter(path=>![...roots].some(other=>other!==path&&inside(other,path)));
  const result=await dialog.showMessageBox(win,{type:'question',title:'Pixel Developer · File access',
    message:'Allow Pixel to work in your personal folders?',
    detail:'Pixel can browse and edit files here and create folders and code from your requests without more prompts. Explicit edits can replace file contents. Generated code is never run automatically. Protect paths or turn off access in Settings.\n\n'+selected.join('\n'),
    buttons:['Choose folders myself','Allow personal folders'],cancelId:0,defaultId:0});
  await files.setPersonal(result.response===1?selected:[]);
}

function inside(root:string,path:string){
  const part=relative(root,path);
  return !isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep);
}

export async function destination(grants:WorkspaceGrant[],place:string|undefined,selected:string|null){
  const chosen=grants.find(g=>g.id===selected);
  if(!place&&chosen&&!chosen.personal)return {grant:chosen,base:''};
  const key=places.find(p=>p===(place??'desktop'));
  if(!key)return;
  const path=await realpath(app.getPath(key)).catch(()=>null);
  if(!path)return;
  const grant=grants.filter(g=>inside(g.root,path)).sort((a,b)=>Number(!!b.personal)-Number(!!a.personal)||b.root.length-a.root.length)[0];
  if(grant)return {grant,base:relative(grant.root,path)};
}
