import './build-icon.mjs';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

if (process.platform === 'win32') {
  const framework = join(process.env.SystemRoot,'Microsoft.NET');
  const speech = join(framework,'assembly/GAC_MSIL/System.Speech/v4.0_4.0.0.0__31bf3856ad364e35/System.Speech.dll');
  mkdirSync('out/native',{recursive:true});
  cpSync('editor-bridge','out/native/editor-bridge',{recursive:true});
  execFileSync(join(framework,'Framework64/v4.0.30319/csc.exe'), [
    '/nologo','/optimize+','/reference:'+speech,'/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll',
    ...['UIAutomationClient','UIAutomationTypes','WindowsBase'].map(name=>'/reference:'+join(framework,'Framework64/v4.0.30319/WPF',name+'.dll')),
    '/reference:Microsoft.CSharp.dll','/out:out/native/WindowsInput.exe','WindowsInput.cs','PaintCat.cs','Microphone.cs','WindowsApps.cs','WindowControls.cs'
  ],{stdio:'inherit'});
}
