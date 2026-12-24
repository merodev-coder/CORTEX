import { readdir,readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const assets=(await readdir('dist/assets')).map(file=>'/assets/'+file);
const files=['/index.html',...assets];
const source=await readFile('offline-worker.js','utf8');
const version=createHash('sha256').update(source).update(JSON.stringify(files)).update(await readFile('dist/index.html')).digest('hex').slice(0,16);
await writeFile('dist/offline.js','const version="cortex-preview-'+version+'",files='+JSON.stringify(files)+';\n'+source);
