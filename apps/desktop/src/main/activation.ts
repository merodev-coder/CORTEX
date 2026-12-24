import { app, globalShortcut, ipcMain, BrowserWindow, screen } from 'electron';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

const triggerSchema = z.union([z.enum(['alt','mouse4','mouse5','off']),z.string().regex(/^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Z0-9]$/).refine(v=>v.includes('+'))]);
const native = join(import.meta.dirname,'../native/WindowsInput.exe');
const settings = join(app.getPath('userData'),'activation.txt');
let active = 'off';
let watcher: ChildProcess | undefined;
let recording: ChildProcess | undefined;
let busy = false;

export async function registerActivation(window: BrowserWindow, preload:string, html:string) {
  let quick: BrowserWindow | undefined;
  const wake = async () => {
    if (window.isDestroyed()) return;
    if (quick && !quick.isDestroyed()) {quick.close(); return;}
    const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    const width=Math.min(680,area.width-24);
    const panel=quick=new BrowserWindow({
      x:Math.round(area.x+(area.width-width)/2),y:area.y+12,width,height:342,
      frame:false,transparent:true,show:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,
      webPreferences:{preload,contextIsolation:true,nodeIntegration:false,sandbox:true,webgl:false}
    });
    panel.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    panel.webContents.on('will-navigate',event=>event.preventDefault());
    panel.on('blur',()=>recording?.kill());
    panel.once('closed',()=>{recording?.kill();quick=undefined;});
    try {
      if(!app.isPackaged && process.env.ELECTRON_RENDERER_URL) await panel.loadURL(process.env.ELECTRON_RENDERER_URL+'#quick');
      else await panel.loadFile(html,{hash:'quick'});
      if (!panel.isDestroyed()) {panel.show();panel.focus();}
    } catch { if (!panel.isDestroyed()) panel.close(); }
  };
  const dismiss=(event:Electron.IpcMainEvent)=>{if(event.sender===quick?.webContents)quick.close()};
  ipcMain.on('quick:close',dismiss);
  const stop = () => {
    watcher?.kill();
    watcher = undefined;
    if (active.includes('+')) globalShortcut.unregister(active);
    active = 'off';
  };
  async function configure(value: string) {
    if (value === active) return;
    if (value.includes('+')) {
      if (!globalShortcut.register(value,wake)) throw new Error('Shortcut unavailable');
      stop();
    } else if (value !== 'off') {
      if (process.platform !== 'win32') throw new Error('Windows required');
      const child = spawn(native,[value],{windowsHide:true,stdio:['pipe','pipe','ignore']});
      const lines = createInterface({input:child.stdout});
      try {
        await new Promise<void>((resolve,reject)=>{
          const timer = setTimeout(()=>reject(new Error('Activation timeout')),4000);
          child.once('error',reject);
          child.once('exit',()=>{clearTimeout(timer);reject(new Error('Input stopped'))});
          lines.once('line',line=>{clearTimeout(timer);line==='ready'?resolve():reject(new Error('Input unavailable'))});
        });
      } catch (error) {child.kill(); throw error;}
      stop();
      watcher = child;
      lines.on('line',line=>{if (line==='activate' && watcher===child) wake()});
      child.once('exit',()=>{if (watcher===child) {active='off'; watcher=undefined}});
    } else stop();
    active = value;
  }
  const saved = triggerSchema.safeParse(await readFile(settings,'utf8').catch(()=>process.platform==='win32'?'alt':'off'));
  if (saved.success) await configure(saved.data).catch(()=>stop());
  ipcMain.handle('activation:get',()=>active);
  ipcMain.handle('activation:set',async (_,input:unknown)=>{
    const value = triggerSchema.parse(input);
    if (busy) throw new Error('Activation settings busy');
    busy = true;
    const previous = active;
    try {
      await configure(value);
      await writeFile(settings,value,{mode:0o600});
      return active;
    } catch (error) {await configure(previous); throw error;}
    finally {busy=false;}
  });
  ipcMain.handle('voice:start',event=>{
    const owner=BrowserWindow.fromWebContents(event.sender);
    if (process.platform!=='win32' || recording || !owner?.isFocused() || (owner!==window && owner!==quick) || event.senderFrame!==owner.webContents.mainFrame) throw new Error('Voice unavailable');
    return new Promise<string>((resolve,reject)=>{
      recording=execFile(native,['dictate'],{windowsHide:true,timeout:30000,maxBuffer:64000,encoding:'utf8'},(error,result)=>{
        recording=undefined;
        if (error) reject(new Error('Dictation failed'));
        else resolve(result.trim().slice(0,16000));
      });
      if (recording.stderr) createInterface({input:recording.stderr}).on('line',line=>{
        if (/^\d{1,3}$/.test(line) && !owner.isDestroyed()) {
          owner.webContents.send('voice:level',Math.min(100,Number(line)));
        }
      });
    });
  });
  ipcMain.handle('voice:stop',()=>{recording?.kill()});
  window.on('blur',()=>recording?.kill());
  window.once('closed',()=>{
    ipcMain.removeListener('quick:close',dismiss);
    quick?.close();
    stop();
    recording?.kill();
    for (const channel of ['activation:get','activation:set','voice:start','voice:stop']) ipcMain.removeHandler(channel);
  });
}
