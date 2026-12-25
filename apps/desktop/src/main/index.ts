import { registerActivation } from './activation.js';
import { registerUpdates } from './updates.js';
import { registerActions } from './actions.js';
import { personalAccess } from './personal.js';
import { app, BrowserWindow, dialog, ipcMain, session, shell, utilityProcess } from 'electron';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { WorkspaceFileService } from './workspaces.js';
import { WorkspaceInspectionService, workspaceInspectionCommands } from './workspace-inspections.js';

let backendOrigin = 'http://127.0.0.1:4317';
const backendTokenPath = join(getPixelDataDirectory(), 'desktop-api-token');
const streamControllers = new Map<string, AbortController>();
const agentOperationControllers = new Map<string, AbortController>();
let cachedApiToken: string | undefined;

const conversationId = z.string().uuid();
const createConversationInput = z.object({ model: z.string().trim().min(1).max(200) }).strict();
const modelInput = z.object({ id: conversationId, model: z.string().trim().min(1).max(200) }).strict();
const taskCreateInput = z.object({ description: z.string().trim().min(1).max(4000), conversationId: conversationId.nullable().optional() }).strict();
const taskBatchInput = z.object({ descriptions: z.array(z.string().trim().min(1).max(4000)).min(1).max(12), conversationId: conversationId.nullable().optional() }).strict();
const agentPlanInput = z.object({ id: conversationId, goal: z.string().trim().min(3).max(4000) }).strict();
const agentOperationInput = agentPlanInput.extend({ requestId: conversationId }).strict();
const draftInput = z.object({ id: conversationId, previousId: conversationId.nullable(), requestId: conversationId }).strict();
const agentCancelInput = z.object({ requestId: conversationId }).strict();
const agentFilePath = z.string().trim().min(1).max(2000).refine((path) => {
  if (path.startsWith('/') || path.startsWith('\\') || /^[A-Za-z]:/.test(path)) return false;
  return path.split(/[\\/]/).every((segment) => segment.length > 0 && segment !== '.' && segment !== '..'
    && !/[<>:"|?*\x00-\x1f]/.test(segment) && !/[. ]$/.test(segment)
    && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment));
}, 'File path must stay within the selected workspace');
const workspaceAgentFileInput = z.object({
  id: conversationId,
  path: agentFilePath,
  content: z.string().min(1).max(2_097_152).refine((content) => !content.includes('\0'), 'File content must be text'),
}).strict();
const taskTransitionInput = z.object({
  id: conversationId,
  state: z.enum(['running', 'completed', 'failed', 'cancelled']),
  result: z.string().max(16_000).optional(),
  errorCode: z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9_.-]+$/).optional(),
}).strict();
const sendInput = z.object({
  id: conversationId,
  content: z.string().trim().min(1).max(16_000),
  requestId: z.string().uuid(),
  retry: z.boolean().optional(),
  attachments: z.array(z.object({ name: z.string().trim().min(1).max(255), content: z.string().max(12_000) }).strict()).max(1).optional(),
}).strict();
const workspacePathInput = z.object({ id: conversationId, path: z.string().max(2000).default('') }).strict();
const workspaceFileInput = z.object({ id: conversationId, path: z.string().min(1).max(2000) }).strict();
const workspaceWriteInput = workspaceFileInput.extend({ content: z.string().max(2_100_000) }).strict();
const workspaceMoveInput = workspaceFileInput.extend({ destination: z.string().min(1).max(2000) }).strict();
const workspaceInspectionInput = z.object({
  id: conversationId,
  command: z.enum(['git_status', 'git_diff_stat', 'git_diff', 'git_staged_diff', 'git_recent']),
}).strict();

function getPixelDataDirectory(): string {
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'CORTEX');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'CORTEX');
  return join(process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'CORTEX');
}

async function backendHeaders(initial?: HeadersInit): Promise<Headers> {
  if (!cachedApiToken) {
    const token = (await readFile(backendTokenPath, 'utf8')).trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error('Local backend authentication is unavailable');
    cachedApiToken = token;
  }
  const headers = new Headers(initial);
  headers.set('authorization', `Bearer ${cachedApiToken}`);
  return headers;
}

async function backendJson(path: string, init?: RequestInit, timeoutMs = 10_000): Promise<unknown> {
  const headers = await backendHeaders(init?.headers);
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(`${backendOrigin}${path}`, { ...init, redirect:'error', headers, signal });
  const payload: unknown = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    throw new Error(typeof record.error === 'string' ? record.error : `Backend request failed (${response.status})`);
  }
  return payload;
}

