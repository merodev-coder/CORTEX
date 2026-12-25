import {basename,dirname,extname,join,sep} from 'node:path';
import {renamePlan} from '../desktop-command.js';
import type {WorkspaceFileService,WorkspaceGrant} from './workspaces.js';

type RecentFolder={id:string;base:string;name:string};
type RecentFile={id:string;path:string};
type Context={last?:RecentFolder;lastFile?:RecentFile};
const valid=(name:string)=>/^[\p{L}\p{N}_-][\p{L}\p{N} ._()-]{0,119}$/u.test(name)
  && !/(?:[. ]$|\.\.)/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
const equal=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();

export async function renameItem(files:WorkspaceFileService,phrase:string,context:Context,
  target:{grant:WorkspaceGrant;base:string}|undefined,explicit:boolean,
  confirm:(message:string)=>Promise<boolean>,active:()=>boolean){
  const plan=renamePlan(phrase);
  const hint='Try “Rename the folder Orbit to Nova” or “Rename notes.txt to ideas.txt”.';
  if(!plan||!valid(plan.to)||!valid(plan.name)||(plan.folder&&!valid(plan.folder)))return hint;
  const {last,lastFile}=context;
  let grant=target?.grant,base=target?.base??'',name=plan.name;
  if(plan.current&&explicit)return 'Use the existing item name with an explicit location.';
  const useLastFolder=plan.kind==='folder'||(!plan.kind&&!lastFile);
  if(plan.current){
    if(useLastFolder&&last){grant=files.listWorkspaces().find(g=>g.id===last.id);base=last.base;name=last.name}
    else if(!useLastFolder&&lastFile){grant=files.listWorkspaces().find(g=>g.id===lastFile.id);base=dirname(lastFile.path);name=basename(lastFile.path)}
    else return 'Name the file or folder you want to rename.';
    if(target&&!target.grant.personal&&target.grant.id!==grant?.id)return 'Switch back to the previous workspace first.';
  }else if(plan.folder){
    base=join(base,plan.folder);
  }else if(!explicit&&lastFile&&grant?.id===lastFile.id&&equal(name,basename(lastFile.path))){
    base=dirname(lastFile.path);
  }else if(!explicit&&last&&grant?.id===last.id){
    base=equal(name,last.name)?last.base:join(last.base,last.name);
  }
  if(!grant)return 'Allow this location in Settings or Files first.';
  const from=join(base,name);
  const kind=await files.itemKind(grant.id,from);
  if(plan.kind&&kind!==plan.kind)return 'The item type does not match your request.';
  const extension=kind==='file'?extname(name):'';
  let next=plan.to;
  if(extension&&!extname(next))next+=extension;
  if(!valid(next)||(kind==='file'&&!equal(extension,extname(next))))return 'Keep the original file extension when renaming.';
  const to=join(base,next);
  if(equal(from,to))return 'Choose a different name.';
  if(!(grant.personal&&grant.quickCreate)&&!await confirm('Rename '+join(grant.root,from)+' to '+next+'?'))return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  try{await files.move(grant.id,from,to)}
  catch(error){
    if(String(error).includes('Destination already exists'))return 'That name is taken. Nothing overwritten.';
    throw error;
  }
  if(kind==='folder'){
    context.last={id:grant.id,base,name:next};
    if(lastFile?.id===grant.id&&lastFile.path.toLowerCase().startsWith(from.toLowerCase()+sep)){
      context.lastFile={id:grant.id,path:join(to,lastFile.path.slice(from.length+1))};
    }else context.lastFile=undefined;
  }else context.lastFile={id:grant.id,path:to};
  return 'Renamed '+name+' to '+next+'.';
}
