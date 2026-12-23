import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import './style.css';

declare global {
  interface Window {
    cortex: {
      backendHealth: () => Promise<{ status: 'online'; payload: unknown } | { status: 'offline' }>;
      openProject: () => Promise<void>;
    };
  }
}

function App() {
  const [backend, setBackend] = useState<'checking' | 'online' | 'offline'>('checking');
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const result = await window.cortex.backendHealth();
      if (alive) setBackend(result.status);
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  return (
    <div className="desktop-shell">
      <aside className="sidebar">
        <a className="brand" href="#home"><span className="mark">C</span><span>CORTEX</span></a>
        <nav aria-label="Application sections">
          <a className="active" href="#home"><span>◌</span> Overview</a>
          <a href="#projects"><span>▱</span> Projects</a>
          <a href="#agent"><span>⠿</span> Agent</a>
          <a href="#files"><span>▤</span> Files</a>
          <a href="#settings"><span>⚙</span> Settings</a>
        </nav>
        <div className="backend-card"><i className={backend} /><div><b>Local backend</b><small>{backend === 'online' ? 'Connected' : backend === 'checking' ? 'Checking…' : 'Start with npm run dev:backend'}</small></div></div>
      </aside>
      <main className="dashboard" id="home">
        <header className="windowbar"><span>Personal workspace</span><div className="window-actions"><span className="privacy"><i /> Local-first runtime</span><GlassButton size="sm" material="tinted" className="bg-[#723CD6] text-white" onClick={() => void window.cortex.openProject()}>Project ↗</GlassButton></div></header>
        <section className="welcome">
          <div className="welcome-copy"><p className="eyebrow">YOUR WORKSPACE · READY WHEN YOU ARE</p><h1>Make room for<br /><em>what’s next.</em></h1><p className="lead">CORTEX is taking shape as a private companion for your projects and ideas.</p><div className="status-pill"><i className={backend} /> {backend === 'online' ? 'Backend connected' : 'Backend foundation · ' + backend}</div></div>
          <div className="mascot-stage" aria-label="CORTEX companion concept"><div className="halo" /><div className="mascot"><div className="antenna" /><div className="head"><div className="visor"><span /><span /></div><div className="ear" /></div><div className="neck" /><div className="body"><b>C</b></div></div><span className="stage-label">COMPANION SYSTEM · PREVIEW</span></div>
        </section>
        <section className="workspace-section" id="projects"><div className="section-head"><div><p className="eyebrow">THE FOUNDATION</p><h2>Your workspace, thoughtfully built.</h2></div><span className="section-meta">MILESTONE 01 / 13</span></div><div className="feature-row">
          <article className="feature"><span className="feature-number">01</span><div className="feature-icon">⌘</div><h3>Local backend</h3><p>Fastify runs on loopback. SQLite stores structured project data on this machine.</p><span className="feature-state">{backend === 'online' ? 'RUNNING' : 'FOUNDATION'}</span></article>
          <article className="feature"><span className="feature-number">02</span><div className="feature-icon">◈</div><h3>Permissioned workspaces</h3><p>Workspace path grants and traversal checks form the base for controlled file tools.</p><span className="feature-state">IN DEVELOPMENT</span></article>
          <article className="feature"><span className="feature-number">03</span><div className="feature-icon">⌁</div><h3>Offline-capable AI</h3><p>Local inference is the planned default. Provider connections will remain user-controlled.</p><span className="feature-state">PLANNED</span></article>
        </div></section>
        <footer><span>YOUR AI. YOUR ENVIRONMENT. YOUR RULES.</span><span>Desktop foundation preview</span></footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
