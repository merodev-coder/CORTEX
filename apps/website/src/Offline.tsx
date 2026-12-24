import { useState } from 'react';
import { GlassActionButton } from '../../visuals/controls/glass-action-button';

async function install() {
  if (!('serviceWorker' in navigator)) throw new Error('Offline mode unavailable');
  const registration = await navigator.serviceWorker.register('/offline.js',{updateViaCache:'none'});
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw new Error('No service worker');
  if (worker.state !== 'activated') await new Promise<void>((resolve,reject)=>{
    const check = () => {
      if (worker.state === 'activated') resolve();
      if (worker.state === 'redundant') reject(new Error('Installation failed'));
    };
    worker.addEventListener('statechange',check);
    check();
  });
  await new Promise<void>((resolve,reject)=>{
    const channel = new MessageChannel();
    channel.port1.onmessage = e => {
      channel.port1.close();
      if (e.data === true) resolve(); else reject(new Error('Incomplete cache'));
    };
    worker.postMessage('verify',[channel.port2]);
  });
}

export function Offline(){
  const [message,show]=useState('');
  async function deploy(){
    show('');
    let timer=0;
    try{
      await Promise.race([install(),new Promise<never>((_,reject)=>{
        timer=window.setTimeout(()=>reject(new Error('Timed out')),45000);
      })]);
      show('This site is available offline in this browser.');
    }finally{window.clearTimeout(timer)}
  }
  return <div className="deploy">
    <GlassActionButton material="tinted" className="bg-neutral-900 text-white"
      pendingLabel="Deploying…" successLabel="Deployed" errorLabel="Retry"
      onAction={deploy} onActionError={()=>show('Could not save the site. Check your connection and browser storage.')}>Deploy</GlassActionButton>
    <small role="status">{message||'Save this website for offline viewing on this device.'}</small>
  </div>
}
