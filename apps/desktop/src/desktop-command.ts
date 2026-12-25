export function spokenCommand(text:string){
  return text.trim().replace(/[.?!]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:hey )?pixel[, ]+|(?:okay|yeah|now|then|please)[, ]+|(?:can|could|would|will) you |i (?:want|need) you to )+/i,'')
    .replace(/^(open|launch|start) (?:up )?(?:the )?(?:prave|braive|brave web)\b/i,'$1 Brave');
}

export function desktopCommand(text:string){
  const line=spokenCommand(text);
  const list=/^(?:list|show)(?: me)? (?:the )?buttons (?:in|on) ([\p{L}\p{N} ._-]{1,60})$/iu.exec(line);
  if(list)return {kind:'buttons',app:list[1]} as const;
  const press=/^(?:click|press) (?:the )?([^\r\n]{1,80}?) (?:in|on) ([\p{L}\p{N} ._-]{1,60})$/iu.exec(line);
  if(press)return {kind:'press',app:press[2],label:press[1].replace(/ button$/i,'')} as const;
  if(/^start (?:a |new )*(?:node(?:\.| )?js|javascript|node|js|python) (?:starter )?project\b/i.test(line))return;
  const paint=/^(?:open|launch|start) (?:up )?(?:the )?(?:(?:microsoft|ms) )?paint(?: app)?(?:[,.]? (?:and )?(?:then )?(.*))?$/i.exec(line);
  if(paint&&!paint[1])return {kind:'paint'} as const;
  const sketch=/^(?:draw|sketch|paint) (?:me )?(?:(?:a|an|the|cute|simple|cartoon|smiling|happy) )*(cat(?: face)?|face|smiley(?: face)?)(?: (?:in|on|using) (?:the )?(?:ms |microsoft )?paint(?: app)?)?$/i.exec(paint?.[1]??line);
  if(sketch)return {kind:'sketch',shape:/^cat/i.test(sketch[1])?'cat':'face'} as const;
  const launch=/^(?:open|launch|start) (?:up )?(?:the )?(?:app(?:lication)? (?:called )?)?(.+?)(?: app)?$/i.exec(line);
  if(launch)return {kind:'launch',name:launch[1]} as const;
  if(/^(?:rename|change the name of) /i.test(line))return {kind:'rename',line} as const;
}

export function appKey(name:string){
  return name.normalize('NFKC').toLowerCase().replace(/[ ._-]/g,'');
}
const aliases:Record<string,string>={
  vscode:'visualstudiocode',code:'visualstudiocode',chrome:'googlechrome',edge:'microsoftedge',
  firefox:'mozilla firefox',calc:'calculator',word:'word',excel:'excel',teams:'microsoftteams',
  prave:'brave',bravebrowser:'brave',explorer:'fileexplorer'
};
export function appMatches(name:string,names:string[]){
  const key=appKey(name);
  if(!key||name.length>90||/[\\/:;&|<>"\r\n]/.test(name))return [];
  const exact=names.filter(n=>appKey(n)===key);
  if(exact.length)return exact;
  if(!Object.hasOwn(aliases,key))return [];
  return names.filter(n=>appKey(n)===appKey(aliases[key]));
}

function spokenName(name:string){
  return name.trim().replace(/^["“]|["”]$/g,'')
    .replace(/ dot (j\s*s|ts|md|txt|json|py|html|css|csv|tsx|jsx|pdf|xlsx|docx|png|jpg)$/i,(_,ext:string)=>'.'+ext.replace(/\s/g,'').toLowerCase());
}

export function renamePlan(phrase:string){
  const parts=/^(?:rename|change the name of) (.+?) to (.+)$/i.exec(phrase);
  if(!parts||/\b(?:and then|and (?:open|delete|create|rename)|to)\b/i.test(parts[2]))return;
  const source=parts[1].replace(/^(?:the|my) /i,'');
  const current=/^(?:it|(?:this|that|last|previous) (?:file|folder)|file|folder)$/i.test(source);
  const kind=/^(?:(?:that|this|last|previous) )?folder\b| folder$/i.test(source)?'folder':
    /^(?:(?:that|this|last|previous) )?file\b| file(?: in |$)/i.test(source)?'file':undefined;
  const scoped=/^(.+?) (?:in|inside) (?:the )?(.+?) folder$/i.exec(source);
  const name=spokenName((scoped?.[1]??source).replace(/^(?:file|folder) (?:(?:named|called) )?/i,'').replace(/ (?:file|folder)$/i,''));
  const folder=scoped?spokenName(scoped[2]):undefined;
  const to=spokenName(parts[2]);
  if(!current&&(!name||/\b(?:in|inside|under|on)\b/i.test(name)))return;
  return {current,kind:scoped?'file':kind,name,folder,to};
}
