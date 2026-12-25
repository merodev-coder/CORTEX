import {editRequest,editTarget} from './edit-request.js';
import {projectPlan} from './project-request.js';
import {folderPlan,isFolderRequest} from './folder-request.js';

function normalize(text:string){
  return text.trim().replace(/[.?!]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:hey )?pixel[, ]+)?(?:(?:can|could|would|will) you |i (?:want|need) you to )?(?:please )?/i,'');
}

export function browserCommand(text:string){
  const phrase=normalize(text).replace(/^(?:okay|yeah|now)[, ]+/i,'')
    .replace(/\bbrave(?: browser)?[,.;]? (?:and )?(?:then )?search up\b/i,'Brave and search for')
    .replace(/\bsearch (?:up|for) (?:on )?you\s?tube for /i,'search YouTube for ');
  const brave=/^(?:launch|open|start) (?:the )?brave(?: browser)?(?:[,.]? (?:and (?:then )?)?(.+))?$/i.exec(phrase);
  const task=brave?brave[1]?.replace(/^use (?:its|the) search bar to /i,''):phrase;
  if(!task&&brave)return {brave:true,url:''};
  if(!task)return;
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

const formats: [RegExp,string][]=[
  [/\b(?:java\s*script|js)\b/i,'script.js'],[/\b(?:type\s*script|ts)\b/i,'script.ts'],
  [/\b(?:python|py)\b/i,'script.py'],[/\bhtml\b/i,'index.html'],[/\bcss\b/i,'styles.css'],
  [/\bjson\b/i,'data.json'],[/\bcsv\b/i,'data.csv'],[/\b(?:markdown|md)\b/i,'notes.md']
];

export function fileCommand(text:string){
  if(projectPlan(folderPhrase(text)))return;
  const phrase=normalize(location(text).phrase)
    .replace(/^(?:okay[, ]+|now[, ]+|then |and )+/i,'')
    .replace(/\binside (?:of )?it\b/ig,'in it')
    .replace(/\b(?:java|type) script\b/ig,m=>m.replace(' ',''))
    .replace(/^(?:put|save|write|add) (.+?) (?:in|into|to|as) (?:a |the )?(?:new )?file\b(.*)$/i,'create a file$2 with $1')
    .replace(/\b(?:in|inside) (?:the )?folder (?:that )?(?:you|we|i) (?:just )?(?:made|created)\b/i,'in same folder')
    .replace(/^(?:inside|in) (.+? folder),? (create|make|add|write) (.+)$/i,'$2 $3 in $1')
    .replace(/\b(?:in|inside|into) (?:there|(?:this|that|the|the same) (?:folder|directory))(?! (?:called|named))\b/ig,'in same folder')
    .replace(/\b(?:in|inside) (?:the )?(?:folder|directory) (?:called|named) ([\w-]+)/i,'in $1 folder')
    .replace(/\b(?:script|example|index|app|main) (?:j\s*s|jay ess)\b/ig,m=>m.split(' ')[0]+'.js')
    .replace(/["“”]/g,'')
    .replace(/(?: dot |\.\s*)(j\s*s|ts|html|css|py|json|md|txt|csv|tsx|jsx)\b/ig,(_,ext:string)=>'.'+ext.replace(/\s/g,'').toLowerCase());
  const start=/^(create|make|add|write|save|generate|edit|update|replace|overwrite) (?:me )?(?:(?:a|the|an) )?(?:new )?(.+)$/i.exec(phrase);
  if(!start||/^(?:folder|directory)\b/i.test(start[2]))return;
  const body=start[2].replace(/, /g,' ');
  const edit=/^(edit|update|replace|overwrite)$/i.test(start[1]);
  const target=/\b([\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.(?:js|jsx|ts|tsx|html|css|py|txt|md|csv|json))\b/iu.exec(body);
  const prefix=body.slice(0,target?.index??body.length);
  if(/\b(?:about|explain|how to|tutorial|instructions|instead of|without creating)\b/i.test(prefix))return;
  const format=formats.find(([pattern])=>pattern.test(body))?.[1];
  const named=/\b(?:name it|named|called|with the name) ([\p{L}\p{N}_-]+)\b/iu.exec(body);
  if(!target && (edit||!/\bfile\b/i.test(body)||/^(?:folder|directory)\b/i.test(body)||/\b\w+\.\w+\b/.test(body)))return;
  if(!target&&!/^(?:(?:simple|random|sample|example|blank|empty|new|text|java\s*script|js|python|html|css|type\s*script|ts|markdown|csv|json|py|md|txt) )*file(?:$| (?:in|inside|under|called|named|with|containing|and|that|for me|there)\b)/i.test(body))return;
  const fallback=format??'notes.txt';
  const name=target?.[1]??(named?named[1]+fallback.slice(fallback.lastIndexOf('.')):fallback);
  if(/[\\/:]|\.\./.test(prefix)||/\b(?:folder|directory) (?:called|named)\b/i.test(prefix)&&!/^file\b/i.test(prefix))return;
  const rest=body.replace(target?.[0]??'','').replace(/[.,] /g,' ');
  const dest=/\b(?:in|inside|under|into|to) (?:the |my )?([\p{L}\p{N}_-]+(?: [\p{L}\p{N}_-]+){0,5}?) (?:folder|directory)\b/iu.exec(rest)
    ?? /\b(?:in|inside|under|into) (?:the )?(?:folder |directory )?(?:called |named )?([\p{L}\p{N}_-]+)(?= and | with |$)/iu.exec(rest.trim());
  // “put code in it” describes file contents, not a destination called “it”.
  const refersToFile=dest?.[1]?.toLowerCase()==='it'&&/\b(?:code|put|write|add|with)\b/i.test(rest);
  const folder=refersToFile?undefined:dest?.[1]??(/\bthere$/i.test(rest)?'same':undefined);
  if(/[\\/]|\.\./.test(rest.split(/\b(?:with|containing|and put)\b/i)[0]))return;
  if(!folder&&/\b(?:in|inside|under|into)\b/i.test(prefix.replace(/\bin it\b/ig,'')))return;
  const content=edit||(!/\b(?:empty|blank)\b/i.test(body)&&(
    /^(?:write|generate)$/i.test(start[1])||/\b(?:put|add|containing|contains|with (?!the name)|code|generate|print|log|says?|that|fill|write|snippet|sample|random|example)\b/i.test(rest)
  ));
  return {name,folder,edit,content};
}

// Parse quoted data before looking for locations or other commands in the request.
export function literalRequest(text:string){
  const match=/^(.+?)\s+(?:containing|with (?:the )?(?:text|contents?)|that says|saying|with)\s+["“]([\s\S]+)["”][.!?]?$/i.exec(text.trim());
  if(!match)return;
  const command=fileCommand(match[1]);
  if(!command)return;
  return {command,request:match[1],value:match[2]};
}

export function followUp(text:string){
  const phrase=normalize(text).replace(/^now,? /i,'');
  if(/^undo (?:the |my |your )?(?:last )?(?:file )?(?:edit|change|replacement)$/i.test(phrase))return {kind:'undo'} as const;
  if(/^(?:show|reveal) (?:it|(?:the |my )?(?:last |that |this )?file)(?: in (?:file )?explorer)?$/i.test(phrase))return {kind:'show'} as const;
  const append=/^(?:append|add)(?: the line)? ["“]([\s\S]+)["”] to (?:it|(?:the |that |this |the last )file)$/i.exec(text.trim().replace(/[.!?]$/,'').replace(/^(?:please |now,? )/i,''));
  if(append)return {kind:'append',value:append[1]} as const;
}

export function existingEdit(text:string){
  const parsed=editRequest(text);
  if(!parsed)return;
  const {phrase,place}=location(parsed.target);
  const target=editTarget(phrase);
  if(target)return {...parsed,target,place};
}

export function actionRequest(text:string){
  return !!(existingEdit(text)||projectPlan(folderPhrase(text))||followUp(text)||literalRequest(text)||browserCommand(text)||fileCommand(text)||isFolderRequest(folderPhrase(text))||
    /^(?:open|launch|start) (?:microsoft |ms )?paint\b/i.test(normalize(text)));
}

// Local actions shouldn't wait for a sleeping Ollama server or a cloud connection.
export function needsChatModel(text:string){
  const edit=existingEdit(text);
  if(edit)return edit.operation.kind==='generate';
  if(followUp(text)||literalRequest(text)||browserCommand(text))return false;
  const cmd=fileCommand(text);
  if(cmd)return cmd.content;
  const phrase=folderPhrase(text);
  return !projectPlan(phrase)&&!folderPlan(phrase)&&!/^open paint$/i.test(normalize(text));
}
