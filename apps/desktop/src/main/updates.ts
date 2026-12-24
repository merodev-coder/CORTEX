import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join, dirname } from 'node:path';
import { mkdir, open, readdir, rm } from 'node:fs/promises';
import { selectUpdate, verifyUpdate } from './release.js';
import publicKey from './update-key.json';

const repo='merodev-coder/PIXEL';
const latest='https://api.github.com/repos/'+repo+'/releases/latest';
type Update = NonNullable<ReturnType<typeof selectUpdate>>;
const assetUrl=(info:Update)=>'https://github.com/'+repo+'/releases/download/v'+info.version+'/'+info.name;

async function receive(url:string, limit:number, consume:(bytes:Uint8Array)=>Promise<void>) {
  const response=await fetch(url,{signal:AbortSignal.timeout(limit>1048576?300000:15000),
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
      if(!available || !window.isFocused())throw Error('Focus Pixel first');
      if(action==='releases')return shell.openExternal('https://github.com/'+repo+'/releases/latest');
      if(!(await readdir(installDir)).some(name=>/^unins\d+\.exe$/i.test(name)))throw Error('Portable copy');
      if(action==='download'){
        await cleanup;
        await mkdir(cache,{recursive:true});
        const update=available;
        const path=join(cache,'pixel-'+randomUUID()+'.exe');
        const file=await open(path,'wx');
        try {
          const hash=createHash('sha256');
          const size=await receive(assetUrl(update),update.size,async chunk=>{
            hash.update(chunk);
            await file.writeFile(chunk);
          });
          if(size!==update.size || hash.digest('hex')!==update.hash)throw Error('Installer verification failed');
          staged=path;
        } finally {
          await file.close();
          if(staged!==path)await rm(path,{force:true});
        }
        return;
      }
      if(action!=='install' || !staged)throw Error('No verified download');
      const file=await open(staged,'r');
      try {
        const hash=createHash('sha256');
        for await(const chunk of file.createReadStream({autoClose:false}))hash.update(chunk);
        if(hash.digest('hex')!==available.hash)throw Error('Installer changed');
      } finally {await file.close()}
      const installer=spawn(staged,['/SILENT','/NORESTART','/NOCLOSEAPPLICATIONS',
        '/DIR='+installDir,'/PIXELPID='+process.pid],{detached:true,stdio:'ignore',cwd:cache});
      await once(installer,'spawn');
      installer.unref();
      app.quit();
    } finally {busy=false}
  });
  window.once('closed',()=>ipcMain.removeHandler('pixel:update'));
}
