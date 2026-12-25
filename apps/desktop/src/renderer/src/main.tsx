import {Friend} from './Friend';
import {actionRequest} from '../../commands';
import {Updates,type ReleaseInfo} from './Updates';
import {PixelSprite} from './PixelSprite';
import {Access, type Change, type Policy} from './Access';
import { PanelLeft, MessageCircle, Folder, Layers, Plus, Settings2, ListChecks, Trash2 } from 'lucide-react';
import { VoiceStrings } from './VoiceStrings';
import { GlassSurfaceProvider } from '../../../../visuals/controls/glass-surface';

import { Activation } from './Activation';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter/wght-italic.css';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '../../../../visuals/controls/glass-button';
import { GlassSelect } from '../../../../visuals/controls/glass-select';
import { GlassInput } from '../../../../visuals/controls/glass-input';
import { ProviderSettings, type Status } from './Companion';
import './glass.css';
import './style.css';
import './studio.css';

type OllamaStatus = Status & {
  installed: boolean; running: boolean; models: string[]; defaultModel: string;
  recommendedModel: string; memoryGiB: number; logicalCpus: number;
};
type Conversation = { id: string; title: string; model: string; updatedAt: number };
type FileAttachment = { name: string; content: string };
type Message = { id: string; role: 'system' | 'user' | 'assistant'; content: string; attachments?: FileAttachment[]; createdAt: number };
type TaskState = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
type Task = { id: string; conversationId: string | null; description: string; state: TaskState; result: string | null; errorCode: string | null; startedAt: string | null; finishedAt: string | null; createdAt: string; updatedAt: string };
type AgentPlan = { title: string; summary: string; steps: string[] };
type AgentFileProposal = { path: string; rationale: string; content: string };
type ConversationEvent = { requestId: string; event: string; data: unknown };
type Workspace = { id: string; name: string };
type WorkspaceEntry = { name: string; kind: 'file' | 'directory' | 'symlink' | 'other'; size: number };
type WorkspaceInspectionId = 'git_status' | 'git_diff_stat' | 'git_diff' | 'git_staged_diff' | 'git_recent';
type WorkspaceInspection = { command: WorkspaceInspectionId; label: string; display: string; success: boolean; exitCode: number | null; output: string };

const newId = () => crypto.randomUUID();

function isValidAgentPlan(plan: AgentPlan): boolean {
  return plan.title.trim().length >= 2 && plan.title.trim().length <= 120
    && plan.steps.length >= 1 && plan.steps.length <= 12
    && plan.steps.every((step) => step.trim().length >= 1 && step.trim().length <= 1000);
}

declare global {
  interface Window {
    cortex: {
      friendVisible:(value?:boolean)=>Promise<boolean>;
      onListening:(callback:(active:boolean)=>void)=>()=>void;
      update: { (action:'check'):Promise<ReleaseInfo>; (action:'download'|'install'|'releases'):Promise<void> };
      gesture:(mode:string)=>void;
      updateProgress:(callback:(percent:number)=>void)=>()=>void;
      finishVoice:()=>Promise<void>;
      onFriend:(callback:(channel:string,value:string|null)=>void)=>()=>void;
      quickAsk: (data:unknown)=>Promise<string>;
      dismiss: ()=>void;
      configure: (config:unknown)=>Promise<{cancelled?:boolean}>;
      trigger: () => Promise<string>;
      newTextFile: (id:string,path:string) => Promise<void>;
      setTrigger: (value: string) => Promise<string>;
      onActivate: (callback: () => void) => () => void;
      dictate: () => Promise<string>;
      onLevel: (callback:(level:number)=>void) => () => void;
      stopVoice: () => Promise<void>;
      backendHealth: () => Promise<{ status: 'online'; payload: unknown } | { status: 'offline' }>;
      openProject: () => Promise<void>;
      ollamaStatus: () => Promise<unknown>;
      listConversations: () => Promise<unknown>;
      listTasks: () => Promise<unknown>;
      createTask: (description: string, conversationId?: string | null) => Promise<unknown>;
      createTasks: (descriptions: string[], conversationId?: string | null) => Promise<unknown>;
      createPlan: (id: string, goal: string, requestId: string) => Promise<unknown>;
      draftTask: (id: string, previousId: string | null, requestId: string) => Promise<{ task: Task }>;
      proposeFile: (id: string, goal: string, requestId: string) => Promise<unknown>;
      cancelAgentOperation: (requestId: string) => Promise<{ cancelled: boolean }>;
      createAgentFile: (id: string, path: string, content: string) => Promise<{ cancelled: boolean; size?: number }>;
      runWorkspaceInspection: (id: string, command: WorkspaceInspectionId) => Promise<{ cancelled: boolean; result?: WorkspaceInspection }>;
      transitionTask: (id: string, state: Exclude<TaskState, 'pending'>, outcome?: { result?: string; errorCode?: string }) => Promise<unknown>;
      getConversation: (id: string) => Promise<unknown>;
      createConversation: (model: string) => Promise<unknown>;
      deleteConversation: (id: string) => Promise<void>;
      selectConversationModel: (id: string, model: string) => Promise<unknown>;
      streamMessage: (id: string, content: string, requestId: string, retry?: boolean, attachments?: FileAttachment[]) => void;
      cancelMessage: (requestId: string) => void;
      onConversationEvent: (callback: (event: { requestId: string; event: string; data: unknown }) => void) => () => void;
      listWorkspaces: () => Promise<Workspace[]>;
      chooseWorkspace: () => Promise<Workspace | null>;
      accessSettings: (change:Change) => Promise<Policy>;
      revokeWorkspace: (id: string) => Promise<void>;
      listWorkspaceFiles: (id: string, path: string) => Promise<WorkspaceEntry[]>;
      readWorkspaceFile: (id: string, path: string) => Promise<{ content: string; size: number }>;
      writeWorkspaceFile: (id: string, path: string, content: string) => Promise<{ size: number }>;
      createWorkspaceFolder: (id: string, path: string) => Promise<void>;
      moveWorkspaceItem: (id: string, path: string, destination: string) => Promise<void>;
      deleteWorkspaceItem: (id: string, path: string) => Promise<{ cancelled: boolean }>;
      searchWorkspaceFiles: (id: string, query: string) => Promise<Array<{ path: string; kind: 'file' | 'directory' }>>;
    };
  }
}

