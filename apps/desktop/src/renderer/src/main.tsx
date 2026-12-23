import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import './style.css';

type OllamaStatus = {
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
      backendHealth: () => Promise<{ status: 'online'; payload: unknown } | { status: 'offline' }>;
      openProject: () => Promise<void>;
      ollamaStatus: () => Promise<unknown>;
      listConversations: () => Promise<unknown>;
      listTasks: () => Promise<unknown>;
      createTask: (description: string, conversationId?: string | null) => Promise<unknown>;
      createTasks: (descriptions: string[], conversationId?: string | null) => Promise<unknown>;
      createPlan: (id: string, goal: string, requestId: string) => Promise<unknown>;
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
  const [backend, setBackend] = useState<'checking' | 'online' | 'offline'>('checking');
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [view, setView] = useState<'overview' | 'chat' | 'agent' | 'tasks' | 'files'>('overview');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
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
          : 'Local generation failed. Check that Ollama is running, then retry.');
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
      setError('Ollama must be running with an installed model before starting a conversation.');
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
    const description = window.prompt('What should this task track?');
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
          ? 'Planning took too long. Check that Ollama is responsive, then try again.'
          : 'CORTEX could not create a plan. Check Ollama and retry.');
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
          ? 'File drafting took too long. Check that Ollama is responsive, then try again.'
          : 'CORTEX could not draft a file. Check Ollama and retry.');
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
      setError('CORTEX could not cancel that request. It may still finish normally.');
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
    const targetWorkspaceId = workspaceId ?? workspaces[0]?.id;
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
    setDraft('Review this local Git inspection and suggest a next step.');
    setView('chat');
  };

  const saveAgentPlan = async () => {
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
    if (!content || generating) return;
    let id = selectedId;
    if (retry && !id) return;
    if (!id) {
      if (!ollama?.running || !ollama.models.includes(selectedModel)) { setError('Start Ollama and install a model before sending a message.'); return; }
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
    const name = window.prompt(kind === 'file' ? 'New file name' : 'New folder name');
    if (!name?.trim()) return;
    const path = workspacePath ? `${workspacePath}/${name.trim()}` : name.trim();
    try {
      if (kind === 'folder') await window.cortex.createWorkspaceFolder(workspaceId, path);
      else await window.cortex.writeWorkspaceFile(workspaceId, path, '');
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
    const newName = window.prompt('Rename item', entry.name);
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
    if (!workspaceId || !canLeaveOpenFile() || !window.confirm('Remove CORTEX access to this workspace? Your files will not be deleted.')) return;
    try {
      await window.cortex.revokeWorkspace(workspaceId);
      const remaining = await window.cortex.listWorkspaces();
      setWorkspaces(remaining);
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
    <div className="desktop-shell">
      <aside className="sidebar">
        <a className="brand" href="#home"><span className="mark">C</span><span>CORTEX</span></a>
        <nav aria-label="Application sections">
          <button className={view === 'overview' ? 'active' : ''} onClick={() => setView('overview')}><span>◌</span> Overview</button>
          <button className={view === 'chat' ? 'active' : ''} onClick={() => setView('chat')}><span>◌</span> Chat</button>
          <button className={view === 'agent' ? 'active' : ''} onClick={() => setView('agent')}><span>⠿</span> Agent</button>
          <button className={view === 'tasks' ? 'active' : ''} onClick={() => setView('tasks')}><span>▱</span> Tasks</button>
          <button className={view === 'files' ? 'active' : ''} onClick={() => setView('files')}><span>▤</span> Files</button>
        </nav>
        <div className="conversation-list">
          <div className="conversation-list-head"><span>CONVERSATIONS</span><button aria-label="New conversation" onClick={() => void createConversation()}>＋</button></div>
          {conversations.slice(0, 8).map((conversation) => <div className={`conversation-item ${selectedId === conversation.id ? 'selected' : ''}`} key={conversation.id}><button onClick={() => void openConversation(conversation.id)}>{conversation.title}</button><button className="delete-chat" aria-label={`Delete ${conversation.title}`} onClick={() => void deleteConversation(conversation.id)}>×</button></div>)}
        </div>
        <div className="backend-card"><i className={ollama?.running ? 'online' : backend === 'checking' ? 'checking' : 'offline'} /><div><b>{ollama?.running ? 'Ollama connected' : 'Local AI'}</b><small>{ollama?.running ? `${ollama.models.length} models available` : ollama?.installed ? 'Start Ollama to chat' : 'Install Ollama to continue'}</small></div></div>
      </aside>
      <main className="dashboard" id="home">
        <header className="windowbar"><span>{view === 'chat' ? 'Local conversation' : view === 'agent' ? 'Agent planning' : view === 'tasks' ? 'Task board' : view === 'files' ? 'Permitted files' : 'Personal workspace'}</span><div className="window-actions"><span className="privacy"><i className={ollama?.running ? 'online' : ''} /> {ollama?.running ? 'Ollama · local only' : 'Local-first runtime'}</span><GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void window.cortex.openProject()}>Project ↗</GlassButton></div></header>
        {view === 'chat' || view === 'agent' ? <section className="chat-view">
          <header className="chat-header">
            <div><p className="eyebrow">{view === 'agent' ? 'LOCAL MODEL · PROPOSE AND REVIEW TASK STEPS' : 'PRIVATE BY DEFAULT · RUNNING ON THIS DEVICE'}</p><h1>{selectedId ? conversations.find((item) => item.id === selectedId)?.title ?? 'Conversation' : view === 'agent' ? 'Plan local work.' : 'Start a conversation'}</h1></div>
            <div className="chat-model-actions">
              <div className="agent-buttons">
                <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" disabled={!selectedId || !messages.some((message) => message.role === 'user') || generating || proposingFile || (planning && agentCancelling) || !ollama?.running} onClick={() => planning ? cancelCurrentAgentOperation() : void createAgentPlan()}>{planning ? agentCancelling ? 'Cancelling…' : 'Cancel plan' : 'Plan steps'}</GlassButton>
                <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" disabled={!selectedId || !messages.some((message) => message.role === 'user') || generating || planning || (proposingFile && agentCancelling) || !ollama?.running} onClick={() => proposingFile ? cancelCurrentAgentOperation() : void proposeAgentFile()}>{proposingFile ? agentCancelling ? 'Cancelling…' : 'Cancel draft' : 'Draft file'}</GlassButton>
              </div>
              <label className="model-picker">LOCAL MODEL<select value={selectedModel} onChange={async (event) => { const model = event.target.value; defaultModelInitialized.current = true; if (selectedId) { try { await window.cortex.selectConversationModel(selectedId, model); } catch { setError('Could not select this model.'); return; } } setSelectedModel(model); }} disabled={!ollama?.models.length || generating || planning || proposingFile}><option value="llama3.2:3b" disabled={!ollama?.models.includes('llama3.2:3b')}>Choose installed model</option>{ollama?.models.filter((model) => /llama/i.test(model)).map((model) => <option key={model} value={model}>{model}</option>)}{ollama?.models.filter((model) => !/llama/i.test(model)).map((model) => <option key={model} value={model}>{model} · local</option>)}</select></label>
            </div>
          </header>
          {backend !== 'checking' && (!ollama?.running || !ollama.models.length) && <div className="setup-note"><b>{backend === 'offline' ? 'Start the CORTEX local backend first.' : !ollama?.running ? ollama?.installed ? 'Ollama is installed but not running.' : 'Ollama was not detected on PATH.' : 'Ollama is running, but no models are installed.'}</b><span>{backend === 'offline' ? 'Run npm run dev from the repository to start the backend and desktop app.' : <>Install or start Ollama, then pull a local model. Recommended for this device: <code>{ollama?.recommendedModel ?? 'llama3.2:3b'}</code> · run <code>ollama pull {ollama?.recommendedModel ?? 'llama3.2:3b'}</code> in your terminal. CORTEX will not download models automatically.</>}</span></div>}
          {error && <div className="chat-error" role="alert">{error}{retryPrompt && <button type="button" onClick={() => void sendContent(retryPrompt, true)}>Retry response</button>}</div>}
          <div className="message-scroll" aria-live="polite">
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
                      <select value={workspaceId ?? workspaces[0]?.id ?? ''} onChange={(event) => setWorkspaceId(event.target.value)}>
                        {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
                      </select>
                    </label>
                  ) : <span>No workspace is granted.</span>}
                  <label>
                    INSPECTION
                    <select value={inspectionCommand} onChange={(event) => setInspectionCommand(event.target.value as WorkspaceInspectionId)}>
                      <option value="git_status">Git status</option>
                      <option value="git_diff_stat">Git diff summary</option>
                      <option value="git_diff">Working diff (tracked files)</option>
                      <option value="git_staged_diff">Staged diff (tracked files)</option>
                      <option value="git_recent">Recent commits</option>
                    </select>
                  </label>
                  <div className="agent-plan-actions">
                    <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" disabled={inspectionBusy || !workspaces.length} onClick={() => void runInspection()}>
                      {inspectionBusy ? 'Waiting for approval…' : 'Run inspection'}
                    </GlassButton>
                    {!workspaces.length && <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => setView('files')}>Open Files</GlassButton>}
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
                    <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={attachInspectionToChat} disabled={Boolean(pendingAttachment)}>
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
                  <input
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
                        <button type="button" aria-label={`Move step ${index + 1} up`} disabled={savingPlan || index === 0} onClick={() => moveAgentPlanStep(index, -1)}>↑</button>
                        <button type="button" aria-label={`Move step ${index + 1} down`} disabled={savingPlan || index === agentPlan.plan.steps.length - 1} onClick={() => moveAgentPlanStep(index, 1)}>↓</button>
                        <button type="button" aria-label={`Remove step ${index + 1}`} disabled={savingPlan || agentPlan.plan.steps.length === 1} onClick={() => removeAgentPlanStep(index)}>Remove</button>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="agent-plan-actions">
                  <button type="button" className="agent-plan-add-step" disabled={savingPlan || agentPlan.plan.steps.length === 12} onClick={addAgentPlanStep}>
                    Add step {agentPlan.plan.steps.length}/12
                  </button>
                  <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" disabled={savingPlan || !isValidAgentPlan(agentPlan.plan)} onClick={() => void saveAgentPlan()}>
                    {savingPlan ? 'Saving…' : 'Track these steps'}
                  </GlassButton>
                  <span>{isValidAgentPlan(agentPlan.plan) ? 'Saving adds local task records only. It does not run commands or change files.' : 'Enter a 2–120 character title and keep 1–12 non-empty steps under 1,000 characters each.'}</span>
                </div>
              </article>
            )}
            {fileProposal && <article className="agent-file-proposal"><div className="agent-plan-heading"><span>PROPOSED FILE</span><b>Review every field before approval</b></div><small className="agent-plan-origin">Conversation: {conversations.find((conversation) => conversation.id === fileProposal.conversationId)?.title ?? 'Saved conversation'}</small><p className="agent-file-safety">Creating this file requires native approval. Existing files are protected, and the contents will not be executed.</p><label>RELATIVE FILE PATH<input value={fileProposal.proposal.path} onChange={(event) => setFileProposal((current) => current ? { ...current, proposal: { ...current.proposal, path: event.target.value } } : current)} disabled={creatingFile || Boolean(createdFilePath)} /></label><p className="agent-file-rationale">{fileProposal.proposal.rationale}</p><label>PROPOSED CONTENT<textarea value={fileProposal.proposal.content} onChange={(event) => setFileProposal((current) => current ? { ...current, proposal: { ...current.proposal, content: event.target.value } } : current)} spellCheck={false} disabled={creatingFile || Boolean(createdFilePath)} /></label><div className="agent-file-target">{workspaces.length ? <label className="workspace-picker">TARGET WORKSPACE<select value={proposalWorkspaceId ?? workspaces[0]?.id ?? ''} onChange={(event) => setProposalWorkspaceId(event.target.value)}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label> : <span>No workspace is granted. Open Files to choose one.</span>}<div className="agent-plan-actions"><GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" disabled={creatingFile || Boolean(createdFilePath) || !workspaces.length} onClick={() => void createProposedFile()}>{creatingFile ? 'Waiting for approval…' : createdFilePath ? 'File created' : 'Create file'}</GlassButton>{!workspaces.length && <GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => setView('files')}>Open Files</GlassButton>}<button type="button" className="agent-dismiss" onClick={() => { setFileProposal(null); setProposalWorkspaceId(null); setCreatedFilePath(null); setCreatedFileWorkspaceId(null); }}>Dismiss</button></div></div>{createdFilePath && <div className="agent-file-created" role="status"><p>Created {createdFilePath} after native approval. Existing files are never overwritten.</p><GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void openCreatedAgentFile()}>Open in Files</GlassButton></div>}</article>}
            {messages.length === 0 && <div className="empty-chat"><span className="empty-orb">C</span><h2>What would you like to think through?</h2><p>Your messages stay in local conversation storage. Responses use the selected Ollama model on this machine.</p></div>}
            {messages.map((message) => <article className={`message ${message.role}`} key={message.id}><span className="message-role">{message.role === 'assistant' ? 'CORTEX' : 'YOU'}</span><p>{message.content}</p>{message.attachments?.map((attachment, index) => <div className="message-attachment" key={`${attachment.name}-${index}`}><span>LOCAL FILE</span><b>{attachment.name}</b></div>)}</article>)}
            {generating && <div className="thinking"><i /><i /><i /> Thinking locally…</div>}
          </div>
          <div className="composer-area">{pendingAttachment && <div className="pending-attachment"><span>FILE CONTEXT</span><b>{pendingAttachment.name}</b><button type="button" onClick={() => setPendingAttachment(null)}>Remove</button></div>}<form className="composer" onSubmit={(event) => void sendMessage(event)}><textarea aria-label="Message CORTEX" placeholder={ollama?.running ? 'Ask anything…' : 'Start Ollama and install a model to chat'} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} disabled={!ollama?.running || generating || planning || proposingFile} rows={2} />{generating ? <button type="button" className="stop-button" onClick={stopGeneration}>Stop response</button> : <button type="submit" className="send-button" disabled={!draft.trim() || !ollama?.running || planning || proposingFile}>Send <span>↗</span></button>}</form></div>
          <p className="chat-footnote">Local inference through Ollama · Attached file text is saved with this conversation</p>
        </section> : view === 'tasks' ? <section className="tasks-view">
          <header className="tasks-header"><div><p className="eyebrow">PERSISTENT LOCAL WORK</p><h1>Task board.</h1></div><GlassButton size="md" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void createTask()}>Create task</GlassButton></header>
          <p className="task-intro">Track manual work or saved Agent plan steps. Tasks on this board do not run commands or change files.</p>
          {taskError && <p className="task-error" role="alert">{taskError}</p>}
          {tasks.length ? <div className="task-list">{tasks.map((task) => <article className="task-card" key={task.id}>
            <div className="task-card-meta"><span className={`task-state ${task.state}`}>{task.state}</span><time dateTime={task.updatedAt}>Updated {new Date(task.updatedAt).toLocaleString()}</time></div>
            <h2>{task.description}</h2>
            {task.conversationId && <button type="button" className="task-conversation-link" onClick={() => void openConversation(task.conversationId!)}>Open linked conversation</button>}
            {task.result && <p className="task-result">{task.result}</p>}
            {task.errorCode && <p className="task-failure">Failure code: <code>{task.errorCode}</code></p>}
            {task.state === 'failed' && task.errorCode === 'interrupted_by_restart' && <p className="task-result">The backend restarted while this task was running. Review its prior effects before creating a follow-up task.</p>}
            {(task.state === 'pending' || task.state === 'running') && <div className="task-actions">
              {task.state === 'pending' && <button type="button" onClick={() => void transitionTask(task, 'running')}>Mark running</button>}
              {task.state === 'running' && <><button type="button" onClick={() => void transitionTask(task, 'completed')}>Mark complete</button><button type="button" onClick={() => void transitionTask(task, 'failed')}>Mark failed</button></>}
              <button type="button" className="task-cancel" onClick={() => void transitionTask(task, 'cancelled')}>Cancel</button>
            </div>}
          </article>)}</div> : <div className="task-empty"><span className="empty-orb">✓</span><h2>No tracked tasks yet.</h2><p>Create a task to record work and its state. This board keeps task tracking separate from actions that could affect your files.</p></div>}
        </section> : view === 'files' ? <section className="files-view">
          <header className="files-header"><div><p className="eyebrow">USER-GRANTED ACCESS · LOCAL FILES</p><h1>Workspace files.</h1></div><GlassButton size="md" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void chooseWorkspace()}>Choose folder</GlassButton></header>
          <div className="files-toolbar">
            <label className="workspace-picker">WORKSPACE<select value={workspaceId ?? ''} onChange={(event) => { const id = event.target.value; if (id) void loadWorkspaceDirectory(id, ''); }}><option value="" disabled>Choose a permitted folder</option>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label>
            <label className="file-search">SEARCH FILES<input type="search" value={fileSearch} onChange={(event) => void searchWorkspace(event.target.value)} placeholder="Find by name" disabled={!workspaceId} /></label>
            <div className="file-actions"><button type="button" disabled={!workspaceId} onClick={() => void createWorkspaceItem('file')}>New file</button><button type="button" disabled={!workspaceId} onClick={() => void createWorkspaceItem('folder')}>New folder</button><button type="button" disabled={!workspaceId} onClick={() => void revokeWorkspace()}>Remove access</button></div>
          </div>
          <p className="file-message" role="status" aria-live="polite">{fileMessage ?? ' '}</p>
          {!workspaceId ? <div className="file-empty"><span className="empty-orb">⌂</span><h2>Choose what CORTEX can access.</h2><p>Pick a folder to grant scoped file access. CORTEX cannot browse other folders from this view.</p><button type="button" onClick={() => void chooseWorkspace()}>Choose a workspace folder</button></div> : <div className="file-content">
            <div className="file-breadcrumb"><button onClick={() => void loadWorkspaceDirectory(workspaceId, '')}>{workspaces.find((item) => item.id === workspaceId)?.name ?? 'Workspace'}</button>{workspacePath.split('/').filter(Boolean).map((part, index, parts) => <React.Fragment key={`${part}-${index}`}><span>/</span><button onClick={() => void loadWorkspaceDirectory(workspaceId, parts.slice(0, index + 1).join('/'))}>{part}</button></React.Fragment>)}</div>
            <div className="file-panels">
              <div className="file-list-panel">{fileSearch.trim() ? fileSearchResults.length ? fileSearchResults.map((result) => <button className="file-row" key={result.path} onClick={() => void openRelativeWorkspacePath(result.path, result.kind)}><span>{result.kind === 'directory' ? '▱' : '▤'}</span><b>{result.path}</b><small>{result.kind}</small></button>) : <p className="file-empty-hint">No matching files.</p> : workspaceEntries.map((entry) => <div className="file-row-wrap" key={entry.name}><button className="file-row" disabled={entry.kind === 'symlink' || entry.kind === 'other'} onClick={() => void openWorkspaceItem(entry)}><span>{entry.kind === 'directory' ? '▱' : entry.kind === 'symlink' ? '↗' : '▤'}</span><b>{entry.name}</b><small>{entry.kind === 'file' ? `${Math.max(1, Math.ceil(entry.size / 1024))} KB` : entry.kind}</small></button>{entry.kind !== 'symlink' && entry.kind !== 'other' && <div className="file-row-actions"><button aria-label={`Rename ${entry.name}`} onClick={() => void renameWorkspaceItem(entry)}>Rename</button><button aria-label={`Delete ${entry.name}`} onClick={() => void deleteWorkspaceItem(entry)}>Delete</button></div>}</div>)}</div>
              <div className="file-editor">{openFilePath ? <><div className="editor-heading"><span>{openFilePath}</span><div className="editor-actions"><button type="button" onClick={attachOpenFileToChat}>Ask CORTEX</button><button type="button" disabled={fileBusy} onClick={() => void saveWorkspaceFile()}>{fileBusy ? 'Saving…' : 'Save file'}</button></div></div><textarea aria-label={`Edit ${openFilePath}`} value={openFileContent} onChange={(event) => setOpenFileContent(event.target.value)} spellCheck={false} /> </> : <div className="file-empty-hint">Select a text file to open it here. Binary and oversized files are blocked by the editor.</div>}</div>
            </div>
          </div>}
        </section> : <>
        <section className="welcome">
          <div className="welcome-copy"><p className="eyebrow">YOUR WORKSPACE · READY WHEN YOU ARE</p><h1>Make room for<br /><em>what’s next.</em></h1><p className="lead">CORTEX is taking shape as a private companion for your projects and ideas.</p><div className="status-pill"><i className={backend} /> {backend === 'online' ? 'Backend connected' : 'Backend foundation · ' + backend}</div></div>
          <div className="mascot-stage" aria-label="CORTEX companion concept"><div className="halo" /><div className="mascot"><div className="antenna" /><div className="head"><div className="visor"><span /><span /></div><div className="ear" /></div><div className="neck" /><div className="body"><b>C</b></div></div><span className="stage-label">COMPANION SYSTEM · PREVIEW</span></div>
        </section>
        <section className="workspace-section" id="projects"><div className="section-head"><div><p className="eyebrow">THE FOUNDATION</p><h2>Your workspace, thoughtfully built.</h2></div><span className="section-meta">MILESTONE 01 / 13</span></div><div className="feature-row">
          <article className="feature"><span className="feature-number">01</span><div className="feature-icon">⌘</div><h3>Local backend</h3><p>Fastify runs on loopback. SQLite stores structured project data on this machine.</p><span className="feature-state">{backend === 'online' ? 'RUNNING' : 'FOUNDATION'}</span></article>
          <article className="feature"><span className="feature-number">02</span><div className="feature-icon">◈</div><h3>Permissioned workspaces</h3><p>Workspace path grants and traversal checks form the base for controlled file tools.</p><span className="feature-state">IN DEVELOPMENT</span></article>
          <article className="feature"><span className="feature-number">03</span><div className="feature-icon">⌁</div><h3>Offline-capable AI</h3><p>Ollama uses a locally installed model. Conversations stay in local SQLite storage.</p><span className="feature-state">{ollama?.running ? 'OLLAMA CONNECTED' : 'CHECK LOCAL AI'}</span></article>
        </div></section>
        <footer><span>YOUR AI. YOUR ENVIRONMENT. YOUR RULES.</span><span>Desktop foundation preview</span></footer>
        </>}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
