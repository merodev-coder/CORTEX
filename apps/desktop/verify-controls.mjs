// Windows desktop smoke test. Build the native helper before running this script.
// A uniquely named process prevents the click from targeting an existing user window.
import {execFileSync,spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

if(process.platform!=='win32')throw Error('Requires a Windows desktop');
const dir=mkdtempSync(join(import.meta.dirname,'../../release/control-check-'));
const app='PixelTest'+randomUUID().slice(0,6);
const helper=join(import.meta.dirname,'out/native/WindowsInput.exe');
const compiler=join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
writeFileSync(join(dir,'fixture.cs'),`
using System;
using System.IO;
using System.Windows.Forms;
class Fixture {
    [STAThread] static void Main(){
        var window=new Form{Text="Pixel controls test",Width=280,Height=160};
        var check=new Button{Text="Check fixture",Width=160,Top=20,Left=30};
        check.Click+=(s,e)=>{File.WriteAllText("result.txt","OK");window.Close();};
        var timer=new Timer{Interval=20000};
        timer.Tick+=(s,e)=>window.Close();
        timer.Start();
        window.Controls.Add(check);
        Application.Run(window);
    }
}`);
execFileSync(compiler,['/nologo','/target:winexe','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/out:'+app+'.exe','fixture.cs'],{cwd:dir});
const child=spawn(join(dir,app+'.exe'),[],{cwd:dir});
const exit=once(child,'exit');
function run(mode,label=''){
  return execFileSync(helper,[mode],{input:app+'\n'+label+'\n',encoding:'utf8',timeout:5000,windowsHide:true});
}
try{
  let result='';
  for(let attempt=0;attempt<15&&!result.includes('Check fixture');attempt++){
    await delay(250);
    result=run('buttons');
  }
  assert.match(result,/Check fixture/);
  assert.match(run('press','Not present'),/No matching button/);
  assert.match(run('press','Check fixture'),/Pressed Check fixture/);
  await exit;
  assert.equal(readFileSync(join(dir,'result.txt'),'utf8'),'OK');
  console.log('Windows button discovery, rejection and invocation passed.');
}finally{if(child.exitCode===null)child.kill()}
