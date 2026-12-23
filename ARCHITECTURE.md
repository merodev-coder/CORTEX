# Architecture

## Direction

CORTEX will begin as a modular monolith. The local backend owns orchestration, persistence, provider credentials, and agent tool policy. The Electron main process owns native folder selection and the desktop file browser's user grants, keeping filesystem authority outside the renderer. Feature modules depend on stable contracts; adapters implement provider, database, filesystem, audio, and platform details. A composition root wires these pieces together.

```text
Website (separate deliverable)

Electron renderer (React, Canvas)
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

The website and Electron shell now exist as initial foundations. The backend exposes health, task-state, local Ollama status/model/chat endpoints, and persisted conversation routes. Chat streams pass through a narrow preload IPC boundary; the renderer does not contact Ollama directly. Conversation history and selected model are stored in SQLite. The desktop file browser grants access to chosen directories and keeps list, read, write, rename, search, and confirmed delete operations in Electron main. Agent proposals can be saved as local tasks, and approved file drafts create new text files through the workspace service. The Agent view also exposes five fixed, read-only Git inspections behind native approval. Windows dictation fills an editable draft. Broader agent execution and external provider adapters remain future work.

## Boundary rules

- The renderer never receives provider secrets and cannot directly execute shell commands or unrestricted filesystem operations.
- Native folder selection and scoped desktop file operations stay in Electron main; the renderer can address only saved grants and relative paths through validated IPC.
- IPC and HTTP inputs are validated at entry points. Events have explicit schemas and versioning.
- The backend binds only to loopback, requires a user-local bearer token for application routes, and allows only a non-sensitive health check without authentication.
- AI providers implement a capability-aware interface for request, streaming, and cancellation. Ollama/local inference is a first-class mode.
- Tool calls pass through policy checks and workspace grants. Model output is untrusted input.
- SQLite is the source of truth for structured task/conversation state; project files and model assets remain ordinary local files.
- Windows activation and dictation use separate child processes. The packaged desktop owns the lifetime of its local Fastify utility process.

## Task lifecycle

Plans and task transitions are persisted (`pending`, `running`, `completed`, `failed`, `cancelled`) with bounded results, failure codes, and start/finish timestamps. On backend restart, any task left running is marked failed with `interrupted_by_restart`; the system never blindly repeats an operation that may have changed user data. Retries must distinguish safe idempotent operations from operations that need renewed user confirmation.

The first agent-planning path asks the conversation's local provider for a JSON proposal and validates it before showing it to the renderer. A user can save its ordered steps as pending task records. Planning and saving task records do not invoke filesystem or command tools; execution will require a separate permissioned tool registry and user approval flow.

The Agent can draft one workspace-relative text file. The renderer can edit the proposal, but all writes go through Electron main and the existing workspace grant service. Electron main presents a native confirmation; the service rejects traversal and symlinks, records the approved relative path, and creates the file with exclusive `wx` semantics so existing files are not overwritten.

The Agent can request Git status, a diff summary, staged or unstaged tracked diffs, or the latest five commits for a granted workspace. Electron main validates an enum command and a live workspace root, then asks for native confirmation before starting Git with a fixed argument list and no shell. Diff disables external diff and text conversion. Output is bounded and time limited. The result stays in the Agent view until the user explicitly attaches it to a chat message.
