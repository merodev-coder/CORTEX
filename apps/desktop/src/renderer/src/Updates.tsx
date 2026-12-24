import {useEffect, useRef, useState} from 'react';
import {GlassButton} from '../../../../visuals/controls/glass-button';

export type ReleaseInfo={current:string; version?:string; installed:boolean};

export function Updates({settings,blocked}:{settings:boolean;blocked:boolean}){
  const [release,setRelease]=useState<ReleaseInfo>();
  const [phase,setPhase]=useState<'idle'|'checking'|'downloading'|'ready'>('idle');
  const [error,setError]=useState('');
  const locked=useRef(false);
  const unsafe=useRef(blocked);
  unsafe.current=blocked;
  async function check(){
    if(locked.current)return;
    locked.current=true;
    setPhase('checking');
    setError('');
    try{setRelease(await window.cortex.update('check'))}
    catch{setError('Update check unavailable')}
    finally{locked.current=false;setPhase('idle')}
  }
  useEffect(()=>{
    void check();
    const id=window.setInterval(check,6*60*60*1000);
    window.addEventListener('online',check);
    return ()=>{window.clearInterval(id);window.removeEventListener('online',check)};
  },[]);
  async function install(){
    if(locked.current || unsafe.current)return;
    locked.current=true;
    setError('');
    try {
      if(!release?.installed){await window.cortex.update('releases');return}
      if(phase!=='ready'){
        setPhase('downloading');
        await window.cortex.update('download');
      }
      if(unsafe.current || !document.hasFocus()){setPhase('ready');return}
      await window.cortex.update('install');
    } catch {
      setError('Update failed');
      setPhase('idle');
    } finally {locked.current=false}
  }
  if(!settings && !release?.version)return null;
  const busy=phase==='checking'||phase==='downloading';
  const pending=!!release?.version;
  const wait=pending && release?.installed && blocked;
  return <div className="update-notice">
    <span role="status">{error || (phase==='checking'?'Checking GitHub…':phase==='downloading'?'Verifying download…':
      wait?'Finish work or save edits first':pending?'Update available · '+release.version:
      release?'Pixel '+release.current+' · Up to date':'Pixel updates')}</span>
    <GlassButton size="sm" className={pending?'accent':''} disabled={busy||wait}
      title={pending?'Pixel will restart. Session API keys must be entered again.':'Check GitHub for a new Windows version'}
      onClick={()=>void (pending?install():check())}>
      {!pending?'Check for updates':!release.installed?'View release':phase==='ready'?'Restart to update':phase==='downloading'?'Updating…':'Update now'}
    </GlassButton>
  </div>;
}
