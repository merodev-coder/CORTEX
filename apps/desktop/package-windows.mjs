import { createHash } from 'node:crypto';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Build on Windows x64');
const require = createRequire(import.meta.url);
const runtime = require('electron');
const root = resolve('../..');
const developer = process.env.PIXEL_DEVELOPER==='1';
const output = join(root,'release');
mkdirSync(output,{recursive:true});
const build = mkdtempSync(join(output,'windows-'));
const folder = join(build,'Pixel');
const app = join(folder,'resources/app');
cpSync(resolve(runtime,'..'),folder,{recursive:true,filter:path=>basename(path)!=='default_app.asar'});
renameSync(join(folder,'electron.exe'),join(folder,'Pixel.exe'));
// Update the packaged copy before signing. Leave the installed runtime untouched.
const executable = join(folder, 'Pixel.exe');
const image = NtExecutable.from(readFileSync(executable), { ignoreCert: true });
const resources = NtExecutableResource.from(image);
const icons = Data.IconFile.from(readFileSync('out/native/friend.ico'));
const groups = resources.entries.filter(entry => entry.type === 14);
if (!groups.length) throw new Error('Missing Windows icon group');
for (const { id, lang } of groups) {
  Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries, id, lang, icons.icons.map(icon => icon.data)
  );
}
resources.outputResource(image);
writeFileSync(executable, Buffer.from(image.generate()));

mkdirSync(app,{recursive:true});
const {version,main} = JSON.parse(readFileSync('package.json','utf8'));
writeFileSync(join(app,'package.json'),JSON.stringify({name:developer?'Pixel Developer':'Pixel',version,main,type:'module'}));
cpSync('out',join(app,'out'),{recursive:true});
if(developer){
  const speech=join(output,'speech');
  const model='ggml-small.en-q5_1.bin';
  const hash=createHash('sha256').update(readFileSync(join(speech,model))).digest('hex');
  if(hash!=='bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30')throw Error('Unexpected Whisper model');
  for(const file of [model,'whisper-cli.exe','whisper.dll','SDL2.dll','ggml.dll','ggml-base.dll','ggml-cpu.dll','model-license.txt','whisper-license.txt']){
    cpSync(join(speech,file),join(app,'out/native/speech',file));
  }
}
for(const name of ['dist','drizzle','package.json']){
  cpSync('../backend/'+name,join(app,'backend',name),{recursive:true});
}
// Preserve npm's nested versions and optional native SQLite binding.
const modules = execFileSync(process.execPath,[process.env.npm_execpath,'ls','--workspace','@cortex/backend','--omit=dev','--all','--parseable'],{cwd:root,encoding:'utf8'});
for(const path of modules.trim().split(/\r?\n/)){
  const rel = relative(root,path).replaceAll('\\','/');
  if(!rel.startsWith('node_modules/') || rel.startsWith('node_modules/@cortex/')) continue;
  cpSync(path,join(app,rel),{recursive:true,filter:file=>basename(file)!=='node_modules'});
}
if(!developer){
const archive = join(build,'Pixel-win-x64.zip');
execFileSync('tar.exe',['-a','-cf',archive,'-C',build,'Pixel'],{stdio:'inherit'});
console.log(archive);
}

const installer = join(build, developer ? "Pixel-Developer-Setup-x64.exe" : `Pixel-Setup-${version}-x64.exe`);
execFileSync(require.resolve('innosetup/bin/ISCC.exe'), [
  '/Q', ...(developer?['/DDeveloper=1']:[]), `/DAppVersion=${version}`, `/DPayload=${folder}`, `/O${build}`, 'windows.iss'
], { stdio: 'inherit' });
const digest = createHash('sha256').update(readFileSync(installer)).digest('hex');
writeFileSync(installer + '.sha256', `${digest}  ${basename(installer)}\n`);
console.log(installer);
