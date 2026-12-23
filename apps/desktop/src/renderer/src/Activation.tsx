import { useEffect, useState } from 'react';
import { GlassButton } from '@/components/liquid-glass/glass-button';

export function Activation() {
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
    <h1>Activation</h1>
    <p>Bring CORTEX forward while the app is running. Use the microphone button to dictate a message.</p>
    <label>Open CORTEX with
      <select disabled={busy} value={custom?'custom':value} onChange={event=>{setValue(event.target.value);setMessage('')}}>
        <option value="alt">Double-tap left Alt</option>
        <option value="mouse4">Mouse side button 1</option>
        <option value="mouse5">Mouse side button 2</option>
        <option value="custom">Custom keyboard shortcut</option>
        <option value="off">No shortcut</option>
      </select>
    </label>
    {custom && <input aria-label="Record shortcut" readOnly disabled={busy} placeholder="Press a modifier and a letter or number" value={value==='custom'?'':value}
      onKeyDown={event=>{
        if(event.key==='Tab')return;
        event.preventDefault();
        if (!/^[a-z0-9]$/i.test(event.key) || !(event.ctrlKey || event.altKey || event.shiftKey)) return;
        setValue([event.ctrlKey?'Ctrl':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',event.key.toUpperCase()].filter(Boolean).join('+'));
      }}/>}
    <p>{custom?'Global shortcuts may override commands in other apps.':value==='off'?'Use the taskbar to return to CORTEX.':'Windows may also pass this input to the foreground app.'}</p>
    <GlassButton material="tinted" className="accent" disabled={busy || !value || value===current || value==='custom'} onClick={()=>void save()}>Save changes</GlassButton>
    <p role="status">{message}</p>
  </div>
}
