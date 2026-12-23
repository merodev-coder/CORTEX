import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('cortex', {
  openProject: () => ipcRenderer.invoke('app:open-project') as Promise<void>,
  backendHealth: () => ipcRenderer.invoke('backend:health') as Promise<
    { status: 'online'; payload: unknown } | { status: 'offline' }
  >,
});
