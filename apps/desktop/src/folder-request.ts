// Classify only direct creation requests. Questions about folders remain chat.
function command(text:string) {
  return text.trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:hey )?pixel[, ]+)?(?:(?:can|could|would|will) you |i (?:want|need) you to )?(?:please )?/i,'')
    .replace(/^(create|make|build) (?:me |for me )?/i,'create ');
}

export function isFolderRequest(text:string) {
  return /^create (?:a |an |the )?(?:[\p{L}\p{N}_'" -]{1,80} )?(?:folder|directory)\b/iu.test(command(text));
}

export function folderPlan(text:string) {
  const phrase=command(text).replace(/["“”‘’]/g,'')
    .replace(/ (?:inside (?:it|the folder)|in (?:it|the folder)|inside|for me)$/i,'')
    .replace(/ (?:and (?:then )?(?:create|make|put|add) |with )/i,' with ')
    .replace(/ and (?:a |an )?(?:text )?file\b/i,' with file')
    .replace(/ dot (txt|csv|json|md|html|css|js|ts|py)\b/ig,'.$1');
  const [target,...files]=phrase.split(/ with /i);
  if(files.length>1)return;
  const match=/^create (?:a |the )?(?:folder|directory)(?: (?:called |named |named as )?(.+))?$/i.exec(target)
    ?? /^create (?:a |the )?(.+) (?:folder|directory)$/i.exec(target);
  if(!match)return;
  const name=match[1]||'New Folder';
  if(!/^[\p{L}\p{N}_ -]+$/u.test(name)||/\b(?:and|with|inside|containing|in|on|then|called|named)\b/i.test(name))return;
  const names=files.length?files[0].split(/,\s*(?:and )?| and /i).map(part=>{
    const typed=/^(?:(?:a|an|the) )?(?:new )?(java\s*script|js|python|html|type\s*script|ts|css|markdown|json|csv) file(?: (?:called|named) ([\p{L}\p{N}_-]+(?:\.\w+)?))?$/iu.exec(part);
    if(typed){
      const defaults:Record<string,string>={javascript:'script.js',js:'script.js',python:'main.py',html:'index.html',typescript:'script.ts',ts:'script.ts',css:'styles.css',markdown:'README.md',json:'data.json',csv:'data.csv'};
      const fallback=defaults[typed[1].replace(/\s/g,'').toLowerCase()];
      if(!typed[2])return fallback;
      return typed[2].includes('.')?typed[2]:typed[2]+fallback.slice(fallback.lastIndexOf('.'));
    }
    const file=/^(?:a |an )?(?:new )?(?:text )?file(?: (?:named |called )?(.+))?$/i.exec(part);
    if(!file)return part;
    const filename=file[1]||'notes.txt';
    return /^[\p{L}\p{N}_-]+$/u.test(filename)?filename+'.txt':filename;
  }):[];
  if(names.some(n=>!/\.(txt|md|csv|json|html|css|js|ts|jsx|tsx|py)$/i.test(n)))return;
  return {action:'folder',name,files:names.map(name=>({name,content:''}))};
}
