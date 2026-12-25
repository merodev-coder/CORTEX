import {shell} from 'electron';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import type {browserCommand} from '../commands.js';

const executables={
  Brave:'BraveSoftware/Brave-Browser/Application/brave.exe',
  Chrome:'Google/Chrome/Application/chrome.exe',
  Edge:'Microsoft/Edge/Application/msedge.exe',
  Firefox:'Mozilla Firefox/firefox.exe'
};

export async function openBrowser(command:NonNullable<ReturnType<typeof browserCommand>>){
  const {browser,url}=command;
  if(!browser){
    await shell.openExternal(url);
    return 'Opened '+new URL(url).hostname+' in your default browser.';
  }
  const path=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
    .filter((root):root is string=>!!root)
    .map(root=>join(root,executables[browser])).find(file=>existsSync(file));
  if(!path)return browser+' was not found in its standard Windows locations.';
  await new Promise<void>((resolve,reject)=>{
    const child=spawn(path,url?[url]:[],{stdio:'ignore',detached:true,shell:false});
    child.once('error',reject);
    child.once('spawn',()=>{child.unref();resolve()});
  });
  return 'Opened '+browser+(url.startsWith('https://www.youtube.com/')?' with YouTube':'')+'.';
}
