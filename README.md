# Pixel

**A Windows desktop companion for developers, built with TypeScript, Electron and Fastify.**

Ask Pixel to create a Node.js project, open it in VS Code, or change a line and undo the edit. A local command router handles supported actions. For a request like “Improve this code”, a configured model proposes the text and Pixel decides where it can be written.

![Pixel’s Files view showing index.js in a generated Node.js project](desktop-preview.png)

[Windows releases](https://github.com/merodev-coder/PIXEL/releases/latest) · [Setup and examples](GUIDE.md) · [Architecture](ARCHITECTURE.md) · [Security](SECURITY.md)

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

## Run it locally

| Command | Result |
| --- | --- |
| `npm run dev` | Start the backend and desktop app on Windows |
| `npm run dev:website` | Run the website separately |
| `npm run verify` | Type-check all three apps and run backend tests, desktop tests and the offline demo |
| `npm run package:windows` | Build the standard Windows x64 installer and portable archive on Windows |

The workspace names still use the internal `@cortex` prefix. The app ships as Pixel.

## What to try in the developer preview

Choose a disposable workspace in **Files**. Type these requests in order.

1. “Create a Node.js project named Orbit.”
2. “Open that folder in VS Code.”
3. “Change Hello to Welcome in index.js.”
4. “Undo my last edit.”

For a file you opened yourself, follow the [VS Code connection steps](GUIDE.md#continue-a-task-across-commands). AI edits require a local Ollama model or an explicitly configured OpenAI-compatible provider. External providers receive submitted prompts and any file contents approved for sharing.

## Scope

Pixel is a personal project in preview. The public installer and the private [Pixel Developer build](GUIDE.md#pixel-developer) have different features. The developer build includes English Whisper dictation. The Windows installers are unsigned.

Voice commands cover specific actions. Windows button interaction depends on accessibility support. AI edits operate on saved text files up to 14,000 bytes, and undo covers the last successful edit in the current session. Review generated code before running it.
