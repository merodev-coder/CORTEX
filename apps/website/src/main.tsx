import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { Mark, Signal } from '../../visuals/Signal';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter/wght-italic.css';
import './index.css';

gsap.registerPlugin(ScrollTrigger);
import { github, installerUrl } from './windows-release';
const sections = ['Overview','Shortcuts','Privacy'];

function Download() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  async function download() {
    setDownloadUrl(null);
    dialog.current?.showModal();
    setStatus('Looking for the latest Windows release…');
    try {
      const response = await fetch('/api/windows', { signal: AbortSignal.timeout(7000) });
      let url: string | null;
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        ({ url } = await response.json());
      } else {
        // Static hosts may return a 404 or serve index.html for the API path.
        const latest = await fetch('https://api.github.com/repos/merodev-coder/CORTEX/releases/latest', {
          signal: AbortSignal.timeout(7000), redirect: 'error'
        });
        if (!latest.ok && latest.status !== 404) throw new Error();
        url = latest.ok ? installerUrl(await latest.json()) : null;
      }
      if (!url) return setStatus('The Windows build hasn’t been published yet. You can run CORTEX from source in the meantime.');
      if (typeof url !== 'string' || !url.startsWith(github+'/releases/download/')) throw new Error();
      if (dialog.current?.open) {
        setStatus('Windows x64 · Unsigned preview. Windows may block installation. Local chat requires Ollama and a model.');
        setDownloadUrl(url);
      }
    } catch { setStatus('Couldn’t check for a Windows build. Check GitHub Releases directly.'); }
  }
  return <>
    <button className="download" onClick={download}><svg viewBox="0 0 22 22" width="23" aria-hidden="true"><path fill="currentColor" d="M0 0h10v10H0zM12 0h10v10H12zM0 12h10v10H0zM12 12h10v10H12z"/></svg>Download for Windows</button>
    <dialog ref={dialog} aria-label="Windows download"><h2>CORTEX for Windows</h2><p role="status">{status}</p>
      {downloadUrl && <p><a className="download" href={downloadUrl}>Download installer ↓</a></p>}
      <a href={github+'/releases'}>Releases ↗</a> · <a href={github+'#development'}>Setup guide ↗</a>
      <GlassButton onClick={()=>dialog.current?.close()} material="tinted" className="bg-[#dcf64c] text-black">Close</GlassButton>
    </dialog>
  </>;
}

function App() {
  const [active,setActive] = useState(0);
  const [paused,setPaused] = useState(false);
  useEffect(()=>{
    const scenes = Array.from(document.querySelectorAll('section'));
    const sync = () => setActive(scenes.reduce((index,scene,i)=>scene.getBoundingClientRect().top <= innerHeight*.5 ? i : index,0));
    sync();
    window.addEventListener('scroll',sync,{passive:true});
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)',()=>{
      scenes.slice(1).forEach(scene=>{
        gsap.fromTo(scene,{clipPath:'ellipse(0% 0% at 95% 98%)'},{
          clipPath:'ellipse(150% 150% at 95% 98%)',ease:'none',
          scrollTrigger:{trigger:scene,start:'top bottom',end:'top top',scrub:true}
        });
      });
    });
    return ()=>{media.revert();window.removeEventListener('scroll',sync)};
  },[]);
  return <main className={paused?'paused':''}>
    <header><a className="brand" href="#overview"><Mark/>CORTEX</a>
      <nav>{sections.map((name,i)=><a key={name} aria-current={i===active?'location':undefined} href={'#'+name.toLowerCase()}>{name}</a>)}</nav>
      <a className="git" href={github}>GitHub ↗</a>
    </header>
    <section id="overview">
      <div className="copy"><h1>One shortcut.<br/>Your <em>AI.</em></h1>
        <p>A private AI assistant that runs on your PC.</p><Download/>
      </div>
      <div className="voice" aria-label="Voice animation preview">
        <Signal paused={paused}/>
        <div className="bubble" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>
          <span>Listening…</span><div className="bars">{[20,52,80,100,68,46,22].map((h,i)=><i key={i} style={{height:h+'%',animationDelay:-i*.17+'s',animationDuration:(.48+i*.047)+'s'}}/>)}</div>
        </div>
      </div>
    </section>
    <section id="shortcuts"><div className="copy"><h2>Tap twice.<br/><em>Ask away.</em></h2>
      <p>Double-tap Alt to bring CORTEX forward. Choose a different trigger in Settings to fit your workflow.</p>
      <a href="#privacy">How privacy works ↓</a></div><div className="keys"><kbd>Alt</kbd><kbd>Alt</kbd></div></section>
    <section id="privacy"><div className="copy"><h2>Your files.<br/><em>Your call.</em></h2>
      <p>Chat with Ollama on your PC. Choose which folders CORTEX can access and review proposed files before they’re created.</p>
      <a href={github+'/blob/main/SECURITY.md'}>Read the security model ↗</a></div>
      <div className="seal"><Mark/></div></section>
    <footer><a href={'#'+sections[(active+1)%3].toLowerCase()} aria-label="Next section">0{active+1} / 03 <span><i style={{width:(active+1)*100/3+'%'}}/></span></a>
      <button aria-label={paused?'Play animation':'Pause animation'} onClick={()=>setPaused(!paused)}>{paused?'▶':'Ⅱ'}</button></footer>
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>);
