import {advance,clamp,floor,type Flight} from './physics.js';
import { app, globalShortcut, ipcMain, BrowserWindow, screen } from 'electron';
import { existsSync } from 'node:fs';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

const triggerSchema = z.union([z.enum(['alt','mouse4','mouse5','off']),z.string().regex(/^(Ctrl\+)?(Alt\+)?(Shift\+)?[A-Z0-9]$/).refine(v=>v.includes('+'))]);
const native = join(import.meta.dirname,'../native/WindowsInput.exe');
let active = 'off';
let watcher: ChildProcess | undefined;
let recording: ChildProcess | undefined;
let busy = false;

const voiceSessions=new WeakMap<BrowserWindow,AbortController>();
export function sessionSignal(window:BrowserWindow){
  return voiceSessions.get(window)?.signal;
}

export async function registerActivation(window: BrowserWindow, preload:string, html:string) {
  const speechDir=join(import.meta.dirname,'../native/speech');
  const model=join(speechDir,'ggml-small.en-q5_1.bin');
  const whisper=existsSync(model);
  const settings = join(app.getPath('userData'),'activation.txt');
  const position = join(app.getPath('userData'),'character-position.json');
  let owner: BrowserWindow | undefined;
  const preference=join(app.getPath('userData'),'companion.txt');
  let visible=(await readFile(preference,'utf8').catch(()=>''))!=='hidden';
  const area=screen.getPrimaryDisplay().workArea;
  const point = await readFile(position,'utf8').then(data=>
    z.object({x:z.number().int(),y:z.number().int()}).parse(JSON.parse(data))
  ).catch(()=>({x:area.x+area.width-120,y:area.y+area.height-125}));
  function keepVisible({x,y}:Electron.Point){
    const bounds=screen.getDisplayNearestPoint({x,y}).workArea;
    return {
      x:Math.max(bounds.x,Math.min(bounds.x+bounds.width-92,x)),
      y:floor(bounds)
    };
  }
  const friend=new BrowserWindow({
    ...keepVisible(point),width:92,height:112,
    frame:false,transparent:true,show:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,
    hasShadow:false,backgroundColor:'#00000000',
    webPreferences:{preload,contextIsolation:true,nodeIntegration:false,sandbox:true,webgl:false}
  });
  friend.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  friend.webContents.on('will-navigate',e=>e.preventDefault());
  let anchor: Electron.Rectangle | undefined;
  let restUntil=Date.now()+8000;
  let remaining=0, direction=1;
  let reducedMotion=false;
  const pause=()=>{
    if(remaining && !friend.isDestroyed())friend.webContents.send('friend:pose','idle');
    remaining=0;
    restUntil=Date.now()+8000+Math.random()*9000;
  };
  let flight:Flight|undefined;
  let hardLanding=false;
  let tick=0, steps=0, recoverUntil=0;
  const pose=(value:string)=>friend.webContents.send('friend:pose',value);
  function settle(){
    flight=undefined;
    recoverUntil=0;
    friend.setBounds(keepVisible(friend.getBounds()));
    pose('idle');
  }
  function launch(vx:number,vy:number,flip=false){
    const {x,y}=friend.getBounds();
    if(reducedMotion){settle();return}
    hardLanding=!flip&&floor(screen.getDisplayMatching(friend.getBounds()).workArea)-y>145;
    flight={x,y,vx:clamp(vx,-1500,1500),vy:clamp(vy,-1200,950),bounced:false};
    tick=performance.now();
    pose(flip?'flip':'fall');
  }
  const closeSession=()=>{
    voiceSessions.get(friend)?.abort();
    if(owner===friend)recording?.kill();
    if(!anchor || friend.isDestroyed())return;
    friend.webContents.send('friend:session',null);
    friend.setBounds({...anchor,...keepVisible(anchor)});
    anchor=undefined;
    if(!visible)friend.hide();
    pause();
  };
  const wake=()=>{
    if(friend.isDestroyed() || friend.webContents.isLoading())return;
    if(anchor){closeSession();return}
    pause();
    if(flight||recoverUntil)settle();
    voiceSessions.set(friend,new AbortController());
    anchor=friend.getBounds();
    const area=screen.getDisplayMatching(anchor).workArea;
    const width=Math.min(424,area.width);
    const overhead=Math.min(360,Math.max(0,anchor.y-area.y));
    const x=clamp(anchor.x+46-Math.round(width/2),area.x,area.x+area.width-width);
    friend.setBounds({x,y:anchor.y-overhead,width,height:112+overhead});
    friend.show();
    friend.focus();
    friend.webContents.send('friend:session',String(anchor.x-x));
  };
  friend.on('blur',()=>{if(owner===friend)recording?.kill()});
  const reposition=()=>{
    closeSession();
    if(!friend.isDestroyed())settle();
  };
  screen.on('display-removed',reposition);
  screen.on('display-metrics-changed',reposition);
  friend.on('close',event=>{if(!window.isDestroyed()){event.preventDefault();visible=false;closeSession();friend.hide()}});
  let sample={x:0,y:0,time:0,vx:0,vy:0};
  let drag: { x:number;y:number;left:number;top:number;moved:boolean } | undefined;
  const gesture=(e:Electron.IpcMainEvent,mode:string)=>{
    if(friend.isDestroyed() || e.sender!==friend.webContents )return;
    const {x,y}=screen.getCursorScreenPoint();
    if(mode==='open'){void wake();return}
    if(mode==='reduce'||mode==='animate'){reducedMotion=mode==='reduce';pause();if(reducedMotion&&flight)settle();return}
    if(!friend.isVisible())return;
    if(mode==='still'){pause();return}
    if(mode==='start'){
      pause();
      if(anchor){closeSession();return}
      const [left,top]=friend.getPosition();
      flight=undefined;
      recoverUntil=0;
      pose('idle');
      sample={x,y,time:performance.now(),vx:0,vy:0};
      drag={x,y,left,top,moved:false};
    }else if(mode==='move' && drag){
      if(Math.hypot(x-drag.x,y-drag.y)>5)drag.moved=true;
      if(!drag.moved)return;
      const time=performance.now();
      const dt=Math.max(0.008,(time-sample.time)/1000);
      sample={x,y,time,vx:0.4*sample.vx+0.6*(x-sample.x)/dt,vy:0.4*sample.vy+0.6*(y-sample.y)/dt};
      const bounds=screen.getDisplayNearestPoint({x,y}).workArea;
      friend.setPosition(Math.max(bounds.x,Math.min(bounds.x+bounds.width-92,drag.left+x-drag.x)),
                         Math.max(bounds.y,Math.min(bounds.y+bounds.height-112,drag.top+y-drag.y)));
    }else if(drag){
      if(!drag.moved && mode==='end')wake();
      else {
        const fresh=mode==='end' && performance.now()-sample.time<100;
        launch(fresh?sample.vx:0,fresh?sample.vy:0);
      }
      drag=undefined;
    }
  };
  ipcMain.on('friend:gesture',gesture);
  ipcMain.handle('friend:visible',async (e,value?:boolean)=>{
    if(e.sender!==window.webContents)throw new Error('Open Settings');
    if(typeof value==='boolean'){
      await writeFile(preference,value?'visible':'hidden');
      visible=value;
      if(value)friend.showInactive();else {closeSession();friend.hide()}
    }
    return visible;
  });
  window.webContents.once('did-finish-load',()=>{
    const dev=!app.isPackaged && process.env.ELECTRON_RENDERER_URL;
    const loaded=dev?friend.loadURL(dev+'#friend'):friend.loadFile(html,{hash:'friend'});
    void loaded.then(()=>{if(visible&&!friend.isDestroyed())friend.showInactive()}).catch(()=>{visible=false});
  });
  const walk=setInterval(()=>{
    if(reducedMotion || friend.isDestroyed() || !friend.isVisible() || anchor || drag)return;
    const here=friend.getBounds();
    if(flight){
      const now=performance.now();
      const done=advance(flight,screen.getDisplayMatching(here).workArea,(now-tick)/1000);
      tick=now;
      const x=Math.round(flight.x),y=Math.round(flight.y);
      friend.setPosition(x,y);
      if(done){
        flight=undefined;
        pause();
        recoverUntil=Date.now()+(hardLanding?1500:950);
        pose(hardLanding?'dizzy':'recover');
        void writeFile(position,JSON.stringify({x,y})).catch(()=>undefined);
      }
      return;
    }
    if(recoverUntil && Date.now()>=recoverUntil){recoverUntil=0;pose('idle')}
    if(recording || Date.now()<restUntil)return;
    const cursor=screen.getCursorScreenPoint();
    if(Math.abs(cursor.x-here.x-46)<98 && Math.abs(cursor.y-here.y-56)<100){pause();return}
    if(!remaining){
      const area=screen.getDisplayMatching(here).workArea;
      direction=here.x-area.x<180?1:area.x+area.width-here.x<270?-1:Math.random()<.5?-1:1;
      if(++steps%3===0 && area.height>350){launch(direction*85,-665,true);return}
      remaining=85+Math.floor(Math.random()*80);
      friend.webContents.send('friend:pose',direction===1?'right':'left');
    }
    const next=keepVisible({x:here.x+2*direction,y:here.y});
    friend.setPosition(next.x,next.y);
    remaining--;
    if(remaining===0 || next.x===here.x){friend.webContents.send('friend:pose','idle');pause()}
  },16);
  const dismiss=(event:Electron.IpcMainEvent)=>{if(event.sender===friend.webContents)closeSession()};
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
    const source=BrowserWindow.fromWebContents(event.sender);
    if (process.platform!=='win32' || recording || !source?.isFocused() || (source!==window && (source!==friend || !anchor)) || event.senderFrame!==source.webContents.mainFrame) throw new Error('Voice unavailable');
    owner=source;
    return new Promise<string>((resolve,reject)=>{
      if(!friend.isDestroyed())friend.webContents.send('friend:listening',true);
      const complete=(message:string,text='')=>{
        recording=undefined;owner=undefined;
        if(!friend.isDestroyed())friend.webContents.send('friend:listening',false);
        if(message)reject(new Error(message));
        else resolve(text.trim().slice(0,16000));
      };
      recording=execFile(native,[whisper?'capture':'dictate'],{windowsHide:true,timeout:32000,maxBuffer:1048576,encoding:'buffer'},(error,audio)=>{
        if(error)return complete(error.code===3?'Speech language missing':error.code===4?'Microphone unavailable':'Dictation stopped');
        if(!whisper || !audio.length)return complete('',audio.toString('utf8'));
        if(source.isDestroyed()||!source.isFocused())return complete('Dictation stopped');
        source.webContents.send('voice:level',-1);
        // 20 ms encoder frames with three seconds of padding for speech boundaries.
        const context=Math.min(1500,Math.max(512,Math.ceil(audio.length/640)+150));
        recording=execFile(join(speechDir,'whisper-cli.exe'),['-m',model,'-l','en','-t','4','-bs','1','-bo','1','-nf','-ac',String(context),'-of','pixel','-f','-'],
          {cwd:speechDir,windowsHide:true,timeout:90000,maxBuffer:1048576,encoding:'utf8'},(err,output)=>{
            if(err)return complete('Local transcription failed');
            const words=output.split(/\r?\n/).map(line=>line.replace(/^\[[\d:.]+ --> [\d:.]+\]\s*/,'').trim())
              .filter(line=>line && !/^\[.*\]$/.test(line)).join(' ');
            complete('',words);
          });
        recording.stdin?.on('error',()=>undefined);
        recording.stdin?.end(audio);
      });
      recording.stdin?.on('error',()=>undefined);
      if (recording.stderr) createInterface({input:recording.stderr}).on('line',line=>{
        if (/^\d{1,3}$/.test(line) && !source.isDestroyed()) {
          source.webContents.send('voice:level',Math.min(100,Number(line)));
        }
      });
    });
  });
  ipcMain.handle('voice:finish',event=>{
    if(owner?.webContents===event.sender && !recording?.stdin?.writableEnded)recording?.stdin?.end('finish\n');
  });
  ipcMain.handle('voice:stop',event=>{if(owner?.webContents===event.sender)recording?.kill()});
  window.on('blur',()=>{if(owner===window)recording?.kill()});
  window.once('closed',()=>{
    screen.removeListener('display-removed',reposition);
    screen.removeListener('display-metrics-changed',reposition);
    ipcMain.removeListener('quick:close',dismiss);
    ipcMain.removeListener('friend:gesture',gesture);
    ipcMain.removeHandler('friend:visible');
    voiceSessions.get(friend)?.abort();
    if(!friend.isDestroyed())friend.destroy();
    clearInterval(walk);
    stop();
    recording?.kill();
    for (const channel of ['activation:get','activation:set','voice:start','voice:stop','voice:finish']) ipcMain.removeHandler(channel);
  });
}
