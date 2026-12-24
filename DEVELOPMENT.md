# Development

## Foundation milestone

The current foundation includes a Fastify health endpoint, local SQLite/Drizzle migrations, task-state endpoints, a loopback-only Ollama adapter with NDJSON streaming, persisted conversations/messages, a workspace path grant service, a React landing page, and an Electron security shell. The desktop app also provides a scoped file browser: choose a folder, then list, read, edit, create, rename, search, or confirm deletion of items inside that grant. Deletion events are recorded in the app's local data directory. This desktop file browser does not grant the AI model file access or execute model-generated tools. The default local model is `llama3.2:3b`; override it with `OLLAMA_DEFAULT_MODEL`. To use the Ollama routes, run Ollama locally and set `OLLAMA_BASE_URL` only to its loopback HTTP address; the backend rejects remote hosts in offline mode. No model is downloaded by CORTEX.

The desktop Tasks page provides manual task tracking and can link tasks to a conversation. From a conversation, **Plan steps** asks the current local model for a JSON plan; the backend validates the title, summary, and 1–12 ordered steps. The user can cancel planning or file drafting, edit the plan title and ordered step list, then **Track these steps** inserts the reviewed steps as pending task records in one SQLite statement after renderer-side validation. Agent cancellation aborts the renderer-to-backend request and is also triggered when the desktop window closes. The Agent view can draft a single file from the latest conversation message. Its path and contents are validated and editable; Electron main requires native approval and uses create-only file semantics. Saving a task plan does not execute its steps, and creating an approved file proposal does not run the file's contents. Agent also offers read-only Git status, diff summary, staged and unstaged tracked diffs, and recent commit inspections with native confirmation, fixed arguments, no shell, bounded output, and a timeout. Inspection results reach a model only after the user attaches them to a chat message.

The installed app waits for its utility process to announce the OS-assigned loopback port and a fresh token over private IPC. The token stays in memory for the session. In development the backend API binds to `127.0.0.1` and requires a random bearer token stored in the operating system's user-local CORTEX data directory. Electron main reads the token for backend requests; it is not exposed to renderer code. The health endpoint remains available without the token so the desktop can report backend availability.

## Prerequisites

Planned tools include a supported Node.js LTS release, npm, Git, and Windows build tools required by native dependencies. Ollama is optional and only needed to exercise local model integration. Exact versions and setup commands will be recorded once the workspace is initialized.

## Quality gates

Run `npm run typecheck`, `npm run typecheck:website`, `npm run typecheck:desktop`, `npm test`, `npm run build:backend`, `npm run build:website`, and `npm run build:desktop` for a full local check. Never describe a feature as working without checking it.

## Git workflow

Commit coherent completed units using conventional commit messages, for example `docs: establish project architecture` or `feat(backend): add health endpoint`. Do not create commits for work that is incomplete or unverified. Keep secrets, local databases, generated builds, and credentials out of Git.

## UI system

Use the official Liquid Glass documentation and supported shadcn installation flow when frontend work begins. Preserve upstream files in `components/liquid-glass/` unchanged and compose them through documented props. Frontend tasks must include the mandatory rules in `DESIGN_RULES.md`.
