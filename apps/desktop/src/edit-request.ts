// Select a target from the user's command only. Model output cannot change the path.
export type EditOperation =
  | {kind:'append'|'overwrite';value:string}
  | {kind:'replace';find:string;value:string}
  | {kind:'generate';instruction:string};

type Edit = {target:string;operation:EditOperation};
const unquote=(s:string)=>s.trim().replace(/^["“]([\s\S]+)["”]$/,'$1');
export function editRequest(text:string):Edit|undefined{
  const phrase=text.trim().replace(/^(?:(?:hey )?pixel[, ]+)?(?:(?:okay|yeah|now|then)[, ]+)?(?:(?:can|could|would|will) you |i (?:want|need) you to )?(?:please )?/i,'')
    .replace(/[.!?]+$/,'');
  if(/^(?:make|create|build|generate|open|launch|start)\b/i.test(phrase))return;
  const swap=/^(?:replace|change) (.+?) (?:with|to) (.+?) (?:in|inside) (.+)$/i.exec(phrase);
  if(swap&&!/\b(?:file|it)\b|\.\w+$/i.test(swap[1]))
    return {target:swap[3],operation:{kind:'replace',find:unquote(swap[1]),value:unquote(swap[2])}};
  const add=/^(append|add|put|write|insert) (.+?) (?:to|in|into|inside|at the end of) (.+)$/i.exec(phrase);
  if(add&&!/^(?:a |an )?(?:new )?(?:[\w-]+ )?file\b/i.test(add[2])&&!/^(?:a |an |new )/i.test(add[3])&&!/^(?:a |the )?(?:file |folder |directory )/i.test(add[2])){
    const value=add[2].replace(/^(?:the )?(?:line|text|words?) /i,'');
    if(/^(?:append|insert)$/i.test(add[1])||/^["“]/.test(value)||/^(?:the )?(?:line|text|words?) /i.test(add[2]))
      return {target:add[3],operation:{kind:'append',value:unquote(value)}};
    if(/^(?:it|this file|that file|the file|the last file)$/i.test(add[3])||/\.[a-z]{1,5}\b/i.test(add[3]))
      return {target:add[3],operation:{kind:'generate',instruction:phrase}};
  }
  const change=/^(edit|modify|update|change|fix|rewrite|overwrite|replace) (.+?) (?:and (?:then )?|so (?:that )?|to |with |by |, )(.+)$/i.exec(phrase);
  if(!change)return;
  const target=change[2],detail=change[3];
  const replace=/^(?:replace|change) (.+?) (?:with|to) (.+)$/i.exec(detail);
  if(replace)return {target,operation:{kind:'replace',find:unquote(replace[1]),value:unquote(replace[2])}};
  const append=/^(?:append |add (?:the )?(?:line|text) )(.+)$/i.exec(detail);
  if(append)return {target,operation:{kind:'append',value:unquote(append[1])}};
  if(/^["“]/.test(detail)||/^(?:say|read|contain|the text) /i.test(detail))
    return {target,operation:{kind:'overwrite',value:unquote(detail.replace(/^(?:say|read|contain|the text) /i,''))}};
  return {target,operation:{kind:'generate',instruction:phrase}};
}

export function editTarget(raw:string){
  const target=raw.trim().replace(/,$/,'').replace(/["“”]/g,'')
    .replace(/(?: dot |\.\s*)(j\s*s|ts|html|css|py|json|md|txt|csv|tsx|jsx)\b/ig,(_,ext:string)=>'.'+ext.replace(/\s/g,'').toLowerCase())
    .replace(/\b(script|app|index|main) (?:j\s*s|jay ess)\b/i,'$1.js');
  if(/^(?:it|(?:this|that|the|my|the last|the previous) file(?: (?:that )?(?:you|we|i) (?:just )?(?:created|made))?)$/i.test(target))
    return {last:true} as const;
  const file=/^(?:the )?(?:file (?:named |called )?)?([\p{L}\p{N}_-][\p{L}\p{N}_. -]{0,76}\.(?:jsx?|tsx?|py|json|html|css|md|csv|txt))(?: (?:in|inside|under) (?:the )?([\p{L}\p{N}_-][\p{L}\p{N}_ -]{0,76}?)(?: folder| directory)?)?$/iu.exec(target);
  if(file)return {last:false,name:file[1],folder:file[2]} as const;
}