function App() {
  const [compact,collapse] = useState(()=>localStorage.getItem('sidebar')==='compact');
  const pages = [
    ['chat','Chat',MessageCircle],['agent','Agent',Layers],['tasks','Tasks',ListChecks],
    ['files','Files',Folder],['settings','Settings',Settings2]
  ] as const;
  const [question,setQuestion] = useState<{label:string;initial:string;done:(answer:string|null)=>void}|null>(null);
  const ask = (label:string,initial='') => new Promise<string|null>(done=>setQuestion({label,initial,done}));
  const answer = (value:string|null) => {question?.done(value);setQuestion(null)};
  const [backend, setBackend] = useState<'checking' | 'online' | 'offline'>('checking');
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [view, setView] = useState<'settings' | 'chat' | 'agent' | 'tasks' | 'files'>('chat');
  const [listening,setListening] = useState(false);
  const [levels,setLevels] = useState<number[]>([]);
  useEffect(()=>window.cortex.onLevel(level=>setLevels(history=>[...history.slice(-23),level])),[]);
  const [inspectionTarget,setInspectionTarget] = useState('');
  const composer = React.useRef<HTMLTextAreaElement>(null);
  const cancelledVoice = React.useRef(false);
  useEffect(()=>window.cortex.onActivate(()=>{
    setView('chat');
    requestAnimationFrame(()=>composer.current?.focus());
  }),[]);
  useEffect(()=>{
    if (view!=='chat' && view!=='agent' && listening) {
      cancelledVoice.current=true;
      void window.cortex.stopVoice();
    }
  },[view,listening]);
  async function dictate(){
    if(listening){await window.cortex.finishVoice();return;}
    cancelledVoice.current=false;
    setLevels([]);
    setListening(true);
    requestAnimationFrame(()=>composer.current?.focus());
    setError(null);
    try {
      const transcript=await window.cortex.dictate();
      if(cancelledVoice.current)return;
      if(!transcript)setError('No speech detected. Check the default microphone or press Win + H in the message field.');
      else {
        const words=((composer.current?.value??draft)+' '+transcript).trim().slice(0,16000);
        setDraft(words);
        setListening(false);
        if(!document.hasFocus()||draft.trim()||pendingAttachment||words!==transcript.trim()){
          setError('Dictation added to your draft. Review it before sending.');
        }else await submitText(words);
        requestAnimationFrame(()=>composer.current?.focus());
      }
    } catch (reason) {
      if(!cancelledVoice.current)setError(String(reason).includes('Speech language missing')
        ?'Install a Windows speech language or press Win + H in the message field.'
        :'Check your default microphone and Windows microphone access for desktop apps. You can also dictate with Win + H.');
    } finally {
      setListening(false);
      composer.current?.focus();
    }
  }
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const draftRun = React.useRef<{ requestId: string; stopped: boolean } | null>(null);
  const [draftProgress, setDraftProgress] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);
  const [agentPlan, setAgentPlan] = useState<{ conversationId: string; plan: AgentPlan } | null>(null);
  const [planning, setPlanning] = useState(false);
  const [agentCancelling, setAgentCancelling] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  const [fileProposal, setFileProposal] = useState<{ conversationId: string; proposal: AgentFileProposal } | null>(null);
  const [proposingFile, setProposingFile] = useState(false);
  const [creatingFile, setCreatingFile] = useState(false);
  const [createdFilePath, setCreatedFilePath] = useState<string | null>(null);
  const [createdFileWorkspaceId, setCreatedFileWorkspaceId] = useState<string | null>(null);
  const [inspectionCommand, setInspectionCommand] = useState<WorkspaceInspectionId>('git_status');
  const [inspectionBusy, setInspectionBusy] = useState(false);
  const [inspection, setInspection] = useState<WorkspaceInspection | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedModel, setSelectedModel] = useState('llama3.2:3b');
  const [draft, setDraft] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operation,setOperation]=useState('');
  const [executing,setExecuting]=useState(false);
  const [retryPrompt, setRetryPrompt] = useState<string | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<FileAttachment | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [proposalWorkspaceId, setProposalWorkspaceId] = useState<string | null>(null);
  const [workspacePath, setWorkspacePath] = useState('');
  const [workspaceEntries, setWorkspaceEntries] = useState<WorkspaceEntry[]>([]);
  const [openFilePath, setOpenFilePath] = useState<string | null>(null);
  const [openFileContent, setOpenFileContent] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [fileSearchResults, setFileSearchResults] = useState<Array<{ path: string; kind: 'file' | 'directory' }>>([]);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const searchSequence = React.useRef(0);
  const savedFile = React.useRef<{ path: string | null; content: string }>({ path: null, content: '' });
  const lastPrompt = React.useRef<string | null>(null);
  const activeAgentOperation = React.useRef<{ requestId: string; cancelled: boolean } | null>(null);
  const activeRequest = React.useRef<string | null>(null);
  const defaultModelInitialized = React.useRef(false);

  const refresh = async () => {
    const [health, status] = await Promise.all([window.cortex.backendHealth(), window.cortex.ollamaStatus().catch(() => null)]);
    setBackend(health.status);
    if (health.status === 'online') {
      const localStatus = status as OllamaStatus | null;
      setOllama(localStatus);
      if (!defaultModelInitialized.current && localStatus?.running && localStatus.models.length) {
        const preferred = localStatus.models.includes(localStatus.defaultModel)
          ? localStatus.defaultModel
          : localStatus.models.find((model) => /llama/i.test(model)) ?? localStatus.models[0];
        if (preferred) setSelectedModel(preferred);
        defaultModelInitialized.current = true;
      }
      const [conversationResult, taskResult] = await Promise.all([
        window.cortex.listConversations().catch(() => ({ conversations: [] })) as Promise<{ conversations?: Conversation[] }>,
        window.cortex.listTasks().catch(() => ({ tasks: [] })) as Promise<{ tasks?: Task[] }>,
      ]);
      setConversations(conversationResult.conversations ?? []);
      setTasks(taskResult.tasks ?? []);
    } else {
      setOllama(null);
    }
  };

  useEffect(() => {
    void refresh();
    void window.cortex.listWorkspaces().then((items) => {
      setWorkspaces(items);
      if (items[0]) { setWorkspaceId(items[0].id); void loadWorkspaceDirectory(items[0].id, ''); }
    }).catch(() => setFileMessage('Could not load saved workspace grants.'));
    const timer = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => window.cortex.onConversationEvent(({ requestId, event, data }: ConversationEvent) => {
    if (requestId !== activeRequest.current) return;
    const payload = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    if (event === 'chunk' && typeof payload.content === 'string') {
      setMessages((current) => {
        const last = current.at(-1);
        if (!last || last.role !== 'assistant') return [...current, { id: newId(), role: 'assistant', content: payload.content as string, createdAt: Date.now() }];
        return [...current.slice(0, -1), { ...last, content: last.content + payload.content }];
      });
    } else if (event === 'done') {
      activeRequest.current = null;
      setGenerating(false);
      setRetryPrompt(null);
      void refresh();
      if (selectedId) void openConversation(selectedId);
    } else if (event === 'error') {
      activeRequest.current = null;
      setGenerating(false);
      setRetryPrompt(lastPrompt.current);
      setError(payload.error === 'model_unavailable'
        ? 'That model is no longer installed. Choose an available local model.'
        : payload.error === 'generation_in_progress'
          ? 'A response is already running in this conversation. Wait for it to finish or stop it first.'
          : 'Local generation failed. Check that your provider is running, then retry.');
    }
  }), [selectedId]);

  const openConversation = async (id: string) => {
    if (generating) return;
    try {
      const result = await window.cortex.getConversation(id) as { conversation: Conversation; messages: Message[] };
      defaultModelInitialized.current = true;
      setSelectedId(id);
      setSelectedModel(result.conversation.model);
      setMessages(result.messages);
      setError(null);
      setView('chat');
    } catch { setError('Could not open this conversation.'); }
  };

  const createConversation = async () => {
    if (generating) return;
    if (!ollama?.running || !ollama.models.includes(selectedModel)) {
      setError('Choose AI in Settings before starting a conversation.');
      return;
    }
    try {
      const result = await window.cortex.createConversation(selectedModel) as { conversation: Conversation };
      setConversations((current) => [result.conversation, ...current]);
      setSelectedId(result.conversation.id);
      setMessages([]);
      setError(null);
      setView('chat');
    } catch { setError('Could not create the conversation. Check the local backend.'); }
  };

  const deleteConversation = async (id: string) => {
    if (generating) return;
    if (!window.confirm('Delete this conversation and its local message history?')) return;
    try {
      await window.cortex.deleteConversation(id);
      setConversations((current) => current.filter((item) => item.id !== id));
      if (selectedId === id) { setSelectedId(null); setMessages([]); }
    } catch { setError('Could not delete this conversation.'); }
  };

  const createTask = async () => {
    const description = await ask('What should this task track?');
    if (!description?.trim()) return;
    try {
      const result = await window.cortex.createTask(description.trim(), selectedId) as { task: Task };
      setTasks((current) => [result.task, ...current]);
      setTaskError(null);
      setView('tasks');
    } catch { setTaskError('Could not create the task. Check that the local backend is running.'); }
  };

  const createAgentPlan = async () => {
    if (!selectedId || planning || proposingFile || generating) return;
    const goal = messages.filter((message) => message.role === 'user').at(-1)?.content.trim();
    if (!goal) { setError('Send a message about the work you want planned first.'); return; }
    const operation = { requestId: newId(), cancelled: false };
    activeAgentOperation.current = operation;
    setPlanning(true);
    setAgentCancelling(false);
    setAgentPlan(null);
    setFileProposal(null);
    setCreatedFilePath(null);
    setCreatedFileWorkspaceId(null);
    setError(null);
    try {
      const result = await window.cortex.createPlan(selectedId, goal.slice(0, 4000), operation.requestId) as { plan: AgentPlan };
      setAgentPlan({ conversationId: selectedId, plan: result.plan });
    } catch (error) {
      if (operation.cancelled) return;
      const code = error instanceof Error ? error.message : '';
      setError(code === 'model_unavailable'
        ? 'This conversation model is no longer installed. Choose an available local model and try again.'
        : code === 'planning_timeout'
          ? 'Planning took too long. Check that your provider is responsive, then try again.'
          : 'Pixel could not create a plan. Check your AI connection and retry.');
    } finally {
      if (activeAgentOperation.current === operation) activeAgentOperation.current = null;
      setPlanning(false);
      setAgentCancelling(false);
    }
  };

  const proposeAgentFile = async () => {
    if (!selectedId || planning || proposingFile || generating) return;
    const goal = messages.filter((message) => message.role === 'user').at(-1)?.content.trim();
    if (!goal) { setError('Send a message about the file you want drafted first.'); return; }
    const operation = { requestId: newId(), cancelled: false };
    activeAgentOperation.current = operation;
    setProposingFile(true);
    setAgentCancelling(false);
    setAgentPlan(null);
    setFileProposal(null);
    setCreatedFilePath(null);
    setCreatedFileWorkspaceId(null);
    setError(null);
    try {
      const result = await window.cortex.proposeFile(selectedId, goal.slice(0, 4000), operation.requestId) as { proposal: AgentFileProposal };
      setFileProposal({ conversationId: selectedId, proposal: result.proposal });
      setProposalWorkspaceId(workspaceId ?? workspaces[0]?.id ?? null);
    } catch (error) {
      if (operation.cancelled) return;
      const code = error instanceof Error ? error.message : '';
      setError(code === 'model_unavailable'
        ? 'This conversation model is no longer installed. Choose an available local model and try again.'
        : code === 'planning_timeout'
          ? 'File drafting took too long. Check that your provider is responsive, then try again.'
          : 'Pixel could not draft a file. Check your AI connection and retry.');
    } finally {
      if (activeAgentOperation.current === operation) activeAgentOperation.current = null;
      setProposingFile(false);
      setAgentCancelling(false);
    }
  };

  const cancelCurrentAgentOperation = () => {
    const operation = activeAgentOperation.current;
    if (!operation || operation.cancelled) return;
    operation.cancelled = true;
    setAgentCancelling(true);
    setError(null);
    void window.cortex.cancelAgentOperation(operation.requestId).then(({ cancelled }) => {
      if (cancelled || activeAgentOperation.current !== operation) return;
      operation.cancelled = false;
      setAgentCancelling(false);
      setError('That request already finished. Review its result before starting another.');
    }).catch(() => {
      if (activeAgentOperation.current !== operation) return;
      operation.cancelled = false;
      setAgentCancelling(false);
      setError('Pixel could not cancel that request. It may still finish normally.');
    });
  };

  const createProposedFile = async () => {
    if (!fileProposal || creatingFile || createdFilePath) return;
    const targetWorkspaceId = proposalWorkspaceId ?? workspaces[0]?.id;
    if (!targetWorkspaceId) {
      setError('Choose a permitted workspace in Files before creating a proposed file.');
      return;
    }
    setCreatingFile(true);
    setError(null);
    try {
      const result = await window.cortex.createAgentFile(targetWorkspaceId, fileProposal.proposal.path, fileProposal.proposal.content);
      if (!result.cancelled) {
        setCreatedFilePath(fileProposal.proposal.path);
        setCreatedFileWorkspaceId(targetWorkspaceId);
        setFileMessage(`Created ${fileProposal.proposal.path} after your approval.`);
      }
    } catch (error) {
      setError(error instanceof Error && error.message.includes('nothing was overwritten')
        ? error.message
        : 'The proposed file was not created. Check the workspace and review the path.');
    } finally {
      setCreatingFile(false);
    }
  };

  const openCreatedAgentFile = async () => {
    if (!createdFilePath || !createdFileWorkspaceId || !canLeaveOpenFile()) return;
    const parts = createdFilePath.replace(/\\/g, '/').split('/');
    parts.pop();
    await loadWorkspaceDirectory(createdFileWorkspaceId, parts.join('/'));
    setView('files');
  };

  const runInspection = async () => {
    const targetWorkspaceId = inspectionTarget || workspaceId || workspaces[0]?.id;
    if (!targetWorkspaceId) {
      setError('Grant a workspace in Files before inspecting Git status.');
      setView('files');
      return;
    }
    if (inspectionBusy) return;
    setInspectionBusy(true);
    setInspection(null);
    setError(null);
    try {
      const result = await window.cortex.runWorkspaceInspection(targetWorkspaceId, inspectionCommand);
      if (!result.cancelled && result.result) setInspection(result.result);
    } catch {
      setError('The workspace inspection could not be started. Check that the workspace grant is still available.');
    } finally {
      setInspectionBusy(false);
    }
  };

  const attachInspectionToChat = () => {
    if (!inspection) return;
    if (pendingAttachment) {
      setError('Remove the current attachment in Chat before attaching inspection output.');
      return;
    }
    const output = `Command: ${inspection.display}\nExit code: ${inspection.exitCode ?? 'unavailable'}\n\n${inspection.output || '(No output)'}`;
    setPendingAttachment({ name: `${inspection.command}.txt`, content: output.slice(0, 12_000) });
    setDraft(current=>current || 'Review this local Git inspection and suggest a next step.');
    setView('chat');
  };

  const runDrafts = async (queue: Task[]) => {
    if (draftRun.current) return;
    const run = { requestId: '', stopped: false };
    draftRun.current = run;
    let previous: string | null = null;
    setTaskError(null);
    try {
      for (const [index, step] of queue.entries()) {
        if (run.stopped) break;
        run.requestId = crypto.randomUUID();
        setDraftProgress(`Drafting step ${index + 1} of ${queue.length}`);
        setTasks(current => current.map(item => item.id === step.id ? { ...item, state: 'running' } : item));
        const { task } = await window.cortex.draftTask(step.id, previous, run.requestId);
        setTasks(current => current.map(item => item.id === step.id ? task : item));
        previous = task.id;
      }
    } catch {
      setTaskError(run.stopped ? 'Stopped drafting. Saved results are available below.' : 'Drafting stopped. Check your AI connection and review the remaining steps.');
    } finally {
      draftRun.current = null;
      setDraftProgress('');
      try {
        const snapshot = await window.cortex.listTasks() as { tasks: Task[] };
        setTasks(snapshot.tasks);
      } catch { setTaskError('Reconnect to refresh task status.'); }
    }
  };

  const saveAgentPlan = async (draft = false) => {
    if (!agentPlan || savingPlan || !isValidAgentPlan(agentPlan.plan)) return;
    setSavingPlan(true);
    try {
      const title = agentPlan.plan.title.trim();
      const steps = agentPlan.plan.steps.map((step) => step.trim());
      const descriptions = steps.map((step, index) => `Plan “${title}” · Step ${index + 1}/${steps.length}: ${step}`);
      const result = await window.cortex.createTasks(descriptions, agentPlan.conversationId) as { tasks: Task[] };
      setTasks((current) => [...result.tasks, ...current]);
      setTaskError(null);
      setAgentPlan(null);
      setView('tasks');
      if (draft) void runDrafts(result.tasks);
    } catch {
      setError('Could not save the plan to the local task board.');
    } finally {
      setSavingPlan(false);
    }
  };

  const updateAgentPlanTitle = (title: string) => {
    setAgentPlan((current) => current ? { ...current, plan: { ...current.plan, title } } : current);
  };

  const updateAgentPlanStep = (index: number, step: string) => {
    setAgentPlan((current) => current ? {
      ...current,
      plan: { ...current.plan, steps: current.plan.steps.map((value, position) => position === index ? step : value) },
    } : current);
  };

  const moveAgentPlanStep = (index: number, direction: -1 | 1) => {
    setAgentPlan((current) => {
      if (!current) return current;
      const destination = index + direction;
      if (destination < 0 || destination >= current.plan.steps.length) return current;
      const steps = [...current.plan.steps];
      [steps[index], steps[destination]] = [steps[destination], steps[index]];
      return { ...current, plan: { ...current.plan, steps } };
    });
  };

  const removeAgentPlanStep = (index: number) => {
    setAgentPlan((current) => current && current.plan.steps.length > 1
      ? { ...current, plan: { ...current.plan, steps: current.plan.steps.filter((_, position) => position !== index) } }
      : current);
  };

  const addAgentPlanStep = () => {
    setAgentPlan((current) => current && current.plan.steps.length < 12
      ? { ...current, plan: { ...current.plan, steps: [...current.plan.steps, ''] } }
      : current);
  };

  const transitionTask = async (task: Task, state: Exclude<TaskState, 'pending'>) => {
    try {
      const result = await window.cortex.transitionTask(task.id, state) as { task: Task };
      setTasks((current) => current.map((item) => item.id === task.id ? result.task : item));
      setTaskError(null);
    } catch { setTaskError('That task state could not be saved. Refresh and try again.'); }
  };

  const sendContent = async (contentInput: string, retry = false, attachment: FileAttachment | null = null) => {
    const content = contentInput.trim();
    if (!content || generating || listening || planning || proposingFile) return;
    let id = selectedId;
    if (retry && !id) return;
    if(id && !ollama?.models.includes(selectedModel)){ setError('This conversation belongs to another model. Start a new chat.');return; }
    if (!id) {
      if (!ollama?.running || !ollama.models.includes(selectedModel)) { setError('Choose AI in Settings before sending a message.'); return; }
      try {
        const result = await window.cortex.createConversation(selectedModel) as { conversation: Conversation };
        id = result.conversation.id;
        setSelectedId(id);
        setConversations((current) => [result.conversation, ...current]);
      } catch { setError('Could not start a local conversation.'); return; }
    }
    const requestId = newId();
    activeRequest.current = requestId;
    lastPrompt.current = content;
    setMessages((current) => retry
      ? current.filter((message, index) => !(index === current.length - 1 && message.role === 'assistant'))
      : [...current, { id: newId(), role: 'user', content, attachments: attachment ? [attachment] : [], createdAt: Date.now() }]);
    if (!retry) { setDraft(''); setPendingAttachment(null); }
    setGenerating(true);
    setError(null);
    window.cortex.streamMessage(id, content, requestId, retry, attachment ? [attachment] : undefined);
  };

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if(listening){await window.cortex.finishVoice();return}
    if(executing||generating||planning||proposingFile)return;
    await submitText(draft);
  };
  const submitText=async(draft:string)=>{
    setOperation('');
    if(actionRequest(draft)){
      if(pendingAttachment){setError('Remove the attachment before running an action.');return}
      setExecuting(true);
      setError(null);
      try{
        const reply=await window.cortex.quickAsk({text:draft,workspace:workspaceId,model:ollama?.running?selectedModel:''});
        setOperation(reply);
        if(/^(Created|Updated|Renamed|Opened|Restored|Showing|Launch requested|Paint launch|Cat strokes|Face strokes|Buttons:|Pressed) /.test(reply))setDraft('');
        const folders=await window.cortex.listWorkspaces();
        setWorkspaces(folders);
        const target=workspaceId??(folders.length===1?folders[0].id:null);
        if(target&&!openFilePath)await loadWorkspaceDirectory(target,workspaceId?workspacePath:'');
      }catch{setError('Could not complete the desktop action. Check your folder permissions and model.')}
      finally{setExecuting(false)}
      return;
    }
    await sendContent(draft, false, pendingAttachment);
  };

  const stopGeneration = () => {
    if (activeRequest.current) window.cortex.cancelMessage(activeRequest.current);
  };

  const attachOpenFileToChat = () => {
    if (!openFilePath) return;
    if (pendingAttachment) {
      setFileMessage('One file can be attached per message. Remove the current attachment in Chat first.');
      return;
    }
    if (openFileContent.length > 12_000) {
      setFileMessage('This attachment is over the 12,000 character chat limit.');
      return;
    }
    setPendingAttachment({ name: openFilePath.split('/').at(-1) ?? openFilePath, content: openFileContent });
    setView('chat');
  };

  const canLeaveOpenFile = () => {
    if (!openFilePath || openFilePath !== savedFile.current.path || openFileContent === savedFile.current.content) return true;
    if (!window.confirm('Discard your unsaved changes to this file?')) return false;
    savedFile.current = { path: null, content: '' };
    setOpenFilePath(null);
    setOpenFileContent('');
    return true;
  };

  const loadWorkspaceDirectory = async (id: string, path: string) => {
    if (!canLeaveOpenFile()) return;
    searchSequence.current += 1;
    try {
      const entries = await window.cortex.listWorkspaceFiles(id, path);
      setWorkspaceId(id);
      setWorkspacePath(path);
      setWorkspaceEntries(entries);
      setFileSearch('');
      setFileSearchResults([]);
      setOpenFilePath(null);
      setOpenFileContent('');
      setFileMessage(null);
    } catch (error) {
      setFileMessage(error instanceof Error ? error.message : 'Could not open that folder.');
    }
  };

  const chooseWorkspace = async () => {
    try {
      const selected = await window.cortex.chooseWorkspace();
      if (!selected) return;
      const items = await window.cortex.listWorkspaces();
      setWorkspaces(items);
      await loadWorkspaceDirectory(selected.id, '');
      setView('files');
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not grant that workspace.'); }
  };

  const openWorkspaceItem = async (entry: WorkspaceEntry) => {
    if (!workspaceId || entry.kind === 'symlink' || entry.kind === 'other') return;
    const path = workspacePath ? `${workspacePath}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') { await loadWorkspaceDirectory(workspaceId, path); return; }
    if (!canLeaveOpenFile()) return;
    try {
      const file = await window.cortex.readWorkspaceFile(workspaceId, path);
      setOpenFilePath(path);
      setOpenFileContent(file.content);
      savedFile.current = { path, content: file.content };
      setFileMessage(null);
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not read that file.'); }
  };

  const openRelativeWorkspacePath = async (path: string, kind: 'file' | 'directory') => {
    if (!workspaceId) return;
    if (kind === 'directory') { await loadWorkspaceDirectory(workspaceId, path); return; }
    if (!canLeaveOpenFile()) return;
    try {
      const file = await window.cortex.readWorkspaceFile(workspaceId, path);
      setWorkspacePath(path.split('/').slice(0, -1).join('/'));
      setOpenFilePath(path);
      setOpenFileContent(file.content);
      savedFile.current = { path, content: file.content };
      setFileMessage(null);
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not read that file.'); }
  };

  const createWorkspaceItem = async (kind: 'file' | 'folder') => {
    if (!workspaceId) return;
    const name = await ask(kind === 'file' ? 'New file name' : 'New folder name');
    if (!name?.trim()) return;
    if (/[\\/]/.test(name) || ['.','..'].includes(name.trim())) {setFileMessage('Enter a single name.');return;}
    const path = workspacePath ? `${workspacePath}/${name.trim()}` : name.trim();
    try {
      if (kind === 'folder') await window.cortex.createWorkspaceFolder(workspaceId, path);
      else await window.cortex.newTextFile(workspaceId, path);
      await loadWorkspaceDirectory(workspaceId, workspacePath);
      setFileMessage(`${kind === 'file' ? 'File' : 'Folder'} created.`);
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not create that item.'); }
  };

  const saveWorkspaceFile = async () => {
    if (!workspaceId || !openFilePath) return;
    setFileBusy(true);
    try {
      await window.cortex.writeWorkspaceFile(workspaceId, openFilePath, openFileContent);
      savedFile.current = { path: openFilePath, content: openFileContent };
      setFileMessage('Saved locally.');
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not save that file.'); }
    finally { setFileBusy(false); }
  };

  const deleteWorkspaceItem = async (entry: WorkspaceEntry) => {
    if (!workspaceId) return;
    const path = workspacePath ? `${workspacePath}/${entry.name}` : entry.name;
    if (openFilePath && (openFilePath === path || openFilePath.startsWith(`${path}/`)) && !canLeaveOpenFile()) return;
    try {
      const result = await window.cortex.deleteWorkspaceItem(workspaceId, path);
      if (!result.cancelled) await loadWorkspaceDirectory(workspaceId, workspacePath);
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not delete that item.'); }
  };

  const renameWorkspaceItem = async (entry: WorkspaceEntry) => {
    if (!workspaceId) return;
    const oldPath = workspacePath ? `${workspacePath}/${entry.name}` : entry.name;
    if (openFilePath && (openFilePath === oldPath || openFilePath.startsWith(`${oldPath}/`)) && !canLeaveOpenFile()) return;
    const newName = await ask('Rename item', entry.name);
    if (!newName?.trim() || newName.trim() === entry.name) return;
    if (/[\\/]/.test(newName.trim()) || newName.trim() === '.' || newName.trim() === '..') { setFileMessage('Use a single item name without path separators.'); return; }
    const destination = workspacePath ? `${workspacePath}/${newName.trim()}` : newName.trim();
    try {
      await window.cortex.moveWorkspaceItem(workspaceId, oldPath, destination);
      await loadWorkspaceDirectory(workspaceId, workspacePath);
      setFileMessage('Item renamed.');
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not rename that item.'); }
  };

  const revokeWorkspace = async () => {
    if (!workspaceId || !canLeaveOpenFile() || !window.confirm('Remove Pixel access to this workspace? Your files will not be deleted.')) return;
    try {
      await window.cortex.revokeWorkspace(workspaceId);
      const remaining = await window.cortex.listWorkspaces();
      setWorkspaces(remaining);
      setInspectionTarget(remaining[0]?.id ?? '');
      setInspection(null);
      setWorkspaceId(null);
      setWorkspacePath('');
      setWorkspaceEntries([]);
      setOpenFilePath(null);
      if (remaining[0]) await loadWorkspaceDirectory(remaining[0].id, '');
    } catch (error) { setFileMessage(error instanceof Error ? error.message : 'Could not remove that grant.'); }
  };

  const searchWorkspace = async (query: string) => {
    setFileSearch(query);
    const request = ++searchSequence.current;
    if (!workspaceId || !query.trim()) { setFileSearchResults([]); return; }
    try {
      const results = await window.cortex.searchWorkspaceFiles(workspaceId, query);
      if (request === searchSequence.current) setFileSearchResults(results);
    } catch (error) {
      if (request === searchSequence.current) setFileMessage(error instanceof Error ? error.message : 'Search failed.');
    }
  };

  return (
    <div className={compact?"desktop-shell compact":"desktop-shell"}>
      {question && <dialog className="activation" ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={()=>answer(null)}>
        <form onSubmit={event=>{event.preventDefault();answer(String(new FormData(event.currentTarget).get('name')));}}>
          <label>{question.label}<GlassInput required name="name" defaultValue={question.initial} autoFocus/></label>
          <GlassButton size="sm" type="button" className="microphone" onClick={()=>answer(null)}>Cancel</GlassButton>
          <GlassButton size="sm" className="accent">Continue</GlassButton>
        </form>
      </dialog>}
      <aside className="sidebar">
        <div className="side-head">
          {!compact&&<a className="brand" href="#home" onClick={()=>setView('chat')}><i className="sprite"/>Pixel</a>}
          <GlassButton className="toggle" aria-expanded={!compact} aria-label={compact?'Expand sidebar':'Collapse sidebar'} onClick={()=>{
            localStorage.setItem('sidebar',compact?'wide':'compact');collapse(!compact);
          }}><PanelLeft size={18}/></GlassButton>
        </div>
        <nav aria-label="Application sections">
          <GlassButton className="new-chat" title="New chat" aria-label="New chat" onClick={()=>void createConversation()}><Plus/>{!compact&&'New chat'}</GlassButton>
          {pages.map(([id,label,Icon])=><GlassButton key={id} title={label} aria-label={label} aria-current={view===id?'page':undefined}
            className={view===id?'active':''} onClick={()=>setView(id)}><Icon/>{!compact&&label}</GlassButton>)}
        </nav>
        {!compact && !!conversations.length && <div className="conversation-list">
          <div className="conversation-list-head">Recent</div>
          {conversations.slice(0,8).map(c=><div className={'conversation-item '+(selectedId===c.id?'selected':'')} key={c.id}>
            <GlassButton size="sm" onClick={()=>void openConversation(c.id)}>{c.title}</GlassButton>
            <GlassButton size="sm" className="delete-chat" aria-label={'Delete '+c.title} onClick={()=>void deleteConversation(c.id)}><Trash2/></GlassButton>
          </div>)}
        </div>}
      </aside>
      <main className="dashboard" id="home">
        <header className="windowbar"><span>{pages.find(([id])=>id===view)?.[1]}</span>
          {ollama?.connection && <span className="privacy">Sending to {ollama.connection.origin}</span>}
          <Updates settings={view==='settings'} blocked={executing || generating || planning || proposingFile || listening ||
            fileBusy || inspectionBusy || !!draftRun.current || !!draft.trim() || !!pendingAttachment ||
            (!!openFilePath && openFileContent!==savedFile.current.content)}/>
        </header>
        {view === 'chat' || view === 'agent' ? <section className="chat-view">
          <header className="chat-header">
            <div>{(selectedId||view==='agent')&&<h1>{selectedId ? conversations.find(item=>item.id===selectedId)?.title : 'Plan your work'}</h1>}</div>
            <div className="chat-model-actions">
              {(selectedId||view==='agent') && <div className="agent-buttons">
                <GlassButton size="sm" material="tinted" className="accent" disabled={!selectedId || !messages.some((message) => message.role === 'user') || generating || proposingFile || (planning && agentCancelling) || !ollama?.running} onClick={() => planning ? cancelCurrentAgentOperation() : void createAgentPlan()}>{planning ? agentCancelling ? 'Cancelling…' : 'Cancel plan' : 'Plan steps'}</GlassButton>
                <GlassButton size="sm" material="tinted" className="accent" disabled={!selectedId || !messages.some((message) => message.role === 'user') || generating || planning || (proposingFile && agentCancelling) || !ollama?.running} onClick={() => proposingFile ? cancelCurrentAgentOperation() : void proposeAgentFile()}>{proposingFile ? agentCancelling ? 'Cancelling…' : 'Cancel draft' : 'Draft file'}</GlassButton>
              </div>}
              {!!ollama?.models.length && <GlassSelect className="model-picker" label={ollama?.connection?'API':'Model'} placeholder="Choose model"
                value={selectedModel} disabled={!ollama?.models.length || generating || planning || proposingFile}
                options={(ollama?.models??[]).map(model=>({value:model,label:ollama?.connection?.model??model}))}
                onValueChange={async model=>{
                  if (!model) return;
                  defaultModelInitialized.current=true;
                  if(selectedId){
                    try{await window.cortex.selectConversationModel(selectedId,model)}
                    catch{setError('Start a new conversation to switch provider.');return}
                  }
                  setSelectedModel(model);
                }}/>}
            </div>
          </header>
          {backend !== 'checking' && (!ollama?.running || !ollama.models.length) && <div className="setup-note"><b>{backend==='offline'?'Connecting to Pixel…':'Choose how to chat'}</b><span>Use a local Ollama model or add a compatible API.</span><GlassButton onClick={()=>setView('settings')}>AI settings</GlassButton></div>}
          {error && <div className="chat-error" role="alert">{error}{retryPrompt && <GlassButton size="sm" type="button" onClick={() => void sendContent(retryPrompt, true)}>Retry response</GlassButton>}</div>}
          <div className="message-scroll" aria-live="polite">
            {(operation||executing) && <article className="message assistant" role="status"><p>{executing?'Preparing files…':operation}</p></article>}
            {view === 'agent' && (
              <section className="agent-inspection">
                <div className="agent-plan-heading">
                  <span>READ-ONLY WORKSPACE INSPECTION</span>
                  <b>Native approval required</b>
                </div>
                <p>Run one fixed Git status, staged or unstaged tracked-file diff, or recent-commit check inside a granted workspace. Diff output is capped. No project scripts or arbitrary commands are run.</p>
                <div className="agent-inspection-controls">
                  {workspaces.length ? (
                    <label>
                      WORKSPACE
                      <GlassSelect label="Folder" disabled={inspectionBusy} value={inspectionTarget||workspaceId||null} options={workspaces.map(w=>({label:w.name,value:w.id}))} onValueChange={v=>{setInspectionTarget(v??'');setInspection(null)}}/>
                    </label>
                  ) : <span>No workspace is granted.</span>}
                  <label>
                    INSPECTION
                    <GlassSelect label="Git" disabled={inspectionBusy} value={inspectionCommand} options={[{"value":"git_status","label":"Git status"},{"value":"git_diff_stat","label":"Git diff summary"},{"value":"git_diff","label":"Working diff (tracked files)"},{"value":"git_staged_diff","label":"Staged diff (tracked files)"},{"value":"git_recent","label":"Recent commits"}]} onValueChange={v=>{if(v)setInspectionCommand(v as WorkspaceInspectionId);setInspection(null)}}/>
                  </label>
                  <div className="agent-plan-actions">
                    <GlassButton size="sm" material="tinted" className="accent" disabled={inspectionBusy || !workspaces.length} onClick={() => void runInspection()}>
                      {inspectionBusy ? 'Waiting for approval…' : 'Run inspection'}
                    </GlassButton>
                    {!workspaces.length && <GlassButton size="sm" material="tinted" className="accent" onClick={() => setView('files')}>Open Files</GlassButton>}
                  </div>
                </div>
                {inspection && (
                  <div className={`agent-inspection-result ${inspection.success ? 'success' : 'failure'}`}>
                    <div className="agent-inspection-result-head">
                      <b>{inspection.label}</b>
                      <span>{inspection.success ? 'Completed' : `Exit ${inspection.exitCode ?? 'unavailable'}`}</span>
                    </div>
                    <code>{inspection.display}</code>
                    <pre>{inspection.output || '(No output)'}</pre>
                    <GlassButton size="sm" material="tinted" className="accent" onClick={attachInspectionToChat} disabled={Boolean(pendingAttachment)}>
                      Attach result to Chat
                    </GlassButton>
                  </div>
                )}
              </section>
            )}
            {agentPlan && (
              <article className="agent-plan">
                <div className="agent-plan-heading">
                  <span>PROPOSED PLAN</span>
                  <b>Review and edit before saving</b>
                </div>
                <label className="agent-plan-title">
                  PLAN TITLE
                  <GlassInput
                    aria-label="Plan title"
                    maxLength={120}
                    value={agentPlan.plan.title}
                    onChange={(event) => updateAgentPlanTitle(event.target.value)}
                    disabled={savingPlan}
                  />
                </label>
                <p>{agentPlan.plan.summary}</p>
                <small className="agent-plan-origin">Conversation: {conversations.find((conversation) => conversation.id === agentPlan.conversationId)?.title ?? 'Saved conversation'}</small>
                <ol className="agent-plan-step-list">
                  {agentPlan.plan.steps.map((step, index) => (
                    <li key={`plan-step-${index}`}>
                      <textarea
                        aria-label={`Plan step ${index + 1}`}
                        maxLength={1000}
                        rows={2}
                        value={step}
                        onChange={(event) => updateAgentPlanStep(index, event.target.value)}
                        disabled={savingPlan}
                      />
                      <div className="agent-plan-step-actions">
                        <GlassButton size="sm" type="button" aria-label={`Move step ${index + 1} up`} disabled={savingPlan || index === 0} onClick={() => moveAgentPlanStep(index, -1)}>↑</GlassButton>
                        <GlassButton size="sm" type="button" aria-label={`Move step ${index + 1} down`} disabled={savingPlan || index === agentPlan.plan.steps.length - 1} onClick={() => moveAgentPlanStep(index, 1)}>↓</GlassButton>
                        <GlassButton size="sm" type="button" aria-label={`Remove step ${index + 1}`} disabled={savingPlan || agentPlan.plan.steps.length === 1} onClick={() => removeAgentPlanStep(index)}>Remove</GlassButton>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="agent-plan-actions">
                  <GlassButton size="sm" type="button" className="agent-plan-add-step" disabled={savingPlan || agentPlan.plan.steps.length === 12} onClick={addAgentPlanStep}>
                    Add step {agentPlan.plan.steps.length}/12
                  </GlassButton>
                  <GlassButton size="sm" material="tinted" className="accent" disabled={savingPlan || !isValidAgentPlan(agentPlan.plan)} onClick={() => void saveAgentPlan()}>
                    {savingPlan ? 'Saving…' : 'Track these steps'}
                  </GlassButton>
                  <GlassButton size="sm" material="tinted" disabled={savingPlan || !!draftProgress || !isValidAgentPlan(agentPlan.plan)} onClick={() => void saveAgentPlan(true)}>Draft all steps</GlassButton>
                  <span>{isValidAgentPlan(agentPlan.plan) ? 'Track saves a checklist. Draft runs each step in order with local AI and saves text for review. No files or commands are run.' : 'Enter a 2–120 character title and keep 1–12 non-empty steps under 1,000 characters each.'}</span>
                </div>
              </article>
            )}
            {fileProposal && <article className="agent-file-proposal"><div className="agent-plan-heading"><span>PROPOSED FILE</span><b>Review every field before approval</b></div><small className="agent-plan-origin">Conversation: {conversations.find((conversation) => conversation.id === fileProposal.conversationId)?.title ?? 'Saved conversation'}</small><p className="agent-file-safety">Creating this file requires native approval. Existing files are protected, and the contents will not be executed.</p><label>RELATIVE FILE PATH<GlassInput value={fileProposal.proposal.path} onChange={(event) => setFileProposal((current) => current ? { ...current, proposal: { ...current.proposal, path: event.target.value } } : current)} disabled={creatingFile || Boolean(createdFilePath)} /></label><p className="agent-file-rationale">{fileProposal.proposal.rationale}</p><label>PROPOSED CONTENT<textarea value={fileProposal.proposal.content} onChange={(event) => setFileProposal((current) => current ? { ...current, proposal: { ...current.proposal, content: event.target.value } } : current)} spellCheck={false} disabled={creatingFile || Boolean(createdFilePath)} /></label><div className="agent-file-target">{workspaces.length ? <label className="workspace-picker">TARGET WORKSPACE<GlassSelect label="Destination" value={proposalWorkspaceId??workspaces[0]?.id} options={workspaces.map(w=>({label:w.name,value:w.id}))} onValueChange={setProposalWorkspaceId}/></label> : <span>No workspace is granted. Open Files to choose one.</span>}<div className="agent-plan-actions"><GlassButton size="sm" material="tinted" className="accent" disabled={creatingFile || Boolean(createdFilePath) || !workspaces.length} onClick={() => void createProposedFile()}>{creatingFile ? 'Waiting for approval…' : createdFilePath ? 'File created' : 'Create file'}</GlassButton>{!workspaces.length && <GlassButton size="sm" material="tinted" className="accent" onClick={() => setView('files')}>Open Files</GlassButton>}<GlassButton size="sm" type="button" className="agent-dismiss" onClick={() => { setFileProposal(null); setProposalWorkspaceId(null); setCreatedFilePath(null); setCreatedFileWorkspaceId(null); }}>Dismiss</GlassButton></div></div>{createdFilePath && <div className="agent-file-created" role="status"><p>Created {createdFilePath} after native approval. Existing files are never overwritten.</p><GlassButton size="sm" material="tinted" className="accent" onClick={() => void openCreatedAgentFile()}>Open in Files</GlassButton></div>}</article>}
            {(listening || (!messages.length && view==='chat')) && <div className="voice-stage">
              {!listening&&<PixelSprite/>}
              {listening&&<VoiceStrings level={levels.at(-1)??0} live={listening}/>}
              <h2>{listening?(levels.at(-1)===-1?'Transcribing…':'Listening…'):'What’s on your mind?'}</h2>
              {listening&&<p>Review your words before sending.</p>}
            </div>}
            {messages.map((message) => <article className={`message ${message.role}`} key={message.id}><span className="message-role">{message.role === 'assistant' ? 'Pixel' : 'YOU'}</span><p>{message.content}</p>{message.attachments?.map((attachment, index) => <div className="message-attachment" key={`${attachment.name}-${index}`}><span>LOCAL FILE</span><b>{attachment.name}</b></div>)}</article>)}
            {generating && <div className="thinking"><i /><i /><i /> Thinking locally…</div>}
          </div>
          <div className="composer-area">{pendingAttachment && <div className="pending-attachment"><span>FILE CONTEXT</span><b>{pendingAttachment.name}</b><GlassButton size="sm" type="button" onClick={() => setPendingAttachment(null)}>Remove</GlassButton></div>}<form className="composer" onSubmit={(event) => void sendMessage(event)}><textarea ref={composer} maxLength={16000} aria-label="Message Pixel" placeholder={ollama?.running ? 'Ask anything…' : 'Choose AI in Settings'} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} disabled={executing || generating || planning || proposingFile} rows={2} /><GlassButton size="sm" type="button" className="microphone" aria-pressed={listening} disabled={generating || planning || proposingFile} onClick={()=>void dictate()}>{listening?"Finish dictation":"Dictate"}</GlassButton>{generating ? <GlassButton size="sm" type="button" className="stop-button" onClick={stopGeneration}>Stop response</GlassButton> : <GlassButton size="sm" type="submit" className="send-button" disabled={listening || !draft.trim() || executing || (!ollama?.running && !actionRequest(draft)) || planning || proposingFile}>Send <span>↗</span></GlassButton>}</form></div>
          <p className="chat-footnote">{ollama?.connection ? 'Messages and attachments go to '+ollama.connection.origin : 'Enter to send · Shift + Enter for a new line'}</p>
        </section> : view === 'tasks' ? <section className="tasks-view">
          <header className="tasks-header"><div><h1>Tasks</h1></div><GlassButton size="md" material="tinted" className="accent" onClick={() => void createTask()}>Create task</GlassButton></header>
          <p className="task-intro">Review AI drafts and track manual work. Completing a draft does not perform external actions.</p>
          {draftProgress && <div className="task-actions" role="status">{draftProgress} <GlassButton size="sm" type="button" onClick={() => {
            const run = draftRun.current;
            if (!run) return;
            run.stopped = true;
            setDraftProgress('Stopping…');
            void window.cortex.cancelAgentOperation(run.requestId).catch(() => setTaskError('Stopping after the current step.'));
          }}>Stop drafting</GlassButton></div>}
          {taskError && <p className="task-error" role="alert">{taskError}</p>}
          {tasks.length ? <div className="task-list">{tasks.map((task) => <article className="task-card" key={task.id}>
            <div className="task-card-meta"><span className={`task-state ${task.state}`}>{task.state}</span><time dateTime={task.updatedAt}>Updated {new Date(task.updatedAt).toLocaleString()}</time></div>
            <h2>{task.description}</h2>
            {task.conversationId && <GlassButton size="sm" type="button" className="task-conversation-link" onClick={() => void openConversation(task.conversationId!)}>Open linked conversation</GlassButton>}
            {task.result && <p className="task-result">{task.result}</p>}
            {task.errorCode && <p className="task-failure">Failure code: <code>{task.errorCode}</code></p>}
            {task.state === 'failed' && task.errorCode === 'interrupted_by_restart' && <p className="task-result">The backend restarted while this task was running. Review its prior effects before creating a follow-up task.</p>}
            {!draftProgress && (task.state === 'pending' || task.state === 'running') && <div className="task-actions">
              {task.state === 'pending' && task.conversationId && <GlassButton size="sm" type="button" onClick={() => void runDrafts([task])}>Draft with AI</GlassButton>}
              {task.state === 'pending' && <GlassButton size="sm" type="button" onClick={() => void transitionTask(task, 'running')}>Mark running</GlassButton>}
              {task.state === 'running' && <><GlassButton size="sm" type="button" onClick={() => void transitionTask(task, 'completed')}>Mark complete</GlassButton><GlassButton size="sm" type="button" onClick={() => void transitionTask(task, 'failed')}>Mark failed</GlassButton></>}
              <GlassButton size="sm" type="button" className="task-cancel" onClick={() => void transitionTask(task, 'cancelled')}>Cancel</GlassButton>
            </div>}
          </article>)}</div> : <div className="task-empty"><span className="empty-orb">✓</span><h2>No tasks yet</h2><p>Create a task or save a plan from chat.</p></div>}
        </section> : view === 'files' ? <section className="files-view">
          <header className="files-header"><div><h1>Files</h1></div><GlassButton size="md" material="tinted" className="accent" onClick={() => void chooseWorkspace()}>Choose folder</GlassButton></header>
          <div className="files-toolbar dark">
            <GlassSelect className="workspace-field" label="Workspace" placeholder="Choose a folder" value={workspaceId} options={workspaces.map(w=>({label:w.name,value:w.id}))} onValueChange={v=>{if(v)void loadWorkspaceDirectory(v,'')}}/>
            <label className="file-search">Search files<GlassInput className="search-field w-full" type="search" value={fileSearch} onChange={(event) => void searchWorkspace(event.target.value)} placeholder="Find by name" disabled={!workspaceId} /></label>
            <div className="file-actions"><GlassButton size="sm" type="button" disabled={!workspaceId} onClick={() => void createWorkspaceItem('file')}>New file</GlassButton><GlassButton size="sm" type="button" disabled={!workspaceId} onClick={() => void createWorkspaceItem('folder')}>New folder</GlassButton><GlassButton size="sm" type="button" disabled={!workspaceId} onClick={() => void revokeWorkspace()}>Remove access</GlassButton></div>
          </div>
          <p className="file-message" role="status" aria-live="polite">{fileMessage ?? ' '}</p>
          {!workspaceId ? <div className="file-empty"><span className="empty-orb">⌂</span><h2>Choose what Pixel can access.</h2><p>Pick a folder to grant scoped file access. Pixel cannot browse other folders from this view.</p><GlassButton size="sm" type="button" onClick={() => void chooseWorkspace()}>Choose a workspace folder</GlassButton></div> : <div className="file-content">
            <div className="file-breadcrumb"><GlassButton size="sm" onClick={() => void loadWorkspaceDirectory(workspaceId, '')}>{workspaces.find((item) => item.id === workspaceId)?.name ?? 'Workspace'}</GlassButton>{workspacePath.split('/').filter(Boolean).map((part, index, parts) => <React.Fragment key={`${part}-${index}`}><span>/</span><GlassButton size="sm" onClick={() => void loadWorkspaceDirectory(workspaceId, parts.slice(0, index + 1).join('/'))}>{part}</GlassButton></React.Fragment>)}</div>
            <div className="file-panels">
              <div className="file-list-panel">{fileSearch.trim() ? fileSearchResults.length ? fileSearchResults.map((result) => <GlassButton size="sm" className="file-row" key={result.path} onClick={() => void openRelativeWorkspacePath(result.path, result.kind)}><span>{result.kind === 'directory' ? '▱' : '▤'}</span><b>{result.path}</b><small>{result.kind}</small></GlassButton>) : <p className="file-empty-hint">No matching files.</p> : workspaceEntries.map((entry) => <div className="file-row-wrap" key={entry.name}><GlassButton size="sm" className="file-row" disabled={entry.kind === 'symlink' || entry.kind === 'other'} onClick={() => void openWorkspaceItem(entry)}><span>{entry.kind === 'directory' ? '▱' : entry.kind === 'symlink' ? '↗' : '▤'}</span><b>{entry.name}</b><small>{entry.kind === 'file' ? `${Math.max(1, Math.ceil(entry.size / 1024))} KB` : entry.kind}</small></GlassButton>{entry.kind !== 'symlink' && entry.kind !== 'other' && <div className="file-row-actions"><GlassButton size="sm" aria-label={`Rename ${entry.name}`} onClick={() => void renameWorkspaceItem(entry)}>Rename</GlassButton><GlassButton size="sm" aria-label={`Delete ${entry.name}`} onClick={() => void deleteWorkspaceItem(entry)}>Delete</GlassButton></div>}</div>)}</div>
              <div className="file-editor">{openFilePath ? <><div className="editor-heading"><span>{openFilePath}</span><div className="editor-actions"><GlassButton size="sm" type="button" onClick={attachOpenFileToChat}>Ask Pixel</GlassButton><GlassButton size="sm" type="button" disabled={fileBusy} onClick={() => void saveWorkspaceFile()}>{fileBusy ? 'Saving…' : 'Save file'}</GlassButton></div></div><textarea aria-label={`Edit ${openFilePath}`} value={openFileContent} onChange={(event) => setOpenFileContent(event.target.value)} spellCheck={false} /> </> : <div className="file-empty-hint">Select a text file to open it here. Binary and oversized files are blocked by the editor.</div>}</div>
            </div>
          </div>}
        </section> : <div className="settings-view"><ProviderSettings current={ollama?.connection} changed={async()=>{
          setSelectedId(null);setMessages([]);setAgentPlan(null);setFileProposal(null);setPendingAttachment(null);
          setDraft('');setRetryPrompt(null);defaultModelInitialized.current=false;await refresh();
        }}/><Activation/><Access beforeChange={canLeaveOpenFile} refresh={()=>{
          searchSequence.current++;
          setWorkspaceEntries([]);setFileSearchResults([]);setInspection(null);
          setOpenFilePath(null);setOpenFileContent('');setPendingAttachment(null);
          savedFile.current={path:null,content:''};
            void window.cortex.listWorkspaces().then(items=>{
              setWorkspaces(items);
              const current=items.find(g=>g.id===workspaceId)??items[0];
              setWorkspaceId(current?.id??null);
              if(current)void loadWorkspaceDirectory(current.id,'');
            });
        }}/></div>}
      </main>
    </div>
  );
}

const friend=location.hash==='#friend';
document.body.classList.toggle('character',friend);
createRoot(document.getElementById('root')!).render(<GlassSurfaceProvider surface="frosted">{friend ? <Friend/> : <App/>}</GlassSurfaceProvider>);
