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
  generate:(original?:string)=>Promise<string>,confirm:()=>Promise<boolean>,active:()=>boolean,fallback='',literal?:string,
  editorReady?:()=>Promise<boolean>,additionalLines?:number){
  let before:Buffer|undefined;
  try{
    if(cmd.edit)before=await files.fileSnapshot(grant.id,path);
    else await files.validateNewFile(grant.id,path);
  }catch(error){
    if(String(error).includes('Protected'))return 'That path is protected in Settings.';
    if(String(error).includes('already exists'))return 'File already exists. Ask to replace it explicitly.';
    return 'Check the folder and filename. No changes made.';
  }
  let content=literal??'',local=false;
  if(cmd.content&&literal===undefined){
    if(before&&before.length>14000)return 'This file is too large for an AI edit. Use an exact replacement or append a line.';
    try{
      const reply=await generate(before?.toString('utf8'));
      // Existing files must never be replaced with an unfenced chat response.
      if(before&&!/^[ \t]*\x60{3}/m.test(reply))return 'The AI did not return a complete fenced file. Original unchanged.';
      content=generatedText(reply,cmd.name);
      if(before&&additionalLines){
        const lines=(value:string)=>value.trimEnd()?value.trimEnd().split(/\r?\n/).length:0;
        const added=lines(content)-lines(before.toString('utf8'));
        if(added!==additionalLines)return 'Expected '+additionalLines+' more lines. The model returned a change of '+added+' lines. Original unchanged.';
      }
    }
    catch(error){if(String(error).includes('Sharing cancelled'))return 'Cancelled. No file shared or changed.';if(!fallback)return 'AI connection failed. Check the provider and model. No file written.'}
    if(!content.trim()&&fallback){content=fallback;local=true}
  }
  if(cmd.content&&!content.trim())return 'No usable file content returned. Check your model in Settings.';
  if(!z.string().max(100000).safeParse(content).success||content.includes('\0'))return 'Invalid file content. Nothing written.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(!(grant.personal&&grant.quickCreate)&&!await confirm())return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(before){
    if(editorReady&&!await editorReady())return 'Editor changed. Save and retry. Nothing overwritten.';
    if(!active())return 'Cancelled.';
    const replacement=Buffer.from(content);
    if(!await files.replaceChecked(grant.id,path,before,replacement))return 'File changed. Nothing overwritten.';
  }else await files.createFile(grant.id,path,content);
  return (local?'Created from local sample · ':cmd.edit?'Updated ':'Created ')+join(grant.root,path);
}

export async function appendLine(files:WorkspaceFileService,grant:WorkspaceGrant,path:string,value:string,
  confirm:()=>Promise<boolean>,active:()=>boolean){
  const before=await files.fileSnapshot(grant.id,path);
  if(!(grant.personal&&grant.quickCreate)&&!await confirm())return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  const newline=before.includes('\r\n')?'\r\n':'\n';
  const gap=before.length&&before.at(-1)!==10?newline:'';
  const after=Buffer.concat([before,Buffer.from(gap+value+newline)]);
  if(!await files.replaceChecked(grant.id,path,before,after))return 'File changed. Nothing overwritten.';
  return 'Updated '+join(grant.root,path);
}

export async function replaceText(files:WorkspaceFileService,grant:WorkspaceGrant,path:string,find:string,value:string,
  confirm:()=>Promise<boolean>,active:()=>boolean){
  const before=await files.fileSnapshot(grant.id,path);
  const text=before.toString('utf8');
  if(!find||!text.includes(find))return 'Text not found. Check spelling and capitalization.';
  if(text.indexOf(find)!==text.lastIndexOf(find))return 'More than one match. Include more surrounding text.';
  const next=Buffer.from(text.replace(find,()=>value));
  if(!(grant.personal&&grant.quickCreate)&&!await confirm())return 'Cancelled.';
  if(!active())return 'Cancelled when Pixel lost focus.';
  if(!await files.replaceChecked(grant.id,path,before,next))return 'File changed. Nothing overwritten.';
  return 'Updated '+join(grant.root,path);
}
