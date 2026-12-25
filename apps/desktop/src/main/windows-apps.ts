import {execFile,spawn} from 'node:child_process';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {appMatches,desktopCommand} from '../desktop-command.js';

const run=promisify(execFile);
const helper=join(import.meta.dirname,'../native/WindowsInput.exe');
const options={windowsHide:true,timeout:12000,encoding:'utf8'} as const;

export async function launchApp(intent:Exclude<NonNullable<ReturnType<typeof desktopCommand>>,{kind:'rename'}>,
  confirm:(message:string)=>Promise<boolean>,active:()=>boolean){
  if(intent.kind==='buttons'||intent.kind==='press'){
    if(intent.kind==='press'&&!await confirm('Press “'+intent.label+'” in '+intent.app+'? This sends one click to the matching Windows button.'))return 'Cancelled.';
    if(!active())return 'Cancelled.';
    const task=run(helper,[intent.kind],options);
    task.child.stdin?.on('error',()=>undefined);
    task.child.stdin?.end(intent.app+'\n'+(intent.kind==='press'?intent.label+'\n':''));
    const {stdout}=await task;
    return stdout.trim()||'No matching Windows controls.';
  }
  if(intent.kind==='sketch'){
    if(!await confirm('Draw a '+intent.shape+' on a fresh Paint canvas? Pixel checks the Paint window locally and moves the mouse. Press Esc or switch apps to stop.'))return 'Cancelled.';
    if(!active())return 'Cancelled.';
    const {stdout}=await run(helper,[intent.shape],{...options,timeout:30000});
    return stdout.trim()||'Drawing stopped.';
  }
  if(intent.kind==='paint'){
    await new Promise<void>((resolve,reject)=>{
      const child=spawn(join(process.env.SystemRoot!,'System32','mspaint.exe'),[],{stdio:'ignore',shell:false});
      child.once('spawn',()=>resolve()).once('error',reject);
    });
    return 'Paint launch requested. Try “Draw a cat” or “Draw a face”.';
  }
  const {stdout}=await run(helper,['apps'],options);
  const names=stdout.split(/\r?\n/).filter(Boolean);
  const matches=appMatches(intent.name,names);
  if(matches.length!==1){
    const suggestions=names.filter(name=>name.toLowerCase().includes(intent.name.toLowerCase())).slice(0,3);
    return suggestions.length?'Use the exact Windows name. Found '+suggestions.join(', ')+'.':
      'No matching Windows app. Say “Open” and the name from Start, or try “Open Brave and search YouTube for jazz”.';
  }
  if(!active())return 'Cancelled.';
  const task=run(helper,['launch'],options);
  task.child.stdin?.on('error',()=>undefined);
  task.child.stdin?.end(matches[0]+'\n');
  await task;
  return 'Launch requested for '+matches[0]+'.';
}
