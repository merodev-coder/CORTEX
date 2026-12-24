import { useEffect, useState } from 'react';
import { GlassButton } from '../../../../visuals/controls/glass-button';

export type Policy = {
  grants: { id: string; root: string; quickCreate?: boolean }[];
  protectedPaths: string[];
};
export type Change = {type:'list'|'file'|'folder'} | {type:'restore';path:string} |
  {type:'quick';id:string;enabled:boolean};

export function Access({beforeChange,refresh}:{beforeChange:()=>boolean;refresh:()=>void}) {
  const [policy,setPolicy]=useState<Policy>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function update(change:Change) {
    const paths=change.type!=='quick' && change.type!=='list';
    if (busy || (paths && !beforeChange())) return;
    setBusy(true);
    setError('');
    try {
      const next=await window.cortex.accessSettings(change);
      setPolicy(next);
      if (paths && JSON.stringify(next.protectedPaths)!==JSON.stringify(policy?.protectedPaths)) refresh();
    } catch {
      setError('Could not update access. Check the selected path and try again.');
    } finally {setBusy(false)}
  }
  useEffect(()=>{void update({type:'list'})},[]);
  return <section className="provider access">
    <h1>File access</h1>
    <p>Choose a workspace in Files. Pixel can only browse folders you grant. Protected files and folders stay off limits even inside a workspace.</p>
    <div className="access-actions">
      <GlassButton disabled={busy} onClick={()=>void update({type:'file'})}>Protect files</GlassButton>
      <GlassButton disabled={busy} onClick={()=>void update({type:'folder'})}>Protect folders</GlassButton>
    </div>
    {policy?.protectedPaths.map(path=><div className="access-row" key={path}>
      <code>{path}</code>
      <GlassButton size="sm" disabled={busy} onClick={()=>void update({type:'restore',path})}>Remove protection</GlassButton>
    </div>)}
    <p>Protection applies to future workspace access. It won’t erase earlier chats or copies. Git checks are disabled in workspaces containing protected paths.</p>
    <h2>Quick creation</h2>
    <p>Let Pixel create new folders with up to eight TXT, MD, CSV or JSON files without another prompt. Source code still needs approval. Existing files stay untouched.</p>
    {policy?.grants.map(({id,root,quickCreate})=><div key={id} className="access-row">
      <code>{root}</code>
      <GlassButton size="sm" disabled={busy} onClick={()=>void update({type:'quick',id,enabled:!quickCreate})}>
        {quickCreate?'Ask each time':'Allow quick creation'}
      </GlassButton>
    </div>)}
    {policy?.grants.length===0 && <p>No workspaces yet. Open Files and choose a folder to get started.</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
