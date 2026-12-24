import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '../../visuals/controls/glass-button';
import { GlassTabs } from '../../visuals/controls/glass-tabs';
import { Offline } from './Offline';
import { Landscape } from './Landscape';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource-variable/inter';
import { github, installerUrl } from './windows-release';
import './index.css';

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
        const latest = await fetch('https://api.github.com/repos/merodev-coder/PIXEL/releases/latest', {
          signal: AbortSignal.timeout(7000), redirect: 'error'
        });
        if (!latest.ok && latest.status !== 404) throw new Error();
        url = latest.ok ? installerUrl(await latest.json()) : null;
      }
      if (!url) return setStatus('The Windows build hasn’t been published yet. You can run Backsol from source in the meantime.');
      if (typeof url !== 'string' || !url.startsWith(github+'/releases/download/')) throw new Error();
      if (dialog.current?.open) {
        setStatus('Windows x64 · Unsigned preview. Windows may block installation. Chat with an Ollama model or connect your own API.');
        setDownloadUrl(url);
      }
    } catch { setStatus('Couldn’t check for a Windows build. Check GitHub Releases directly.'); }
  }
  return <>
    <GlassButton size="md" material="tinted" className="download" onClick={download}><svg viewBox="0 0 22 22" width="23" aria-hidden="true"><path fill="currentColor" d="M0 0h10v10H0zM12 0h10v10H12zM0 12h10v10H0zM12 12h10v10H12z"/></svg>Download for Windows</GlassButton>
    <dialog ref={dialog} aria-label="Windows download"><h2>Backsol for Windows</h2><p role="status">{status}</p>
      {downloadUrl && <p><GlassButton asChild className="download"><a href={downloadUrl}>Download installer ↓</a></GlassButton></p>}
      <a href={github+'/releases'}>Releases ↗</a> · <a href={github+'#development'}>Setup guide ↗</a>
      <GlassButton onClick={()=>dialog.current?.close()} material="tinted" className="bg-neutral-900 text-white">Close</GlassButton>
    </dialog>
  </>;
}

function App() {
  const [active,setActive] = useState(0);
  const [demo,setDemo]=useState(false);
  const track = useRef<HTMLElement>(null);
  useEffect(() => {
    const scenes = Array.from(document.querySelectorAll('main > section'));
    const measure = () => {
      let closest = 0, distance = Infinity;
      for (const [i, scene] of scenes.entries()) {
        const { top, height } = scene.getBoundingClientRect();
        const offset = (top + height / 2 - innerHeight / 2) / innerHeight;
        if (Math.abs(offset) < distance) { closest = i; distance = Math.abs(offset); }
        (scene as HTMLElement).style.setProperty('--offset', String(Math.max(-1, Math.min(1, offset))));
      }
      setActive(closest);
      const progress = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      track.current?.style.setProperty('--progress', String((1 + 2 * progress) / 3));
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, []);
  return <main>
    <Landscape/>
    <div className="character">
      <GlassButton pull={false} className="buddy" aria-label="Preview the desktop companion" aria-pressed={demo} onClick={()=>setDemo(!demo)}>
        <span className="sprite"/>
      </GlassButton>
      <div className="hint" role="status">{demo ? <><span className="bars">{[20,52,80,100,68,46,22].map((h,i)=><i key={i} style={{height:h+'%',animationDelay:-i*.17+'s'}}/>)}</span>Voice preview</> : ['Click me!','Alt + Alt','Your PC'][active]}</div>
    </div>
    <header><a className="brand" href="#overview"><span className="sprite"/>Backsol</a>
      <nav><GlassTabs size="sm" aria-label="Sections" value={sections[active]}
        options={sections.map(value=>({value,label:value}))}
        onValueChange={value=>{location.hash=value.toLowerCase()}}/></nav>
      <GlassButton asChild size="sm" className="git"><a href={github}>GitHub ↗</a></GlassButton>
    </header>
    <section id="overview">
      <div className="copy"><h1>A little help.<br/><em>Right here.</em></h1>
        <p>Meet Backsol, a tiny companion for Windows. Click to talk, ask a question or turn a thought into a folder full of notes.</p><Download/>
      </div>
    </section>
    <section id="shortcuts"><div className="copy"><h2>Click once.<br/><em>Or tap twice.</em></h2>
      <p>Drag your companion anywhere on the desktop. Click to speak or double-tap Left Alt. Change the shortcut in Settings.</p>
      <a href="#privacy">How privacy works ↓</a></div></section>
    <section id="privacy"><div className="copy"><h2>Your files.<br/><em>Your call.</em></h2>
      <p>Choose the folders Backsol can use. Run Ollama offline or connect an API that receives your messages and attached text.</p>
      <a href={github+'/blob/main/SECURITY.md'}>Read the security model ↗</a><Offline/></div></section>
    <footer><a href={'#'+sections[(active+1)%3].toLowerCase()} aria-label={active === 2 ? 'Back to overview' : 'Next section'}>
      0{active+1} / 03 <span><i ref={track}/></span>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" style={{transform:active===2?'rotate(180deg)':undefined}}><path d="M12 3v17m-7-7 7 7 7-7"/></svg>
    </a></footer>
  </main>
}
createRoot(document.getElementById('root')!).render(<App/>);
