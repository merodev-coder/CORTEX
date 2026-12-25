import {useEffect, useRef, useState} from 'react';
import {GlassButton} from '../../../../visuals/controls/glass-button';

export type ReleaseInfo={current:string; developer?:boolean; version?:string; installed:boolean};

export function Updates({settings,blocked}:{settings:boolean;blocked:boolean}){
  const [release,setRelease]=useState<ReleaseInfo>();
  const [phase,setPhase]=useState<'idle'|'checking'|'downloading'|'ready'>('idle');
  const [error,setError]=useState('');
  const [percent,setPercent]=useState(0);
  useEffect(()=>window.cortex.updateProgress(setPercent),[]);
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
        setPercent(0);
        setPhase('downloading');
        await window.cortex.update('download');
      }
      if(unsafe.current || !document.hasFocus()){setPhase('ready');return}
      await window.cortex.update('install');
    } catch (error) {
      const reason=String(error);
      setError(reason.includes('ENOSPC')?'Free up disk space':/verification|changed/.test(reason)?'Verification failed':
        /EACCES|EPERM/.test(reason)?'Windows blocked access':'Transfer or launch interrupted');
      setPhase('idle');
    } finally {locked.current=false}
  }
  if(!settings && !release?.version)return null;
  if(release?.developer)return <div className="update-notice">Developer build · Whisper Small English</div>;
  const busy=phase==='checking'||phase==='downloading';
  const pending=!!release?.version;
  const wait=pending && release?.installed && blocked;
  return <div className="update-notice">
    <span role="status">{error || (phase==='checking'?'Checking GitHub…':phase==='downloading'?(percent===100?'Verifying…':'Downloading '+percent+'%'):
      wait?'Finish work or save edits first':pending?'Update available · '+release.version:
      release?'Pixel '+release.current+' · Up to date':'Pixel updates')}</span>
    <GlassButton size="sm" className={pending?'accent':''} disabled={busy||wait}
      title={pending?'Pixel will restart. Session API keys must be entered again.':'Check GitHub for a new Windows version'}
      onClick={()=>void (pending?install():check())}>
      {!pending?'Check for updates':!release.installed?'View release':phase==='ready'?'Restart to update':phase==='downloading'?'Updating…':'Update now'}
    </GlassButton>
    {error&&<GlassButton size="sm" onClick={()=>void window.cortex.update('releases')}>Open releases</GlassButton>}
  </div>;
}
