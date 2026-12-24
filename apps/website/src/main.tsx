import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '../../visuals/controls/glass-button';
import { GlassTabs } from '../../visuals/controls/glass-tabs';
import { Offline } from './Offline';
import { Buddy } from './Buddy';
import { Landscape } from './Landscape';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource-variable/inter';
import { github, installerUrl } from './windows-release';
import './index.css';

const sections = ['Overview','Shortcuts','Files','Tasks','Models','Privacy'];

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
      if (!url) return setStatus('The Windows build hasn’t been published yet. You can run Pixel from source in the meantime.');
      if (typeof url !== 'string' || !url.startsWith(github+'/releases/download/')) throw new Error();
      if (dialog.current?.open) {
        setStatus('Windows x64 · Unsigned preview. Windows may block installation. Chat with an Ollama model or connect your own API.');
        setDownloadUrl(url);
      }
    } catch { setStatus('Couldn’t check for a Windows build. Check GitHub Releases directly.'); }
  }
  return <>
    <GlassButton size="md" material="tinted" className="download" onClick={download}><svg viewBox="0 0 22 22" width="23" aria-hidden="true"><path fill="currentColor" d="M0 0h10v10H0zM12 0h10v10H12zM0 12h10v10H0zM12 12h10v10H12z"/></svg>Download for Windows</GlassButton>
    <dialog ref={dialog} aria-label="Windows download"><h2>Pixel for Windows</h2><p role="status">{status}</p>
      {downloadUrl && <p><GlassButton asChild className="download"><a href={downloadUrl}>Download installer ↓</a></GlassButton></p>}
      <a href={github+'/releases'}>Releases ↗</a> · <a href={github+'#development'}>Setup guide ↗</a>
      <GlassButton onClick={()=>dialog.current?.close()} material="tinted" className="bg-neutral-900 text-white">Close</GlassButton>
    </dialog>
  </>;
}