function registerBackendHandlers(workspaces: WorkspaceFileService, inspections: WorkspaceInspectionService): void {
  ipcMain.handle('app:open-project', async () => {
    await shell.openExternal('https://github.com/merodev-coder/PIXEL');
  });
  ipcMain.handle('backend:health', async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const headers = await backendHeaders();
      const response = await fetch(`${backendOrigin}/health`, { headers, signal: controller.signal });
      if (!response.ok) return { status: 'offline' as const };
      const payload: unknown = await response.json();
      return { status: 'online' as const, payload };
    } catch {
      return { status: 'offline' as const };
    } finally {
      clearTimeout(timeout);
    }
  });
  ipcMain.handle('provider:ollama-status', () => backendJson('/providers/ollama/status'));
  ipcMain.handle('provider:configure', async (event, input: unknown) => {
    if (event.senderFrame !== event.sender.mainFrame || !BrowserWindow.fromWebContents(event.sender)?.isFocused()) throw new Error('Focus Pixel');
    const config = z.object({url:z.string().url().max(2048),model:z.string().min(1).max(128),key:z.string().max(4096),consent:z.literal(true)}).strict().nullable().parse(input);
    if (config) {
      const endpoint = new URL(config.url);
      if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
          (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)))) throw new Error('Use HTTPS or loopback');
      const choice = await dialog.showMessageBox({
        type:'question', buttons:['Cancel','Connect'],defaultId:0,cancelId:0,
        message:'Use ' + endpoint.origin + ' for AI?',
        detail:'The endpoint receives your API key, prompts, chat context and any attached text. Provider charges may apply. The key is held in memory for this session.'
      });
      if (choice.response !== 1) return {cancelled:true};
    }
    return backendJson('/providers/connection',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(config)});
  });
  ipcMain.handle('conversation:list', () => backendJson('/conversations'));
  ipcMain.handle('task:list', () => backendJson('/tasks'));
  ipcMain.handle('task:create', (_event, input: unknown) => {
    const parsed = taskCreateInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid task description');
    return backendJson('/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data) });
  });
  ipcMain.handle('task:create-many', (_event, input: unknown) => {
    const parsed = taskBatchInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid task plan');
    return backendJson('/tasks/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data) });
  });
  const runAgentOperation = async (event: Electron.IpcMainInvokeEvent, input: unknown, route: 'plan' | 'file-proposal' | 'draft') => {
    const parsed = (route === 'draft' ? draftInput : agentOperationInput).safeParse(input);
    if (!parsed.success) throw new Error('Invalid task planning request');
    if (agentOperationControllers.has(parsed.data.requestId)) throw new Error('Agent request id is already active');
    const controller = new AbortController();
    const abortWhenWindowCloses = () => controller.abort(new Error('Window closed'));
    event.sender.once('destroyed', abortWhenWindowCloses);
    agentOperationControllers.set(parsed.data.requestId, controller);
    try {
      const { id, requestId: _requestId, ...body } = parsed.data;
      const path = route === 'draft' ? `/tasks/${id}/draft` : `/conversations/${id}/${route}`;
      return await backendJson(path, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal,
      }, 95_000);
    } finally {
      if (agentOperationControllers.get(parsed.data.requestId) === controller) agentOperationControllers.delete(parsed.data.requestId);
      event.sender.removeListener('destroyed', abortWhenWindowCloses);
    }
  };
  ipcMain.handle('agent:plan', (event, input: unknown) => runAgentOperation(event, input, 'plan'));
  ipcMain.handle('agent:draft', (event, input: unknown) => runAgentOperation(event, input, 'draft'));
  ipcMain.handle('agent:file-proposal', (event, input: unknown) => runAgentOperation(event, input, 'file-proposal'));
  ipcMain.handle('agent:cancel', (_event, input: unknown) => {
    const parsed = agentCancelInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid agent request id');
    const controller = agentOperationControllers.get(parsed.data.requestId);
    if (!controller) return { cancelled: false };
    controller.abort(new Error('Agent request cancelled by user'));
    return { cancelled: true };
  });
  ipcMain.handle('task:transition', (_event, input: unknown) => {
    const parsed = taskTransitionInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid task state change');
    const { id, ...body } = parsed.data;
    return backendJson(`/tasks/${id}/state`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  });
  ipcMain.handle('conversation:get', (_event, id: unknown) => {
    const parsed = conversationId.safeParse(id);
    if (!parsed.success) throw new Error('Invalid conversation id');
    return backendJson(`/conversations/${parsed.data}`);
  });
  ipcMain.handle('conversation:create', (_event, input: unknown) => {
    const parsed = createConversationInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid conversation settings');
    return backendJson('/conversations', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(parsed.data) });
  });
  ipcMain.handle('conversation:delete', (_event, id: unknown) => {
    const parsed = conversationId.safeParse(id);
    if (!parsed.success) throw new Error('Invalid conversation id');
    return backendJson(`/conversations/${parsed.data}`, { method: 'DELETE' });
  });
  ipcMain.handle('conversation:model', (_event, input: unknown) => {
    const parsed = modelInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid model selection');
    return backendJson(`/conversations/${parsed.data.id}/model`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: parsed.data.model }),
    });
  });
  ipcMain.on('conversation:stream', async (event, input: unknown) => {
    const parsed = sendInput.safeParse(input);
    if (!parsed.success) {
      event.sender.send('conversation:event', { requestId: '', event: 'error', data: { error: 'invalid_request' } });
      return;
    }
    const { id, content, requestId, retry, attachments } = parsed.data;
    const controller = new AbortController();
    event.sender.once('destroyed', () => controller.abort(new Error('Window closed')));
    streamControllers.set(requestId, controller);
    try {
      const headers = await backendHeaders({ 'content-type': 'application/json' });
      const response = await fetch(`${backendOrigin}/conversations/${id}/messages/stream`, {
        method: 'POST', headers, body: JSON.stringify({ content, retry, attachments }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        let code = `backend_error_${response.status}`;
        try { const body = await response.json() as { error?: string }; if (body.error) code = body.error; } catch { /* keep status code */ }
        event.sender.send('conversation:event', { requestId, event: 'error', data: { error: code } });
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          const name = frame.split('\n').find((line) => line.startsWith('event:'))?.slice(6).trim() ?? 'message';
          const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n');
          if (data) event.sender.send('conversation:event', { requestId, event: name, data: JSON.parse(data) as unknown });
        }
      }
      await reader.cancel().catch(() => undefined);
      if (controller.signal.aborted && !event.sender.isDestroyed()) {
        event.sender.send('conversation:event', { requestId, event: 'done', data: { cancelled: true } });
      }
    } catch (error) {
      if (!event.sender.isDestroyed()) {
        if (controller.signal.aborted) event.sender.send('conversation:event', { requestId, event: 'done', data: { cancelled: true } });
        else event.sender.send('conversation:event', { requestId, event: 'error', data: { error: 'backend_unavailable' } });
      }
    } finally {
      streamControllers.delete(requestId);
    }
  });
  ipcMain.on('conversation:cancel', (_event, requestId: unknown) => {
    if (typeof requestId !== 'string') return;
    streamControllers.get(requestId)?.abort();
  });
  ipcMain.handle('workspace:list', () => workspaces.listWorkspaces().map(({ id, name }) => ({ id, name })));
  ipcMain.handle('workspace:choose', async () => {
    const result = await dialog.showOpenDialog({ title: 'Choose a Pixel workspace', properties: ['openDirectory', 'createDirectory'] });
    const directory = result.filePaths[0];
    if (result.canceled || !directory) return null;
    const { id, name } = await workspaces.grantDirectory(directory);
    return { id, name };
  });
  ipcMain.handle('workspace:revoke', async (_event, id: unknown) => {
    const parsed = conversationId.safeParse(id);
    if (!parsed.success) throw new Error('Invalid workspace id');
    await workspaces.revoke(parsed.data);
  });
  ipcMain.handle('workspace:files', (_event, input: unknown) => {
    const parsed = workspacePathInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace path');
    return workspaces.list(parsed.data.id, parsed.data.path);
  });
  ipcMain.handle('workspace:read', (_event, input: unknown) => {
    const parsed = workspaceFileInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace file');
    return workspaces.read(parsed.data.id, parsed.data.path);
  });
  ipcMain.handle('workspace:new-file', (_event, input: unknown) => {
    const {id,path} = workspaceAgentFileInput.omit({content:true}).parse(input);
    return workspaces.newTextFile(id,path);
  });
  ipcMain.handle('workspace:write', (_event, input: unknown) => {
    const parsed = workspaceWriteInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid file contents');
    return workspaces.write(parsed.data.id, parsed.data.path, parsed.data.content);
  });
  ipcMain.handle('workspace:create-agent-file', async (_event, input: unknown) => {
    const parsed = workspaceAgentFileInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid file proposal');
    const grant = workspaces.listWorkspaces().find((item) => item.id === parsed.data.id);
    if (!grant) throw new Error('Workspace is not granted');
    const confirmation = grant.personal&&grant.quickCreate?{response:1}:await dialog.showMessageBox({
      type: 'warning', title: 'Create proposed file?',
      message: `Create “${parsed.data.path}” in ${grant.name}?`,
      detail: 'Pixel will create a new file with the reviewed contents. Existing files will not be overwritten.',
      buttons: ['Cancel', 'Create file'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (confirmation.response !== 1) return { cancelled: true };
    const result = await workspaces.createFile(parsed.data.id, parsed.data.path, parsed.data.content);
    return { cancelled: false, size: result.size };
  });
  ipcMain.handle('workspace:inspect', async (_event, input: unknown) => {
    const parsed = workspaceInspectionInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace inspection');
    const grant = workspaces.listWorkspaces().find((item) => item.id === parsed.data.id);
    if (!grant) throw new Error('Workspace is not granted');
    const definition = workspaceInspectionCommands[parsed.data.command];
    const confirmation = await dialog.showMessageBox({
      type: 'question', title: 'Run read-only Git inspection?',
      message: `Run “${definition.display}” in ${grant.name}?`,
      detail: 'Pixel will run this fixed Git inspection without a shell. It will not run project scripts or modify workspace files.',
      buttons: ['Cancel', 'Run inspection'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (confirmation.response !== 1) return { cancelled: true };
    const root = await workspaces.inspectionRoot(grant.id);
    return { cancelled: false, result: await inspections.run(grant.id, root, parsed.data.command) };
  });
  ipcMain.handle('workspace:mkdir', (_event, input: unknown) => {
    const parsed = workspaceFileInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace folder');
    return workspaces.createFolder(parsed.data.id, parsed.data.path);
  });
  ipcMain.handle('workspace:move', (_event, input: unknown) => {
    const parsed = workspaceMoveInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace move');
    return workspaces.move(parsed.data.id, parsed.data.path, parsed.data.destination);
  });
  ipcMain.handle('workspace:delete', async (_event, input: unknown) => {
    const parsed = workspaceFileInput.safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace path');
    const grant = workspaces.listWorkspaces().find((item) => item.id === parsed.data.id);
    if (!grant) throw new Error('Workspace is not granted');
    const confirmation = await dialog.showMessageBox({
      type: 'warning', title: 'Delete workspace item?',
      message: `Delete “${parsed.data.path}” from ${grant.name}?`,
      detail: 'This permanently removes the selected file or folder from your device.',
      buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (confirmation.response !== 1) return { cancelled: true };
    await workspaces.delete(parsed.data.id, parsed.data.path);
    return { cancelled: false };
  });
  ipcMain.handle('workspace:search', (_event, input: unknown) => {
    const parsed = z.object({ id: conversationId, query: z.string().trim().min(1).max(200) }).strict().safeParse(input);
    if (!parsed.success) throw new Error('Invalid workspace search');
    return workspaces.search(parsed.data.id, parsed.data.query);
  });
}

async function createWindow(workspaces: WorkspaceFileService): Promise<void> {
  const window = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 900,
    minHeight: 640,
    title: 'Pixel',
    icon: join(import.meta.dirname,'../native/friend.ico'),
    backgroundColor: '#090c20',
    autoHideMenuBar: true,
    webPreferences: {
      // Use the kit's CSS surface in desktop windows. WebGL startup can block input.
      webgl: false,
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if(app.isPackaged&&!workspaces.askedPersonal)await personalAccess(window,workspaces);
  ipcMain.handle('access:settings', async (event, input: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('Open Settings');
    const action = z.discriminatedUnion('type', [
      z.object({type:z.literal('list')}),
      z.object({type:z.literal('personal'),enabled:z.boolean()}),
      z.object({type:z.enum(['file','folder'])}),
      z.object({type:z.literal('restore'),path:z.string()}),
      z.object({type:z.literal('quick'),id:z.string().uuid(),enabled:z.boolean()})
    ]).parse(input);
    if(action.type==='personal'&&app.isPackaged){
      if(action.enabled)await personalAccess(window,workspaces);
      else await workspaces.setPersonal([]);
    } else if (action.type === 'file' || action.type === 'folder') {
      const result = await dialog.showOpenDialog(window, {
        title: 'Protect from Pixel',
        properties: [action.type === 'file' ? 'openFile' : 'openDirectory','multiSelections']
      });
      if (!result.canceled) await workspaces.protect(result.filePaths);
    } else if (action.type === 'restore' && workspaces.protections().includes(action.path)) {
      const result = await dialog.showMessageBox(window, {buttons:['Cancel','Remove protection'],cancelId:0,defaultId:0,
        message:'Remove protection for this path?',detail:action.path});
      if (result.response === 1) await workspaces.restore(action.path);
    } else if (action.type === 'quick') {
      const root = await workspaces.resolveGrantedRoot(action.id);
      if (!action.enabled || (await dialog.showMessageBox(window, {
        buttons:['Cancel','Allow creation'],cancelId:0,defaultId:0,message:'Allow quick creation in this folder?',
        detail:root+(workspaces.listWorkspaces().find(g=>g.id===action.id)?.personal
          ?'\nVoice and typed requests can create files, rename items and replace existing contents without further confirmation.'
          :'\nPixel may create new folders with up to eight text files from voice or typed requests, including AI suggestions, without asking again. Edits still require approval.')
      })).response === 1) await workspaces.setQuickCreate(action.id,action.enabled);
    }
    return {grants:workspaces.listWorkspaces(), protectedPaths:workspaces.protections(),developer:app.isPackaged};
  });
  window.once('closed',()=>ipcMain.removeHandler('access:settings'));
  registerUpdates(window);
  await registerActivation(window, join(import.meta.dirname,'../preload/index.cjs'),join(import.meta.dirname,'../renderer/index.html'));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererNavigation(url)) event.preventDefault();
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    await window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }
}

function isAllowedRendererNavigation(url: string): boolean {
  try {
    const destination = new URL(url);
    const rendererUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
    if (rendererUrl) {
      const allowedOrigin = new URL(rendererUrl);
      return destination.origin === allowedOrigin.origin
        && destination.username === ''
        && destination.password === ''
        && (destination.protocol === 'http:' || destination.protocol === 'https:');
    }
    const rendererFile = resolve(join(import.meta.dirname, '../renderer/index.html'));
    return destination.protocol === 'file:' && resolve(fileURLToPath(destination)) === rendererFile;
  } catch {
    return false;
  }
}

// Preserve grants and shortcut preferences from the original Windows release.
const developerBuild=app.isPackaged && app.getName()==='Pixel Developer';
if(app.isPackaged)app.setPath('userData',join(app.getPath('appData'),developerBuild?'Pixel Developer':'CORTEX'));
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  app.on('second-instance',()=>{
    const current = BrowserWindow.getAllWindows().find(w=>!w.isAlwaysOnTop());
    if (current?.isMinimized()) current.restore();
    current?.show();
    current?.focus();
  });
  if (app.isPackaged) {
    const backend = utilityProcess.fork(join(app.getAppPath(),'backend/dist/main.js'),[],{
      serviceName:'Pixel local backend', env:{...process.env,PORT:'0',
        ...(developerBuild?{CORTEX_DATABASE_PATH:join(app.getPath('userData'),'developer.sqlite')}:{})}
    });
    // Only talk to this launch's backend, even during an immediate restart.
    let quitting = false;
    const ready = await new Promise<boolean>(resolve=>{
      const timeout=setTimeout(()=>resolve(false),20000);
      backend.once('exit',()=>{clearTimeout(timeout);resolve(false)});
      backend.once('message',(data:unknown)=>{
        clearTimeout(timeout);
        const boot=z.object({port:z.number().int().min(1).max(65535),apiToken:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).safeParse(data);
        if(!boot.success) return resolve(false);
        backendOrigin='http://127.0.0.1:'+boot.data.port;
        cachedApiToken=boot.data.apiToken;
        resolve(true);
      });
    });
    if(!ready){
      backend.kill();
      dialog.showErrorBox('Pixel could not start','The local backend did not become ready. Close Pixel and retry.');
      app.quit();
      return;
    }
    app.once('before-quit',()=>{quitting=true;backend.kill()});
    backend.once('exit',()=>{
      if (!quitting) {
        dialog.showErrorBox('Pixel backend stopped','Close other Pixel backend processes and restart the app.');
        app.quit();
      }
    });
  }
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,respond)=>respond(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"]
      },
    });
  });
  const workspaces = new WorkspaceFileService(join(app.getPath('userData'), 'workspace-grants.json'),
    [app.getPath('userData'),getPixelDataDirectory(),...(app.isPackaged?[join(process.execPath,'..')]:[]),
      ...['AppData','.ssh','.aws','.gnupg','.codex','.vscode','.azure','.kube','.docker'].map(name=>join(app.getPath('home'),name))]);
  try { await workspaces.initialize(); }
  catch {
    dialog.showErrorBox('Pixel cannot load file permissions','Check the permissions file in '+app.getPath('userData')+'. Pixel stopped to keep protected files inaccessible.');
    app.quit();
    return;
  }
  const inspections = new WorkspaceInspectionService(join(app.getPath('userData'), 'workspace-grants.json.audit.jsonl'));
  registerBackendHandlers(workspaces, inspections);
  registerActions(workspaces,backendJson);
  await createWindow(workspaces);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow(workspaces);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
