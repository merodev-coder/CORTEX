import {shell} from 'electron';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import type {browserCommand} from '../commands.js';

export async function openBrowser(command:NonNullable<ReturnType<typeof browserCommand>>){
  const {brave,url}=command;
  if(!brave){
    await shell.openExternal(url);
    return 'Opened YouTube in your default browser.';
  }
  const path=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
    .filter((root):root is string=>!!root)
    .map(root=>join(root,'BraveSoftware','Brave-Browser','Application','brave.exe')).find(file=>existsSync(file));
  if(!path)return 'Brave was not found. Say “Open YouTube” to use your default browser.';
  await new Promise<void>((resolve,reject)=>{
    const child=spawn(path,url?[url]:[],{stdio:'ignore',detached:true,shell:false});
    child.once('error',reject);
    child.once('spawn',()=>{child.unref();resolve()});
  });
  return 'Opened Brave'+(url.startsWith('https://www.youtube.com/')?' with YouTube':'')+'.';
}
