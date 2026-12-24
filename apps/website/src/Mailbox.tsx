import {useRef,useState} from 'react';
import {GlassButton} from '../../visuals/controls/glass-button';

const mail=[
  ['Me: “I’ll organize my desktop tomorrow.”','My desktop, three years later','New folder (847)'],
  ['“Send me the final version.”','Me, opening the project folder','final_FINAL_v9_really-final.zip'],
  ['“It’s just a tiny change.”','My computer at 2 AM','Installing update 1 of 87']
];

export function Mailbox(){
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const [title,caption,line]=mail[index];
  return <>
    <div className="mail-target" hidden>
      <GlassButton aria-label="Open Pixel’s mailbox" pull={false} className="mail-hit rounded-md"
        onClick={()=>dialog.current?.showModal()}><span aria-hidden="true"/></GlassButton>
    </div>
    <dialog className="letter" aria-label="Mail from Pixel" ref={dialog}
      onClose={()=>setIndex(n=>(n+1)%mail.length)}>
      <small>Pixel Post</small>
      <h2>{title}</h2>
      <div className="postcard">
        <span key={index} className="mail-pixel" aria-hidden="true"/>
        <strong>{line}</strong>
      </div>
      <p>{caption}</p>
      <div className="mail-actions">
        <GlassButton material="tinted" className="next-letter" onClick={()=>setIndex(n=>(n+1)%mail.length)}>Next letter</GlassButton>
        <GlassButton material="tinted" className="bg-neutral-900 text-white" onClick={()=>dialog.current?.close()}>Close</GlassButton>
      </div>
    </dialog>
  </>;
}
