import { app, globalShortcut, ipcMain, type BrowserWindow } from 'electron';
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

export async function registerActivation(window: BrowserWindow) {
  const wake = () => {
    if (window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    window.webContents.send('activation:open');
  };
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
    if (process.platform!=='win32' || recording || !window.isFocused() || event.sender!==window.webContents || event.senderFrame!==window.webContents.mainFrame) throw new Error('Voice unavailable');
    return new Promise<string>((resolve,reject)=>{
      recording=execFile(native,['dictate'],{windowsHide:true,timeout:30000,maxBuffer:64000,encoding:'utf8'},(error,result)=>{
        recording=undefined;
        if (error) reject(new Error('Dictation failed'));
        else resolve(result.trim().slice(0,16000));
      });
      if (recording.stderr) createInterface({input:recording.stderr}).on('line',line=>{
        if (/^\d{1,3}$/.test(line) && !window.isDestroyed()) {
          window.webContents.send('voice:level',Math.min(100,Number(line)));
        }
      });
    });
  });
  ipcMain.handle('voice:stop',()=>{recording?.kill()});
  window.on('blur',()=>recording?.kill());
  window.once('closed',()=>{
    stop();
    recording?.kill();
    for (const channel of ['activation:get','activation:set','voice:start','voice:stop']) ipcMain.removeHandler(channel);
  });
}
