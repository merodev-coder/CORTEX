# Pixel

**A local-first Windows assistant for developers** · Personal project · Windows x64 · Preview 0.4.0

Repository: https://github.com/merodev-coder/PIXEL

**Focus** — Backend engineering, API design, durable state, desktop integration and controlled AI actions.

**Stack** — Node.js, TypeScript, Fastify, SQLite via libSQL, Drizzle ORM, Zod, Electron, React, C# Windows helpers, Whisper.cpp, Ollama, OpenAI-compatible APIs, Vite, Vitest, Node test runner, Inno Setup, GitHub Actions and Cloudflare Workers static assets.

Ask Pixel to create a Node.js project, open it in VS Code, or change a line and undo the edit. A local command router handles supported actions. For a request like “Improve this code”, a configured model proposes the text and Pixel decides where it can be written.

![Pixel’s Files view showing index.js in a generated Node.js project](desktop-preview.png)

[Windows releases](https://github.com/merodev-coder/PIXEL/releases/latest) · [Setup and examples](GUIDE.md) · [Architecture](ARCHITECTURE.md) · [Security](SECURITY.md)

## Project summary for a CV or portfolio

I built Pixel to let a user turn short voice or text requests into actions on a Windows PC while keeping file access under local control. The main engineering problem was deciding which actions could run deterministically, which required a language model, and how to avoid overwriting work when the model took time to reply.

- Built a local Fastify API with bearer authentication, schema validation, streaming conversations, task lifecycle rules and SQLite persistence. Added startup recovery to mark interrupted tasks failed without replaying side effects.
- Implemented scoped file operations in Electron main, including path checks, protected folders, exclusive file creation, conflict detection and single-step undo.
- Integrated offline English transcription, optional local or external chat providers, Windows app discovery and a VS Code extension for saved-file edits. The language model supplies text while the host selects the target and applies policy.
- Automated verification with 14 backend tests and 23 desktop tests for this release, a reproducible offline demo and Windows installer checks in GitHub Actions.

**Short CV version**

> Developed a TypeScript and Fastify desktop assistant with authenticated local APIs, SQLite task recovery, voice commands and permission-scoped file editing. Added 37 automated tests covering backend behavior and desktop workflows, including edit conflicts and signed update verification.

These are engineering and test results. No production usage, latency or accuracy metrics have been collected.

## Install and try Pixel

Download [Pixel for Windows x64](https://github.com/merodev-coder/PIXEL/releases/latest/download/Pixel-Setup-x64.exe). The installer has no Windows publisher certificate. On first run choose a specific workspace for a narrow grant. Personal folder access is optional and can enable unprompted changes. Protect additional paths in Settings. Click the companion or use the configured shortcut. English speech is transcribed locally and the companion can submit after a pause. Escape cancels.

| User request | What happens | Requirements |
| --- | --- | --- |
| “Create a Node.js project named Orbit” | Creates a starter with source, test, package manifest and README | Writable workspace |
| “Open that folder in VS Code” | Resolves the recent project and passes its path to Code.exe | Standard VS Code installation |
| “Change Hello to Welcome in index.js” | Replaces one exact match after checking the saved file | Granted project |
| “Undo my last edit” | Restores the prior bytes if the file remains unchanged | Same session |
| “Open Brave”, then “Search up YouTube.com” | Remembers the browser and opens the site | Brave and internet access |
| “List buttons in Calculator” | Lists accessible buttons in one visible matching window | Windows UI Automation |
| “Improve this code” | Checks the active saved file and asks a model for replacement text | Editor Link, supported file and connected model |

Pixel can also create Python starters, rename files and folders, search granted directories, draft task plans, run approved read-only Git inspections and draw preset shapes on a fresh Paint canvas. Its website is an independent animated product page with a cached offline view and a link to the latest release.

## Try the backend offline

From the repository root, use Node.js 22.18+ and npm. After installation the demo runs offline without Electron, Ollama or API credentials.

```sh
npm ci
npm run demo
```

The [walkthrough](demo.mts) calls the actual workspace service and Fastify routes, using a temporary folder and a fresh SQLite database. It exits with an error if an assertion fails.

1. Create a four-file Node.js starter. Edit its greeting and verify that undo restores the original bytes.
2. Protect the file and verify that further reads fail.
3. Send an unauthenticated request and attempt an invalid task transition. Check for HTTP 401 and 409.
4. Close the database while a task is running. Reopen it, run recovery twice and verify the task is marked interrupted exactly once.

## How a request moves through Pixel

| Layer | Responsibility | Source |
| --- | --- | --- |
| Desktop | React chat, voice input and a draggable pixel character | [Companion](apps/desktop/src/renderer/src/Friend.tsx) |
| Electron main | Classify requests, validate arguments, remember recent targets and request approvals | [Action handler](apps/desktop/src/main/actions.ts) |
| Workspace | Check folder grants and exclusions, detect stale edits and support undo | [File service](apps/desktop/src/main/workspaces.ts) |
| Backend | Authenticate local requests, stream model output and store conversations and tasks | [Fastify](apps/backend/src/app.ts) · [Task service](apps/backend/src/tasks/task-service.ts) |
| Website | Present the product and link to Windows releases independently of the desktop runtime | [Website](apps/website) |

## Backend design and trade-offs

The packaged app starts Fastify as a child utility process on a dynamically assigned loopback port. The backend sends the port and a random session token to Electron main over the parent channel. A React window calls a small preload API. Electron main validates the request and attaches the token to backend calls. Desktop-only actions such as a literal edit can finish without contacting a model or starting a conversation.

| API | Behavior |
| --- | --- |
| `GET /health` | Public process health only |
| `POST /tasks`, `GET /tasks`, `PATCH /tasks/:id/state` | Create, list and transition persistent tasks |
| `POST /tasks/batch`, `POST /tasks/:id/draft` | Save a plan and request individual drafts |
| `POST /conversations`, `GET /conversations/:id` | Create conversations and load history |
| `POST /conversations/:id/messages/stream` | Stream a reply, with cancellation and one active generation per conversation |
| `POST /conversations/:id/plan`, `POST /conversations/:id/file-proposal` | Validate structured proposals before review |
| `POST /providers/connection`, `GET /providers/ollama/status` | Connect or disconnect a provider and inspect availability |

Drizzle migrations initialize the SQLite database on disk. Tasks begin pending. A valid transition moves a task to running before completion. An unauthorized API call returns HTTP 401. A conflicting state transition returns 409. At startup, a task left running becomes failed with the error code `interrupted_by_restart`. The user can decide whether it is safe to retry.

SQLite keeps deployment simple for one user. Task records and conversations survive restart. Browser context and single-step undo live only in memory. An AI edit compares the saved file against a snapshot before replacing it with a temporary file. This catches common edit conflicts but leaves a short race before the final rename.

## Privacy and security

- Local commands, English transcription and workspace management work without a cloud account. Offline chat needs Ollama and a downloaded language model. Browser searches, downloads and update checks use the network.
- External AI is opt-in. Pixel sends prompts, selected context and approved file contents to that provider. Keys stay in session memory. Remote compatible endpoints require HTTPS and reject redirects.
- Electron uses a sandboxed renderer with context isolation and no Node integration. The main process checks permissions. Windows helpers run specific actions. Generated source code is never automatically executed.
- Pixel rejects traversal, linked paths and common credential filenames in workspace tools. Explicit exclusions take precedence over grants. This cannot isolate other Windows processes. Local chat data is stored on disk without app-level encryption.
- In-app updates check a signed installer name and digest, verify the downloaded bytes and recheck before launching. This signature is separate from Windows Authenticode.

## Run it locally

| Command | Result |
| --- | --- |
| `npm run dev` | Start the backend and desktop app on Windows |
| `npm run dev:website` | Run the website separately |
| `npm run verify` | Type-check all three apps and run backend tests, desktop tests and the offline demo |
| `npm run package:windows` | Build the standard Windows x64 installer and portable archive on Windows |

The workspace names still use the internal `@cortex` prefix. The app ships as Pixel.

## Two-minute interview demo

Choose a disposable workspace in **Files**. Type these requests in order.

1. “Create a Node.js project named Orbit.”
2. “Open that folder in VS Code.”
3. “Change Hello to Welcome in index.js.”
4. “Undo my last edit.”

For a file you opened yourself, follow the [VS Code connection steps](GUIDE.md#continue-a-task-across-commands). AI edits require a local Ollama model or an explicitly configured OpenAI-compatible provider. External providers receive submitted prompts and any file contents approved for sharing.

## Scope

The standard installer supports in-place updates through Settings. The optional Pixel Developer build has a separate profile and skips public updates. Both builds include English Whisper dictation. Packaging downloads pinned speech assets on the first build. GitHub Actions runs CI and produces Windows binaries. Cloudflare hosts the independent website. The app needs no hosted Pixel backend.

Voice commands cover specific actions. Windows button interaction depends on accessibility support. AI edits operate on saved text files up to 14,000 bytes, and undo covers the last successful edit in the current session. Review generated code before running it.

## Verification and limitations

The test suite exercises local API contracts, provider handling, project templates, workspace exclusions, editor state checks, undo, browser routing, download resumption and update signatures. The packaged workflow was checked with recorded English speech, temporary folders and simulated provider responses. A separate VS Code session verified active-file metadata. These checks do not measure a live model’s output quality or microphone accuracy.

Current limitations include command phrasing, English-only bundled dictation, one-step undo and saved-file editing. A generated edit can be incorrect even if it passes structural checks. Future improvements include patch previews, additional speech languages and broader end-to-end coverage with live providers.
