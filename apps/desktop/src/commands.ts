import {isFolderRequest} from './folder-request.js';

function normalize(text:string){
  return text.trim().replace(/[.?!]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:hey )?pixel[, ]+)?(?:(?:can|could|would|will) you |i (?:want|need) you to )?(?:please )?/i,'');
}

export function browserCommand(text:string){
  const phrase=normalize(text);
  const brave=/^(?:launch|open|start) (?:the )?brave(?: browser)?(?:[,.]? (?:and (?:then )?)?(.+))?$/i.exec(phrase);
  const task=brave?brave[1]?.replace(/^use (?:its|the) search bar to /i,''):phrase;
  if(!task)return {brave:true,url:''};
  const query=/^(?:search (?:on )?you\s?tube for|look up) (.+?) on you\s?tube$/i.exec(task)
    ?? /^search (?:on )?you\s?tube for (.+)$/i.exec(task)
    ?? /^search (?:for )?(.+) on you\s?tube$/i.exec(task);
  if(query)return {brave:!!brave,url:'https://www.youtube.com/results?search_query='+encodeURIComponent(query[1])};
  if(/^(?:(?:go to|navigate to|open|visit|look up|search(?: for)?) )?you\s?tube(?:\.com)?$/i.test(task))
    return {brave:!!brave,url:'https://www.youtube.com/'};
  const search=brave && /^(?:search(?: for)?|look up) (.+)$/i.exec(task);
  if(search)return {brave:true,url:'https://search.brave.com/search?q='+encodeURIComponent(search[1])};
}

export function location(text:string){
  const match=/\b(?:in|on|under|inside|at|to) (?:my |the |your )?(desktop|documents|downloads|pictures|music|videos|home)(?: folder)?\b/i.exec(text);
  return {place:match?.[1].toLowerCase(),phrase:match?text.replace(match[0],'').replace(/\s+/g,' ').trim():text};
}

export function folderPhrase(text:string){
  return location(text).phrase.replace(/\bwith (?:the )?name(?: of)? /i,'named ').replace(/, (?=named|called)/i,' ');
}

export function fileCommand(text:string){
  const phrase=normalize(location(text).phrase).replace(/["“”]/g,'')
    .replace(/(?: dot |\.\s*)(j\s*s|ts|html|css|py|json|md|txt|csv|tsx|jsx)\b/ig,(_,ext:string)=>'.'+ext.replace(/\s/g,'').toLowerCase());
  const start=/^(create|make|add|write|edit|update|replace|overwrite) (?:me )?(?:(?:a|the|an) )?(?:new )?(.+)$/i.exec(phrase);
  if(!start||/^(?:folder|directory)\b/i.test(start[2]))return;
  const target=/\b([\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.(?:js|jsx|ts|tsx|html|css|py|txt|md|csv|json))\b/iu.exec(start[2]);
  if(!target||/\b(?:about|explain|how to|tutorial|instructions)\b/i.test(start[2].slice(0,target.index)))return;
  const prefix=start[2].slice(0,target.index);
  if(/[\\/:]|\.\./.test(prefix)||/\b(?:folder|directory) (?:called|named)\b/i.test(prefix)&&!/^file\b/i.test(prefix))return;
  const rest=start[2].replace(target[0],'').replace(/[.,] /g,' ');
  const dest=/\b(?:in|inside|under|into|to) (?:the |my )?([\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+){0,5}?) (?:folder|directory)\b/iu.exec(rest)
    ?? /\b(?:in|inside|under|into) (?:the )?(?:folder |directory )?(?:called |named )?([\p{L}\p{N}_-]+)(?= and | with |$)/iu.exec(rest.trim());
  const folder=dest?.[1];
  if(/[\\/]|\.\./.test(rest.split(/\b(?:with|containing|and put)\b/i)[0]))return;
  if(!folder&&/\b(?:in|inside|under|into)\b/i.test(prefix))return;
  const edit=/^(edit|update|replace|overwrite)$/i.test(start[1]);
  return {name:target[1],folder,edit,content:edit||/\b(?:put|containing|contains|with (?!the name)|code|generate|print|log|says?|that|fill|write)\b/i.test(rest)};
}

export function actionRequest(text:string){
  return !!(browserCommand(text)||fileCommand(text)||isFolderRequest(folderPhrase(text))||
    /^(?:open|launch|start) (?:microsoft |ms )?paint\b/i.test(normalize(text)));
}
