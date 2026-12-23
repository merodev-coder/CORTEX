# Architecture

## Direction

CORTEX will begin as a modular monolith. A local backend owns orchestration, persistence, provider credentials, workspace authorization, and tool execution. Feature modules depend on stable contracts; adapters implement provider, database, filesystem, audio, and platform details. A composition root wires these pieces together.

```text
Website (separate deliverable)

Electron renderer (React, Three.js)
          │ narrow, validated IPC
Electron main / preload
          │ authenticated loopback API or managed process boundary
Local Fastify backend
          ├── application modules and domain policies
          ├── provider and voice adapters
          ├── permissioned filesystem and terminal tools
          └── SQLite / Drizzle and local assets
```

## Planned repository shape

```text
apps/
  website/       # Public landing page; no desktop runtime responsibilities
  desktop/       # Electron main/preload and React renderer
  backend/       # Fastify entry point and composition root
packages/
  contracts/     # Zod validated API, IPC, and event contracts
  core/          # Domain types, policies, and structured errors
  modules/       # Providers, conversations, tasks, tools, workspaces, voice
  adapters/      # SQLite, AI providers, audio, platform integrations
  ui/            # Shared design tokens and supported UI composition
assets/
  blender/       # Project-owned character scripts and source assets
```

This is a target structure, not a claim that these applications or modules already exist.

The website and Electron shell now exist as initial foundations. The backend exposes health, task-state, local Ollama status/model/chat endpoints, and persisted conversation routes. Chat streams pass through a narrow preload IPC boundary; the renderer does not contact Ollama directly. Conversation history and selected model are stored in SQLite. External provider adapters, speech, file operations, and full agent execution are still future work.

## Boundary rules

- The renderer never receives provider secrets and cannot directly execute shell commands or unrestricted filesystem operations.
- IPC and HTTP inputs are validated at entry points. Events have explicit schemas and versioning.
- The backend binds only to loopback when HTTP is needed; desktop access is authenticated and narrowly scoped.
- AI providers implement a capability-aware interface for request, streaming, and cancellation. Ollama/local inference is a first-class mode.
- Tool calls pass through policy checks and workspace grants. Model output is untrusted input.
- SQLite is the source of truth for structured task/conversation state; project files and model assets remain ordinary local files.
- The 3D companion consumes status and interaction contracts. Its movement lifecycle is separate from agent task lifecycle.

## Task lifecycle

Plans and task transitions are persisted (`pending`, `running`, `completed`, `failed`, `cancelled`). Retries must distinguish safe idempotent operations from operations that need renewed user confirmation. Startup recovery must not blindly repeat destructive work.
