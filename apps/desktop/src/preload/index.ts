import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('cortex', {
  openProject: () => ipcRenderer.invoke('app:open-project') as Promise<void>,
  backendHealth: () => ipcRenderer.invoke('backend:health') as Promise<
    { status: 'online'; payload: unknown } | { status: 'offline' }
  >,
  ollamaStatus: () => ipcRenderer.invoke('provider:ollama-status') as Promise<unknown>,
  listConversations: () => ipcRenderer.invoke('conversation:list') as Promise<unknown>,
  getConversation: (id: string) => ipcRenderer.invoke('conversation:get', id) as Promise<unknown>,
  createConversation: (model: string) => ipcRenderer.invoke('conversation:create', { model }) as Promise<unknown>,
  deleteConversation: (id: string) => ipcRenderer.invoke('conversation:delete', id) as Promise<void>,
  selectConversationModel: (id: string, model: string) => ipcRenderer.invoke('conversation:model', { id, model }) as Promise<unknown>,
  streamMessage: (id: string, content: string, requestId: string, retry = false) => ipcRenderer.send('conversation:stream', { id, content, requestId, retry }),
  cancelMessage: (requestId: string) => ipcRenderer.send('conversation:cancel', requestId),
  onConversationEvent: (callback: (event: { requestId: string; event: string; data: unknown }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const candidate = payload as { requestId?: unknown; event?: unknown; data?: unknown };
      if (typeof candidate.requestId === 'string' && typeof candidate.event === 'string') {
        callback({ requestId: candidate.requestId, event: candidate.event, data: candidate.data });
      }
    };
    ipcRenderer.on('conversation:event', listener);
    return () => ipcRenderer.removeListener('conversation:event', listener);
  },
});
