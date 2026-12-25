import {spokenCommand} from './desktop-command.js';
import {editTarget} from './edit-request.js';

type EditorCommand={
  kind:'connect'|'current'|'folder'|'file'|'recent'|'unknown';
  name?:string;
  folder?:string;
  place?:string;
  open?:boolean;
  edit?:string;
};

export function editorCommand(text:string):EditorCommand|undefined{
  const line=spokenCommand(text).replace(/\b(?:visual studio code|v[. ]*s[. ]*code)\b/ig,'VS Code');
  if(/^connect (?:to )?VS Code$/i.test(line))return {kind:'connect'};
  if(/^(?:improve|refactor|fix|optimize|clean up|rewrite|edit|update) (?:this|my|the current|the active|the selected) (?:code|file|script)(?: .*)?$/i.test(line)
    ||/^(?:add|write) .+ (?:to|in) (?:this code|the current file|the active file)$/i.test(line))
    return {kind:'current',edit:line};
  if(/^(?:add|write|append) (?:\d+|(?:one |a )?hundred) (?:more )?lines? of (?:\w+ )?code(?: (?:in|to) (?:it|that file))?$/i.test(line))
    return {kind:'file',edit:line};
  const open=/^(?:open|load|show) (.+?) (?:in|with|using) (?:the )?VS Code(?:[, ]+(?:and )?(?:then )?(.+))?$/i.exec(line)
    ?? /^(?:open|launch|start) VS Code (?:and (?:then )?(?:open|load)|with) (.+?)(?:[, ]+and (?:then )?(.+))?$/i.exec(line);
  if(!open)return;
  const place=/ (?:on|from|in) (?:the |my )?(desktop|documents|downloads)$/i.exec(open[1]);
  const raw=open[1].slice(0,place?.index).replace(/["“”]/g,'').trim();
  const edit=open[2];
  if(edit&&!/^(?:edit|improve|fix|refactor|add|write|append|update|change|modify|optimize|rewrite)\b/i.test(edit))
    return {kind:'unknown'};
  const details={place:place?.[1].toLowerCase(),open:true,edit};
  if(/^(?:it|this|that)$/i.test(raw))return {kind:'recent',...details};
  if(/^(?:this|the|that|my|the last) (?:project|folder|directory)$/i.test(raw))return {kind:'folder',...details};
  const file=editTarget(raw);
  if(file)return {kind:'file',name:file.last?undefined:file.name,folder:file.last?undefined:file.folder,...details};
  const folder=/^(?:the |my )?(?:folder (?:named |called )?)?([\p{L}\p{N}_ -]{1,78}?)(?: folder| directory| project)?$/iu.exec(raw);
  if(folder)return {kind:'folder',name:folder[1],...details};
  return {kind:'unknown'};
}
