import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import './style.css';

type OllamaStatus = {
  installed: boolean; running: boolean; models: string[]; defaultModel: string;
  recommendedModel: string; memoryGiB: number; logicalCpus: number;
};
type Conversation = { id: string; title: string; model: string; updatedAt: number };
type Message = { id: string; role: 'system' | 'user' | 'assistant'; content: string; createdAt: number };
type ConversationEvent = { requestId: string; event: string; data: unknown };

const newId = () => crypto.randomUUID();

declare global {
  interface Window {
    cortex: {
      backendHealth: () => Promise<{ status: 'online'; payload: unknown } | { status: 'offline' }>;
      openProject: () => Promise<void>;
      ollamaStatus: () => Promise<unknown>;
      listConversations: () => Promise<unknown>;
      getConversation: (id: string) => Promise<unknown>;
      createConversation: (model: string) => Promise<unknown>;
      deleteConversation: (id: string) => Promise<void>;
      selectConversationModel: (id: string, model: string) => Promise<unknown>;
      streamMessage: (id: string, content: string, requestId: string, retry?: boolean) => void;
      cancelMessage: (requestId: string) => void;
      onConversationEvent: (callback: (event: { requestId: string; event: string; data: unknown }) => void) => () => void;
    };
  }
}

function App() {
  const [backend, setBackend] = useState<'checking' | 'online' | 'offline'>('checking');
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [view, setView] = useState<'overview' | 'chat'>('overview');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedModel, setSelectedModel] = useState('llama3.2:3b');
  const [draft, setDraft] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryPrompt, setRetryPrompt] = useState<string | null>(null);
  const lastPrompt = React.useRef<string | null>(null);
  const activeRequest = React.useRef<string | null>(null);

  const refresh = async () => {
    const [health, status] = await Promise.all([window.cortex.backendHealth(), window.cortex.ollamaStatus().catch(() => null)]);
    setBackend(health.status);
    if (health.status === 'online') {
      setOllama(status as OllamaStatus | null);
      const result = await window.cortex.listConversations().catch(() => ({ conversations: [] })) as { conversations?: Conversation[] };
      setConversations(result.conversations ?? []);
    }
  };

  useEffect(() => {
    void refresh();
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
      setError(payload.error === 'model_unavailable' ? 'That model is no longer installed. Choose an available local model.' : 'Local generation failed. Check that Ollama is running, then retry.');
    }
  }), [selectedId]);

  const openConversation = async (id: string) => {
    if (generating) return;
    try {
      const result = await window.cortex.getConversation(id) as { conversation: Conversation; messages: Message[] };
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

  const sendContent = async (contentInput: string, retry = false) => {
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
      : [...current, { id: newId(), role: 'user', content, createdAt: Date.now() }]);
    if (!retry) setDraft('');
    setGenerating(true);
    setError(null);
    window.cortex.streamMessage(id, content, requestId, retry);
  };

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    await sendContent(draft);
  };

  const stopGeneration = () => {
    if (activeRequest.current) window.cortex.cancelMessage(activeRequest.current);
  };

  return (
    <div className="desktop-shell">
      <aside className="sidebar">
        <a className="brand" href="#home"><span className="mark">C</span><span>CORTEX</span></a>
        <nav aria-label="Application sections">
          <button className={view === 'overview' ? 'active' : ''} onClick={() => setView('overview')}><span>◌</span> Overview</button>
          <button className={view === 'chat' ? 'active' : ''} onClick={() => setView('chat')}><span>◌</span> Chat</button>
          <button onClick={() => setView('overview')}><span>▱</span> Projects</button>
          <a href="#agent"><span>⠿</span> Agent</a>
          <a href="#files"><span>▤</span> Files</a>
          <a href="#settings"><span>⚙</span> Settings</a>
        </nav>
        <div className="conversation-list">
          <div className="conversation-list-head"><span>CONVERSATIONS</span><button aria-label="New conversation" onClick={() => void createConversation()}>＋</button></div>
          {conversations.slice(0, 8).map((conversation) => <div className={`conversation-item ${selectedId === conversation.id ? 'selected' : ''}`} key={conversation.id}><button onClick={() => void openConversation(conversation.id)}>{conversation.title}</button><button className="delete-chat" aria-label={`Delete ${conversation.title}`} onClick={() => void deleteConversation(conversation.id)}>×</button></div>)}
        </div>
        <div className="backend-card"><i className={ollama?.running ? 'online' : backend === 'checking' ? 'checking' : 'offline'} /><div><b>{ollama?.running ? 'Ollama connected' : 'Local AI'}</b><small>{ollama?.running ? `${ollama.models.length} models available` : ollama?.installed ? 'Start Ollama to chat' : 'Install Ollama to continue'}</small></div></div>
      </aside>
      <main className="dashboard" id="home">
        <header className="windowbar"><span>{view === 'chat' ? 'Local conversation' : 'Personal workspace'}</span><div className="window-actions"><span className="privacy"><i className={ollama?.running ? 'online' : ''} /> {ollama?.running ? 'Ollama · local only' : 'Local-first runtime'}</span><GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void window.cortex.openProject()}>Project ↗</GlassButton></div></header>
        {view === 'chat' ? <section className="chat-view">
          <header className="chat-header"><div><p className="eyebrow">PRIVATE BY DEFAULT · RUNNING ON THIS DEVICE</p><h1>{selectedId ? conversations.find((item) => item.id === selectedId)?.title ?? 'Conversation' : 'Start a conversation'}</h1></div><label className="model-picker">LOCAL MODEL<select value={selectedModel} onChange={async (event) => { const model = event.target.value; if (selectedId) { try { await window.cortex.selectConversationModel(selectedId, model); } catch { setError('Could not select this model.'); return; } } setSelectedModel(model); }} disabled={!ollama?.models.length || generating}><option value="llama3.2:3b" disabled={!ollama?.models.includes('llama3.2:3b')}>Choose installed model</option>{ollama?.models.filter((model) => /llama/i.test(model)).map((model) => <option key={model} value={model}>{model}</option>)}{ollama?.models.filter((model) => !/llama/i.test(model)).map((model) => <option key={model} value={model}>{model} · local</option>)}</select></label></header>
          {backend !== 'checking' && (!ollama?.running || !ollama.models.length) && <div className="setup-note"><b>{backend === 'offline' ? 'Start the CORTEX local backend first.' : !ollama?.running ? ollama?.installed ? 'Ollama is installed but not running.' : 'Ollama was not detected on PATH.' : 'Ollama is running, but no models are installed.'}</b><span>{backend === 'offline' ? 'Run npm run dev from the repository to start the backend and desktop app.' : <>Install or start Ollama, then pull a local model. Recommended for this device: <code>{ollama?.recommendedModel ?? 'llama3.2:3b'}</code> · run <code>ollama pull {ollama?.recommendedModel ?? 'llama3.2:3b'}</code> in your terminal. CORTEX will not download models automatically.</>}</span></div>}
          {error && <div className="chat-error" role="alert">{error}{retryPrompt && <button type="button" onClick={() => void sendContent(retryPrompt, true)}>Retry response</button>}</div>}
          <div className="message-scroll" aria-live="polite">{messages.length === 0 && <div className="empty-chat"><span className="empty-orb">C</span><h2>What would you like to think through?</h2><p>Your messages stay in local conversation storage. Responses use the selected Ollama model on this machine.</p></div>}{messages.map((message) => <article className={`message ${message.role}`} key={message.id}><span className="message-role">{message.role === 'assistant' ? 'CORTEX' : 'YOU'}</span><p>{message.content}</p></article>)}{generating && <div className="thinking"><i /><i /><i /> Thinking locally…</div>}</div>
          <form className="composer" onSubmit={(event) => void sendMessage(event)}><textarea aria-label="Message CORTEX" placeholder={ollama?.running ? 'Ask anything…' : 'Start Ollama and install a model to chat'} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} disabled={!ollama?.running || generating} rows={2} />{generating ? <button type="button" className="stop-button" onClick={stopGeneration}>Stop response</button> : <button type="submit" className="send-button" disabled={!draft.trim() || !ollama?.running}>Send <span>↗</span></button>}</form>
          <p className="chat-footnote">Local inference through Ollama · No prompt is sent to a cloud provider</p>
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
