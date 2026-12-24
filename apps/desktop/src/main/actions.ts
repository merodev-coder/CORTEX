import {folderPlan,isFolderRequest} from '../folder-request.js';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { z } from 'zod';
import { join } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import type { WorkspaceFileService } from './workspaces.js';

const segment = z.string().trim().regex(/^[\p{L}\p{N} _-][\p{L}\p{N} ._-]{0,78}$/u)
  .refine(s => !/[. ]$/.test(s) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
const sourceFile = /\.(html|css|js|ts|jsx|tsx|py)$/i;
const file = z.object({name:segment.refine(s=>sourceFile.test(s)||/\.(txt|md|csv|json)$/i.test(s)),content:z.string().max(5000).refine(s=>!s.includes('\0'))}).strict();
const proposal = z.discriminatedUnion('action',[
  z.object({action:z.literal('folder'),name:segment,files:z.array(file).max(8)}).strict(),
  z.object({action:z.literal('paint'),cat:z.boolean()}).strict(),
  z.object({action:z.literal('reply'),text:z.string().min(1).max(12000)}).strict()
]);
const input = z.object({text:z.string().trim().min(1).max(16000), workspace:z.string().uuid().nullable(),model:z.string().max(200)}).strict();

function localIntent(text:string) {
  const phrase = text.replace(/[.!?]+$/,'').trim();
  if (/^(?:please )?(?:open|launch|start) (?:microsoft |ms )?paint(?: app)?(?: and draw (?:a )?cat)?$/i.test(phrase))
    return {action:'paint',cat:/cat$/i.test(phrase)};
  return folderPlan(text);
}

export function registerActions(workspaces:WorkspaceFileService, request:(path:string,init:RequestInit,timeout:number)=>Promise<unknown>){
  let busy=false;
  ipcMain.handle('quick:ask',async(event,data:unknown)=>{
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win?.isFocused() || event.senderFrame!==event.sender.mainFrame || busy) throw new Error('Unavailable');
    const {text,workspace,model}=input.parse(data);
    busy=true;
    try {
      let candidate:unknown=localIntent(text);
      if (!candidate) {
        if (!model) return 'Connect AI in Settings or try “Open Paint” or “Create a folder named Notes with ideas.txt”.';
        // Ordinary transcripts work with chat-only providers, including those without JSON mode.
        if(!isFolderRequest(text) && !/\bpaint\b/i.test(text)){
          const messages=[
            {role:'system',content:'Answer the user in plain text. No tools ran. Never claim to have changed their device.'},
            {role:'user',content:text}
          ];
          const response=await request('/providers/ollama/chat',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({model,messages})},95000);
          return z.object({content:z.string().min(1)}).parse(response).content;
        }
        const body={model,messages:[
          {role:'system',content:'Reply with one JSON object. For ordinary chat use {"action":"reply","text":"your answer"}. Only on explicit request to create a new folder use {"action":"folder","name":"folder name","files":[{"name":"notes.txt","content":"text"}]} with 0 to 8 simple names ending txt, md, csv, json, html, css, js, ts, jsx, tsx or py. For opening Windows Paint use {"action":"paint","cat":false}, true only to draw a cat. No other tools. Never claim an operation succeeded. Source files require approval and will not be executed.'},
          {role:'user',content:text}
        ]};
        const res=z.object({content:z.string().max(52000)}).parse(await request('/providers/ollama/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},95000));
        try { candidate=JSON.parse(res.content.trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')); } catch { return 'The model returned an unreadable reply. No actions taken.'; }
      }
      const checked=proposal.safeParse(candidate);
      if(!checked.success) return 'Unsupported action or unsafe filename. Nothing was run.';
      const plan=checked.data;
      if(plan.action==='folder' && !isFolderRequest(text))return 'No folder requested. Nothing created.';
      if(plan.action==='folder' && !plan.files.length && /\bfiles?\b|\.\w{2,5}\b/i.test(text))
        return 'No file was proposed. Try “Create a folder named Notes with ideas.txt”.';
      if(isFolderRequest(text) && plan.action!=='folder')return 'No files created. Try “Create a folder called Notes with ideas.txt”.';
      if(plan.action==='reply') return plan.text;
      if(win.isDestroyed() || !win.isFocused()) return 'Cancelled when Pixel lost focus.';
      if(plan.action==='paint'){
        const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Open Paint'],defaultId:0,cancelId:0,
          message:plan.cat?'Trace a cat in a new Paint document?':'Open Microsoft Paint?',
          detail:plan.cat?'This moves your pointer inside a new Paint canvas. Press Escape or switch windows to stop. Save the drawing yourself.':'Launch Microsoft Paint on this PC.'});
        if(confirm.response!==1) return 'Cancelled.';
        if(!plan.cat){
          await new Promise<void>((resolve,reject)=>spawn(join(process.env.SystemRoot!,'System32','mspaint.exe'),[],{stdio:'ignore'}).once('spawn',resolve).once('error',reject));
          return 'Paint launch requested.';
        }
        const {stdout}=await promisify(execFile)(join(import.meta.dirname,'../native/WindowsInput.exe'),['cat'],{windowsHide:true,timeout:30000});
        return stdout.trim() || 'Drawing stopped.';
      }
      let grant=workspaces.listWorkspaces().find(item=>item.id===workspace);
      if(!grant){
        const result=await dialog.showOpenDialog(win,{title:'Choose a workspace for '+plan.name,properties:['openDirectory','createDirectory']});
        if(result.canceled||!result.filePaths[0])return 'Cancelled. No files created.';
        grant=await workspaces.grantDirectory(result.filePaths[0]);
      }
      if(new Set(plan.files.map(item=>item.name.toLowerCase())).size!==plan.files.length) return 'Duplicate filenames. No files created.';
      if (!grant.quickCreate || plan.files.some(item=>sourceFile.test(item.name))) {
        const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Create'],defaultId:0,cancelId:0,
        message:'Create '+plan.name+' inside '+grant.root+'?',
        detail:plan.files.map(item=>item.name+' · '+item.content.length+' characters'+(sourceFile.test(item.name)?' · Review before running':'')).join('\n') || 'Empty folder. Existing folders cannot be overwritten.'});
        if(confirm.response!==1) return 'Cancelled.';
      }
      try{await workspaces.createFolder(grant.id,plan.name)}
      catch(error){
        return (error as NodeJS.ErrnoException).code==='EEXIST'?'That folder already exists. Choose a new name.':'Folder unavailable. Check Files and protected paths.';
      }
      let count=0;
      for(const item of plan.files){
        try {await workspaces.createFile(grant.id,plan.name+'/'+item.name,item.content);count++;}
        catch {return 'Created '+plan.name+' with '+count+' files. Stopped at '+item.name+'.';}
      }
      return 'Created '+plan.name+' with '+count+' files in '+grant.root+'.';
    } finally {busy=false}
  });
  app.once('will-quit',()=>ipcMain.removeHandler('quick:ask'));
}
