import React from 'react';
import { createRoot } from 'react-dom/client';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import './index.css';

function CompanionMark() {
  return (
    <svg className="companion" viewBox="0 0 520 520" role="img" aria-label="CORTEX companion concept illustration">
      <defs>
        <linearGradient id="shell" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#FCFFFF" />
          <stop offset=".45" stopColor="#b99af2" />
          <stop offset="1" stopColor="#723CD6" />
        </linearGradient>
        <radialGradient id="halo"><stop stopColor="#723CD6" stopOpacity=".65" /><stop offset="1" stopColor="#723CD6" stopOpacity="0" /></radialGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="8" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <circle cx="266" cy="252" r="230" fill="url(#halo)" />
      <path d="M96 152 260 57l168 96-4 204-163 94L95 356Z" fill="#20132f" stroke="#723CD6" strokeWidth="3" opacity=".8" />
      <path d="m117 158 143-82 145 82-3 174-142 82-144-82Z" fill="#29173e" stroke="#a66aff" strokeWidth="2" />
      <path d="M180 246c0-70 33-118 82-118s83 48 83 118v40c0 42-34 69-83 69s-82-27-82-69Z" fill="url(#shell)" />
      <path d="M192 229c0-49 25-84 69-84s72 35 72 84v25c-34 25-110 25-141 0Z" fill="#130b20" stroke="#dfc9ff" strokeWidth="3" />
      <g fill="none" stroke="#FCFFFF" strokeLinecap="round" strokeWidth="8" filter="url(#glow)"><path d="M218 220q17-19 34 0" /><path d="M277 220q17-19 34 0" /></g>
      <path d="M193 290q69 20 138 0" fill="none" stroke="#723CD6" strokeWidth="5" />
      <circle cx="353" cy="252" r="38" fill="#251239" stroke="#4b287c" strokeWidth="8" />
      <circle cx="353" cy="252" r="22" fill="none" stroke="#EDB158" strokeWidth="5" filter="url(#glow)" />
      <path d="M162 338q98-55 196 0l44 113H116Z" fill="#20132f" stroke="#8a53e5" strokeWidth="3" />
      <path d="m237 370 24-17 24 17-2 27-22 14-22-14Z" fill="#723CD6" />
      <path d="M249 379h14m-14 8h14" stroke="#FCFFFF" strokeWidth="3" strokeLinecap="round" />
      <path d="M147 451h232" stroke="#EDB158" strokeWidth="3" opacity=".7" />
    </svg>
  );
}

function App() {
  return (
    <main>
      <header className="topbar wrap">
        <a className="brand" href="#home" aria-label="CORTEX home"><span className="brand-mark">C</span><span>CORTEX</span></a>
        <nav aria-label="Main navigation"><a href="#principles">Principles</a><a href="#capabilities">Capabilities</a><a href="#about">About</a></nav>
        <GlassButton asChild size="md" material="tinted" className="bg-[#723CD6] text-white">
          <a className="nav-cta" href="https://github.com/merodev-coder/CORTEX" target="_blank" rel="noreferrer">View on GitHub <span aria-hidden="true">↗</span></a>
        </GlassButton>
      </header>

      <section className="hero wrap" id="home">
        <div className="hero-copy">
          <p className="eyebrow"><span className="pulse" /> Local-first intelligence</p>
          <h1>Your AI.<br /><em>Your Environment.</em><br />Your Rules.</h1>
          <p className="lead">A voice-first desktop companion built to help you create, explore, and get meaningful work done on your own terms.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="https://github.com/merodev-coder/CORTEX" target="_blank" rel="noreferrer">Explore the project <span aria-hidden="true">↗</span></a>
            <a className="button button-quiet" href="#principles">How it works <span aria-hidden="true">↓</span></a>
          </div>
          <p className="release-note">Desktop app in active development · No installer published yet</p>
        </div>
        <div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><CompanionMark /><div className="art-caption"><span className="caption-dot" /> CORTEX COMPANION <span>DESIGN STUDY 01</span></div></div>
      </section>

      <section className="principles section wrap" id="principles">
        <div className="section-heading"><p className="eyebrow">Built around your boundaries</p><h2>Intelligence that stays <em>in your hands.</em></h2><p>Private by default. Useful by design. CORTEX is being built as a tool you can understand and control.</p></div>
        <div className="principle-grid">
          <article className="principle"><span className="index">01</span><h3>Local by choice</h3><p>Use local models and keep conversations and project data on your machine. No mandatory account or cloud backend.</p></article>
          <article className="principle"><span className="index">02</span><h3>Permissions with purpose</h3><p>Give access to selected workspaces. File and command actions are designed to pass through explicit tools and policies.</p></article>
          <article className="principle"><span className="index">03</span><h3>Your provider, your call</h3><p>Local inference is the offline path. External AI providers are optional and will clearly disclose when prompts leave your device.</p></article>
        </div>
      </section>

      <section className="capabilities section wrap" id="capabilities">
        <div className="capability-intro"><p className="eyebrow">A companion for real work</p><h2>From a spoken thought<br />to a <em>clear next step.</em></h2><p>CORTEX is being shaped around natural voice interaction, practical tools, and a small companion that makes the system feel present without getting in the way.</p></div>
        <div className="capability-list">
          <div><span>01</span><p><b>Speak naturally</b><small>Voice-first conversations, interruption-aware playback, and local speech options where practical.</small></p><span className="arrow">↗</span></div>
          <div><span>02</span><p><b>Work with your projects</b><small>Workspace-scoped file tools and task plans with progress you can follow.</small></p><span className="arrow">↗</span></div>
          <div><span>03</span><p><b>Make it yours</b><small>Bring a GLB or glTF companion model and let its movement live independently from agent tasks.</small></p><span className="arrow">↗</span></div>
        </div>
      </section>

      <section className="status-band wrap"><span className="status-orb" /><div><p className="eyebrow">The work is underway</p><h2>Built carefully, one milestone at a time.</h2></div><a className="button button-outline" href="https://github.com/merodev-coder/CORTEX" target="_blank" rel="noreferrer">Follow development <span aria-hidden="true">↗</span></a></section>

      <section className="about section wrap" id="about"><p className="eyebrow">About CORTEX</p><blockquote>“Your AI. Your Environment. Your Rules.”</blockquote><p>CORTEX is an independent portfolio project focused on thoughtful backend engineering, privacy boundaries, and a desktop experience that makes local AI practical.</p><span className="quote-mark">—</span></section>

      <footer className="footer wrap"><a className="brand" href="#home"><span className="brand-mark">C</span><span>CORTEX</span></a><span>Local-first by design. In active development.</span><a href="https://github.com/merodev-coder/CORTEX" target="_blank" rel="noreferrer">GitHub ↗</a></footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
