import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join, dirname } from 'node:path';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { selectUpdate, verifyUpdate } from './release.js';
import publicKey from './update-key.json';

import {downloadInstaller,digest} from './download.js';

const repo='merodev-coder/PIXEL';
const latest='https://api.github.com/repos/'+repo+'/releases/latest';
type Update = NonNullable<ReturnType<typeof selectUpdate>>;
const assetUrl=(info:Update)=>'https://github.com/'+repo+'/releases/download/v'+info.version+'/'+info.name;

async function receive(url:string, limit:number, consume:(bytes:Uint8Array)=>Promise<void>) {
  const response=await fetch(url,{signal:AbortSignal.timeout(20000),
    headers:{'User-Agent':'Pixel-Windows-Updater'}});
  if (!response.ok || !response.body || !response.url.startsWith('https://'))throw Error('Release unavailable');
  const reader=response.body.getReader();
  let count=0;
  try {
    for (;;) {
      const chunk=await reader.read();
      if(chunk.done)break;
      count+=chunk.value.length;
      if(count>limit)throw Error('Download too large');
      await consume(chunk.value);
    }
  } finally {await reader.cancel().catch(()=>undefined)}
  return count;
}

async function bytes(url:string, limit:number) {
  const chunks:Uint8Array[]=[];
  await receive(url,limit,async part=>{chunks.push(part)});
  return Buffer.concat(chunks);
}

export function registerUpdates(window:BrowserWindow) {
  const current=app.getVersion();
  if(app.getName()==='Pixel Developer'){
    ipcMain.handle('pixel:update',()=>({current,developer:true,installed:false}));
    return;
  }
  const cache=join(app.getPath('userData'),'updates');
  const installDir=dirname(process.execPath);
  let available:Update|null=null;
  let staged:string|undefined;
  let busy=false;
  let lastCheck=0;
  const cleanup=readdir(cache).then(files=>Promise.all(files.filter(file=>/^pixel-[a-f0-9-]{36}\.exe$/.test(file))
    .map(file=>rm(join(cache,file),{force:true})))).catch(()=>undefined);
  ipcMain.handle('pixel:update',async (event,action:unknown)=>{
    if(event.sender!==window.webContents || event.senderFrame!==window.webContents.mainFrame ||
      process.platform!=='win32' || !app.isPackaged || busy)throw Error('Updates unavailable');
    busy=true;
    try {
      if(action==='check'){
        if(!lastCheck || Date.now()-lastCheck>60000){
          const data=JSON.parse((await bytes(latest,1048576)).toString());
          const next=selectUpdate(current,data);
          if(next)verifyUpdate(publicKey.key,next.name,next.hash,await bytes(assetUrl(next)+'.sig',64));
          if(next?.hash!==available?.hash)staged=undefined;
          available=next;
          lastCheck=Date.now();
        }
        const installed=(await readdir(installDir)).some(name=>/^unins\d+\.exe$/i.test(name));
        return {current,version:available?.version,installed};
      }
      if(!window.isFocused())throw Error('Focus Pixel first');
      if(action==='releases')return shell.openExternal('https://github.com/'+repo+'/releases/latest');
      if(!available)throw Error('Check for updates first');
      if(!(await readdir(installDir)).some(name=>/^unins\d+\.exe$/i.test(name)))throw Error('Portable copy');
      if(action==='download'){
        await cleanup;
        await mkdir(cache,{recursive:true});
        const update=available;
        const path=join(cache,'pixel-'+randomUUID()+'.exe');
        staged=undefined;
        await downloadInstaller(assetUrl(update),path,update.size,update.hash,percent=>{
          if(!window.isDestroyed())window.webContents.send('update:progress',percent);
        });
        staged=path;
        return;
      }
      if(action!=='install' || !staged)throw Error('No verified download');
      if(await digest(staged)!==available.hash)throw Error('Installer changed');
      const installer=spawn(staged,['/SILENT','/NORESTART','/NOCLOSEAPPLICATIONS',
        '/DIR='+installDir,'/PIXELPID='+process.pid],{detached:true,stdio:'ignore',cwd:cache});
      await once(installer,'spawn');
      installer.unref();
      app.quit();
    } finally {busy=false}
  });
  window.once('closed',()=>ipcMain.removeHandler('pixel:update'));
}
