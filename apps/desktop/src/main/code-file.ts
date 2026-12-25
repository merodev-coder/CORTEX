import {join} from 'node:path';
import type {WorkspaceFileService,WorkspaceGrant} from './workspaces.js';
import type {fileCommand} from '../commands.js';
import {z} from 'zod';

type Command=NonNullable<ReturnType<typeof fileCommand>>;
export function generatedText(reply:string){
  const value=reply.trim();
  const fences=[...value.matchAll(/^\x60\x60\x60[^\n]*\n([\s\S]*?)^\x60\x60\x60\s*$/gm)];
  if(fences.length===1)return fences[0][1];
  if(!value||value.includes('\x60\x60\x60')||/^(?:i (?:can|am|cannot)|i['’]m|sorry|here(?:'s| is)|sure|as an ai|unfortunately)\b/i.test(value))return '';
  return value;
}

export async function saveRequest(files:WorkspaceFileService,grant:WorkspaceGrant,path:string,cmd:Command,
  generate:()=>Promise<string>,confirm:()=>Promise<boolean>,active:()=>boolean){
  let before:string|undefined;
  try{
    if(cmd.edit)before=(await files.read(grant.id,path)).content;
    else await files.validateNewFile(grant.id,path);
  }catch(error){
    if(String(error).includes('Protected'))return 'That path is protected in Settings.';
    if(String(error).includes('already exists'))return 'File already exists. Ask to replace it explicitly.';
    return 'Check the folder and filename. No changes made.';
  }
  const content=cmd.content?generatedText(await generate()):'';
  if(cmd.content&&!content.trim())return 'No usable file content returned. Check your model in Settings.';
  if(!z.string().max(100000).safeParse(content).success||content.includes('\0'))return 'Invalid file content. Nothing written.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(!(grant.personal&&grant.quickCreate)&&!await confirm())return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(cmd.edit){
    if((await files.read(grant.id,path)).content!==before)return 'File changed. Try again.';
    await files.write(grant.id,path,content);
  }else await files.createFile(grant.id,path,content);
  return (cmd.edit?'Updated ':'Created ')+join(grant.root,path);
}