function App() {
  const [active,setActive] = useState(0);
  const [demo,setDemo]=useState(false);

  useEffect(() => {
    const scenes = Array.from(document.querySelectorAll('main > section'));
    let current=0,lastWheel=0,lockUntil=0,accumulated=0;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    function canStep(){
      return !document.querySelector('dialog[open]') && scenes[current].clientHeight<=innerHeight+2;
    }
    function advance(origin:number,direction:number){
      const target=scenes[origin+direction];
      if(!target)return;
      lockUntil=performance.now()+(reduced.matches?220:610);
      target.scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
    }
    // Keep touch taps and pinch gestures native. A deliberate vertical swipe
    // crosses one hill, even when native snap would return to the same stop.
    let touch:{x:number;y:number;origin:number;vertical:boolean}|undefined;
    function start(event:TouchEvent){
      const point=event.touches[0];
      touch=event.touches.length===1 && canStep() && performance.now()>=lockUntil
        ?{x:point.clientX,y:point.clientY,origin:current,vertical:false}:undefined;
    }
    function move(event:TouchEvent){
      if(!touch)return;
      if(event.touches.length!==1||!event.cancelable){touch=undefined;return}
      const point=event.touches[0];
      const dx=Math.abs(point.clientX-touch.x),dy=Math.abs(point.clientY-touch.y);
      if(!touch.vertical && dx>dy){touch=undefined;return}
      if(dy>5)touch.vertical=true;
      if(touch.vertical)event.preventDefault();
    }
    function end(event:TouchEvent){
      const swipe=touch;
      touch=undefined;
      if(!swipe?.vertical || event.touches.length || !canStep())return;
      const delta=swipe.y-event.changedTouches[0].clientY;
      if(Math.abs(delta)>=28)advance(swipe.origin,Math.sign(delta));
    }
    function cancel(){touch=undefined}
    function wheel(event:WheelEvent){
      // Preserve pinch zoom, nested scrolling, and reading oversized sections.
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.defaultPrevented||
         !event.cancelable||Math.abs(event.deltaX)>=Math.abs(event.deltaY)||
         !canStep())return;
      event.preventDefault();
      const now=performance.now();
      const gap=now-lastWheel;
      lastWheel=now;
      const dy=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
      if(now<lockUntil||gap<95&&Math.abs(dy)<6&&now-lockUntil<300)return;
      if(gap>150||Math.sign(accumulated)!==Math.sign(dy))accumulated=0;
      accumulated+=dy;
      if(Math.abs(accumulated)<8)return;
      advance(current,Math.sign(accumulated));
      accumulated=0;
    }
    const measure = () => {
      let closest = 0, distance = Infinity;
      for (const [i, scene] of scenes.entries()) {
        const { top, height } = scene.getBoundingClientRect();
        const offset = (top + height / 2 - innerHeight / 2) / innerHeight;
        if (Math.abs(offset) < distance) { closest = i; distance = Math.abs(offset); }
        (scene as HTMLElement).style.setProperty('--offset', String(Math.max(-1, Math.min(1, offset))));
      }
      current=closest;
      setActive(closest);
    };
    measure();
    window.addEventListener('touchstart',start,{passive:true});
    window.addEventListener('touchmove',move,{passive:false});
    window.addEventListener('touchend',end,{passive:true});
    window.addEventListener('touchcancel',cancel);
    window.addEventListener('wheel',wheel,{passive:false});
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('touchstart',start);
      window.removeEventListener('touchmove',move);
      window.removeEventListener('touchend',end);
      window.removeEventListener('touchcancel',cancel);
      window.removeEventListener('wheel',wheel);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, []);
  return <main>
    <Landscape/>
    <div className="character">
      <GlassButton pull={false} className="buddy" aria-label="Preview the desktop companion" aria-pressed={demo} onClick={()=>setDemo(!demo)}>
        <Buddy/>
      </GlassButton>
      <div className="hint" role="status">{demo ? <><span className="bars">{[20,52,80,100,68,46,22].map((h,i)=><i key={i} style={{height:h+'%',animationDelay:-i*.17+'s'}}/>)}</span>Voice preview</> : ['Click me!','Tap Alt twice','New folder!','Plan saved','Your model','Home base'][active]}</div>
    </div>
    <header><a className="brand" href="#overview"><span className="sprite"/>Pixel</a>
      <nav><GlassTabs className="sky-tabs" highlightClassName="sky-highlight" size="sm" aria-label="Sections" value={sections[active]}
        options={sections.map((value,i)=>({value,label:<>{i<2?<><span className="wide-label">{value}</span><span className="short-label">{i?'Keys':'Home'}</span></>:value}</>,'aria-label':value}))}
        onValueChange={value=>{location.hash=value.toLowerCase()}}/></nav>
      <GlassButton asChild size="sm" className="git"><a href={github}>GitHub ↗</a></GlassButton>
    </header>
    <section id="overview">
      <div className="copy"><h1>A little help.<br/><em>Right here.</em></h1>
        <p>Meet Pixel, your AI companion for Windows. Click to talk, ask a question or create a folder full of notes.</p><Download/>
      </div>
    </section>
    <section id="shortcuts"><div className="copy"><h2>Click once.<br/><em>Or tap twice.</em></h2>
      <p>Click Pixel or double-tap Left Alt and say “Open Paint.” Review the action before it runs. You can change the shortcut in Settings.</p>
</div></section>
    <section id="files"><div className="copy"><h2>Start with<br/><em>a folder.</em></h2>
      <p>Choose a workspace, then ask Pixel to “Create a folder named Trip with plans.txt and packing.txt.” Check the filenames and approve.</p>
    </div></section>
    <section id="tasks"><div className="copy"><h2>One idea.<br/><em>Next steps.</em></h2>
      <p>Tell Pixel what you want to build. Review the suggested steps, save them as tasks and pick up where you left off.</p>
    </div></section>
    <section id="models"><div className="copy"><h2>Choose<br/><em>your AI.</em></h2>
      <p>Run a model offline with Ollama. Or enter a compatible API URL, model name and optional key in Settings. No Ollama required for API chat.</p>
    </div></section>
    <section id="privacy"><div className="copy"><h2>Your files.<br/><em>Your call.</em></h2>
      <p>You choose which folders Pixel can use. An external API receives your messages, chat context and attached text.</p>
      <a href={github+'/blob/main/SECURITY.md'}>Read the security model ↗</a><Offline/></div></section>

  </main>
}
createRoot(document.getElementById('root')!).render(<App/>);
