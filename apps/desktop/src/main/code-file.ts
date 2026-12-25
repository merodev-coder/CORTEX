import {join} from 'node:path';
import type {WorkspaceFileService,WorkspaceGrant} from './workspaces.js';
import type {fileCommand} from '../commands.js';
import {z} from 'zod';

type Command=NonNullable<ReturnType<typeof fileCommand>>;
const aliases:Record<string,string[]>={
  js:['javascript','js','node','nodejs'],ts:['ts','typescript'],py:['py','python'],
  html:['html'],md:['md','markdown'],txt:['txt','text','plaintext']
};

export function generatedText(reply:string,name=''){
  const value=reply.trim();
  const fences=[...value.matchAll(/^\s*\x60{3}([^\s\x60]*)[^\n]*\n([\s\S]*?)^[ \t]*\x60{3}[ \t]*\r?$/gm)];
  const ext=name.split('.').at(-1)!.toLowerCase();
  if(fences.length){
    if(fences.length===1&&(!ext||!fences[0][1]))return fences[0][2];
    const matches=fences.filter(block=>(aliases[ext]??[ext]).includes(block[1].toLowerCase()));
    return matches.length===1?matches[0][2]:'';
  }
  if(!value||value.includes('\x60\x60\x60')||/^(?:i (?:can|am|cannot)|i['’]m|sorry|here(?:'s| is)|sure|as an ai|unfortunately)\b/i.test(value))return '';
  return value;
}

export function starter(text:string,cmd:Command){
  if(cmd.edit||!cmd.content||!cmd.name.toLowerCase().endsWith('.js'))return '';
  if(!/\b(?:random|example|sample|demo|starter|hello world|simple)\b/i.test(text)||
    /\b(?:that|which|for|using|fetch|calculate|sort|read|server|api)\b/i.test(text.replace(/in that folder/ig,'')))return '';
  return "function greet(name) {\n  return 'Hello, ' + name + '!';\n}\n\nconsole.log(greet('World'));\n";
}

export async function saveRequest(files:WorkspaceFileService,grant:WorkspaceGrant,path:string,cmd:Command,
  generate:()=>Promise<string>,confirm:()=>Promise<boolean>,active:()=>boolean,fallback=''){
  let before:string|undefined;
  try{
    if(cmd.edit)before=(await files.read(grant.id,path)).content;
    else await files.validateNewFile(grant.id,path);
  }catch(error){
    if(String(error).includes('Protected'))return 'That path is protected in Settings.';
    if(String(error).includes('already exists'))return 'File already exists. Ask to replace it explicitly.';
    return 'Check the folder and filename. No changes made.';
  }
  let content='',local=false;
  if(cmd.content){
    try{content=generatedText(await generate(),cmd.name)}
    catch{if(!fallback)return 'AI connection failed. Check the provider and model. No file written.'}
    if(!content.trim()&&fallback){content=fallback;local=true}
  }
  if(cmd.content&&!content.trim())return 'No usable file content returned. Check your model in Settings.';
  if(!z.string().max(100000).safeParse(content).success||content.includes('\0'))return 'Invalid file content. Nothing written.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(!(grant.personal&&grant.quickCreate)&&!await confirm())return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(cmd.edit){
    if((await files.read(grant.id,path)).content!==before)return 'File changed. Try again.';
    await files.write(grant.id,path,content);
  }else await files.createFile(grant.id,path,content);
  return (local?'Created from local sample · ':cmd.edit?'Updated ':'Created ')+join(grant.root,path);
}
