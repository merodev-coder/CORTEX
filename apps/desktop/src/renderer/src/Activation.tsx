import { useEffect, useState } from 'react';
import { GlassButton } from '../../../../visuals/controls/glass-button';
import { GlassSelect } from '../../../../visuals/controls/glass-select';
import { GlassInput } from '../../../../visuals/controls/glass-input';

export function Activation() {
  const [visible,setVisible]=useState(true);
  useEffect(()=>{void window.cortex.friendVisible().then(setVisible)},[]);
  const [current,setCurrent]=useState('');
  const [value,setValue]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{void window.cortex.trigger().then(v=>{setValue(v);setCurrent(v)})},[]);
  const custom = value.includes('+') || value==='custom';
  async function save(){
    setBusy(true);
    try {
      const saved=await window.cortex.setTrigger(value);
      setCurrent(saved);
      setMessage('Saved on this device.');
    } catch {setMessage('Could not save this trigger. Try another shortcut.');}
    finally {setBusy(false)}
  }
  return <div className="activation">
    <h1>Desktop companion</h1>
    <GlassButton onClick={async()=>setVisible(await window.cortex.friendVisible(!visible))}>{visible?'Hide character':'Show character'}</GlassButton>
    <p>While Backsol is running, click the character or use your shortcut to open a listening panel at the top of the screen. Local requests can run after one phrase. API requests wait for Send. Escape closes the panel.</p>
    <div>
      <GlassSelect label={<span className="text-white">Shortcut</span>} disabled={busy} value={custom?'custom':value} onValueChange={v=>{if(v)setValue(v);setMessage('')}} options={[{"value":"alt","label":"Double-tap left Alt"},{"value":"mouse4","label":"Mouse side button 1"},{"value":"mouse5","label":"Mouse side button 2"},{"value":"custom","label":"Custom keyboard shortcut"},{"value":"off","label":"No shortcut"}]}/>
    </div>
    {custom && <GlassInput aria-label="Record shortcut" readOnly disabled={busy} placeholder="Press a modifier and a letter or number" value={value==='custom'?'':value}
      onKeyDown={event=>{
        if(event.key==='Tab')return;
        event.preventDefault();
        if (!/^[a-z0-9]$/i.test(event.key) || !(event.ctrlKey || event.altKey || event.shiftKey)) return;
        setValue([event.ctrlKey?'Ctrl':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',event.key.toUpperCase()].filter(Boolean).join('+'));
      }}/>}
    <p>{custom?'Global shortcuts may override commands in other apps.':value==='off'?'Use the taskbar to return to Backsol.':'Windows may also pass this input to the foreground app.'}</p>
    <GlassButton material="tinted" className="accent" disabled={busy || !value || value===current || value==='custom'} onClick={()=>void save()}>Save changes</GlassButton>
    <p role="status">{message}</p>
  </div>
}
