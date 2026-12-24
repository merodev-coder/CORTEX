import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('cortex', {
  update: (action:string)=>ipcRenderer.invoke('pixel:update',action),
  updateProgress:(callback:(percent:number)=>void)=>{
    const listener=(_:unknown,percent:number)=>callback(percent);
    ipcRenderer.on('update:progress',listener);
    return ()=>ipcRenderer.removeListener('update:progress',listener);
  },
  accessSettings: (input:unknown) => ipcRenderer.invoke('access:settings',input),
  friendVisible: (value?:boolean)=>ipcRenderer.invoke('friend:visible',value),
  gesture:(mode:string)=>ipcRenderer.send('friend:gesture',mode),
  finishVoice:()=>ipcRenderer.invoke('voice:finish'),
  onFriend:(callback:(channel:string,value:string|null)=>void)=>{
    const pose=(_:unknown,value:string)=>callback('pose',value);
    const session=(_:unknown,value:string|null)=>callback('session',value);
    ipcRenderer.on('friend:pose',pose);
    ipcRenderer.on('friend:session',session);
    return ()=>{
      ipcRenderer.removeListener('friend:pose',pose);
      ipcRenderer.removeListener('friend:session',session);
    };
  },
  onListening:(callback:(active:boolean)=>void)=>{
    const listener=(_:unknown,active:boolean)=>callback(active);
    ipcRenderer.on('friend:listening',listener);
    return ()=>ipcRenderer.removeListener('friend:listening',listener);
  },
  trigger: () => ipcRenderer.invoke('activation:get'),
  quickAsk: (data: unknown) => ipcRenderer.invoke('quick:ask',data),
  dismiss: () => ipcRenderer.send('quick:close'),
  configure: (config: unknown) => ipcRenderer.invoke('provider:configure', config),
  newTextFile: (id:string,path:string) => ipcRenderer.invoke('workspace:new-file',{id,path}),
  setTrigger: (value: string) => ipcRenderer.invoke('activation:set', value),
  onActivate: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('activation:open', listener);
    return () => ipcRenderer.removeListener('activation:open', listener);
  },
  dictate: () => ipcRenderer.invoke('voice:start'),
  onLevel: (callback:(level:number)=>void) => {
    const listener = (_event:Electron.IpcRendererEvent, level:number) => callback(level);
    ipcRenderer.on('voice:level',listener);
    return () => ipcRenderer.removeListener('voice:level',listener);
  },
  stopVoice: () => ipcRenderer.invoke('voice:stop'),
  openProject: () => ipcRenderer.invoke('app:open-project') as Promise<void>,
  backendHealth: () => ipcRenderer.invoke('backend:health') as Promise<
    { status: 'online'; payload: unknown } | { status: 'offline' }
  >,
  ollamaStatus: () => ipcRenderer.invoke('provider:ollama-status') as Promise<unknown>,
  listConversations: () => ipcRenderer.invoke('conversation:list') as Promise<unknown>,
  listTasks: () => ipcRenderer.invoke('task:list') as Promise<unknown>,
  createTask: (description: string, conversationId?: string | null) => ipcRenderer.invoke('task:create', { description, conversationId }) as Promise<unknown>,
  createTasks: (descriptions: string[], conversationId?: string | null) => ipcRenderer.invoke('task:create-many', { descriptions, conversationId }) as Promise<unknown>,
  createPlan: (id: string, goal: string, requestId: string) => ipcRenderer.invoke('agent:plan', { id, goal, requestId }) as Promise<unknown>,
  draftTask: (id: string, previousId: string | null, requestId: string) => ipcRenderer.invoke('agent:draft', { id, previousId, requestId }) as Promise<unknown>,
  proposeFile: (id: string, goal: string, requestId: string) => ipcRenderer.invoke('agent:file-proposal', { id, goal, requestId }) as Promise<unknown>,
  cancelAgentOperation: (requestId: string) => ipcRenderer.invoke('agent:cancel', { requestId }) as Promise<{ cancelled: boolean }>,
  transitionTask: (id: string, state: 'running' | 'completed' | 'failed' | 'cancelled', outcome?: { result?: string; errorCode?: string }) => ipcRenderer.invoke('task:transition', { id, state, ...outcome }) as Promise<unknown>,
  getConversation: (id: string) => ipcRenderer.invoke('conversation:get', id) as Promise<unknown>,
  createConversation: (model: string) => ipcRenderer.invoke('conversation:create', { model }) as Promise<unknown>,
  deleteConversation: (id: string) => ipcRenderer.invoke('conversation:delete', id) as Promise<void>,
  selectConversationModel: (id: string, model: string) => ipcRenderer.invoke('conversation:model', { id, model }) as Promise<unknown>,
  streamMessage: (id: string, content: string, requestId: string, retry = false, attachments?: Array<{ name: string; content: string }>) => ipcRenderer.send('conversation:stream', { id, content, requestId, retry, attachments }),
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
  listWorkspaces: () => ipcRenderer.invoke('workspace:list') as Promise<Array<{ id: string; name: string }>>,
  chooseWorkspace: () => ipcRenderer.invoke('workspace:choose') as Promise<{ id: string; name: string } | null>,
  revokeWorkspace: (id: string) => ipcRenderer.invoke('workspace:revoke', id) as Promise<void>,
  listWorkspaceFiles: (id: string, path: string) => ipcRenderer.invoke('workspace:files', { id, path }) as Promise<Array<{ name: string; kind: 'file' | 'directory' | 'symlink' | 'other'; size: number }>>,
  readWorkspaceFile: (id: string, path: string) => ipcRenderer.invoke('workspace:read', { id, path }) as Promise<{ content: string; size: number }>,
  writeWorkspaceFile: (id: string, path: string, content: string) => ipcRenderer.invoke('workspace:write', { id, path, content }) as Promise<{ size: number }>,
  createAgentFile: (id: string, path: string, content: string) => ipcRenderer.invoke('workspace:create-agent-file', { id, path, content }) as Promise<{ cancelled: boolean; size?: number }>,
  runWorkspaceInspection: (id: string, command: 'git_status' | 'git_diff_stat' | 'git_diff' | 'git_staged_diff' | 'git_recent') => ipcRenderer.invoke('workspace:inspect', { id, command }) as Promise<unknown>,
  createWorkspaceFolder: (id: string, path: string) => ipcRenderer.invoke('workspace:mkdir', { id, path }) as Promise<void>,
  moveWorkspaceItem: (id: string, path: string, destination: string) => ipcRenderer.invoke('workspace:move', { id, path, destination }) as Promise<void>,
  deleteWorkspaceItem: (id: string, path: string) => ipcRenderer.invoke('workspace:delete', { id, path }) as Promise<{ cancelled: boolean }>,
  searchWorkspaceFiles: (id: string, query: string) => ipcRenderer.invoke('workspace:search', { id, query }) as Promise<Array<{ path: string; kind: 'file' | 'directory' }>>,
});
