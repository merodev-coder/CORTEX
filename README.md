# CORTEX

**Your AI. Your Environment. Your Rules.**

CORTEX is a local-first AI desktop companion built to help people work with their own projects, files, and tools. It is designed around shortcut activation, voice interaction, and user-controlled permissions.

The project has two deliverables:

- **Desktop application:** an Electron app with a local Node.js and TypeScript backend. Local inference through Ollama is the preferred offline path. Optional external AI providers require user configuration and send prompts to the selected provider.
- **Website:** a separate public landing page for product information, creator details, support, and eventual downloads. It is not required by the desktop app at runtime.

## Project status

CORTEX is in development. No public Windows release is available yet.

## Planned stack

- Node.js, TypeScript, Fastify, SQLite, Drizzle ORM, and Zod for the local backend
- Electron and React for the desktop application
- React and Liquid Glass components for the website and desktop interface
- GSAP, Canvas and local Inter fonts for the website
- Vitest for unit and integration tests

## Engineering priorities

- Local storage and offline-capable workflows
- Explicit workspace permissions and safe file operations
- Controlled command execution with confirmation for sensitive actions
- Provider adapters that make external AI optional
- Persistent, recoverable agent task state
- Narrow, validated boundaries between the renderer, Electron, and backend

## Development

The website, desktop shell, and backend foundation are in place. The backend includes an optional local Ollama adapter and API routes. The Agent currently supports reviewed plans, create-only workspace file drafts, and approved read-only Git inspections; broader agent execution and external providers remain under development. Start the local development stack with `npm run dev` after installing dependencies. See [DEVELOPMENT.md](DEVELOPMENT.md) for the workflow and prerequisites.

### Website

Use Node 22.18+ and run `npm run dev:website`. For production, run `npm run build:website` then `npm start -w @cortex/website` (loopback port 4173). The website server handles `GET /api/windows` independently of the desktop backend. On a download request it checks the latest public GitHub release for a CORTEX Windows asset and caches the result for five minutes. Before a release exists, visitors get setup instructions. The listening animation is a visual demonstration with no microphone access.

### Local LLaMA chat

1. Install Ollama from [ollama.com/download](https://ollama.com/download) and start it.
2. In a terminal, run `ollama pull llama3.2:3b` (or another model supported by your hardware). CORTEX never downloads a model automatically.
3. Run `npm install`, then `npm run dev` from this repository.
4. Choose **Chat**, select an installed model, and start a conversation. Conversations are stored in local SQLite and are restored when the app reopens.

The Ollama model status and streaming conversation flow are implemented. The live Ollama workflow could not be exercised in this environment because Ollama is not installed here; automated tests cover the local provider stream and conversation persistence with a deterministic provider fixture.

### Windows desktop

With CORTEX open or minimized, double-tap **Left Alt** to focus chat. Settings lets you switch to a mouse side button, a keyboard combination or no trigger. The Alt and mouse triggers still reach the foreground application. A registered keyboard shortcut can override an application shortcut.

Choose **Dictate** to capture one phrase using an installed Windows speech recognizer. Keep the window focused. Review the transcript and press **Send** when ready. Recognition requires a compatible Windows language pack and microphone access. Recording stops on cancellation, loss of focus or after 30 seconds.

Run `CORTEX-Setup-<version>-x64.exe` on Windows 10 or 11 x64. Setup installs for your account under `%LOCALAPPDATA%\Programs\CORTEX`, creates a Start menu entry and offers a desktop shortcut. Close CORTEX before upgrading. Use Windows Settings → Apps to uninstall. Your local conversations, tasks and settings remain on disk. The development installer is unsigned.

To build from source on Windows x64, install Node 22.18+ and .NET Framework 4.8, then run `npm ci` and `npm run package:windows`. Each build writes the installer, its SHA-256 checksum and a portable ZIP to a new folder under `release/windows-*`. For portable use, extract the entire ZIP and run `CORTEX.exe`. Both packages start the backend on loopback port 4317. Ollama, models and Git are separate installations.

### Scoped local files

Open **Files** in the desktop app and choose a folder to grant CORTEX access. The file browser can list and search that folder, open and save text files up to 2 MiB, create files and folders, rename items, and delete files or folders after a native confirmation. Remove the grant at any time to revoke access. Symlinks and binary files are not opened. The model receives file text only when you explicitly attach the open file to a chat message.

From the file editor, **Ask CORTEX** attaches the open text as reference context to your next chat message. One attachment of up to 12,000 characters is allowed per message. Attachment text is saved with the conversation and sent to the selected local Ollama model; it is not read from other files automatically.

### Task planning and persistence

In a conversation, choose **Plan steps** to ask its selected local Ollama model for a structured plan based on the latest user message and recent chat context. Cancel a plan or file draft while the local model is working. Edit a plan title and steps, reorder them, or add and remove steps before choosing **Track these steps** to save the ordered steps to the **Tasks** page. Saving creates local task records only; it does not execute commands or change files. Plans are limited to 12 steps and must pass schema validation before they appear, then length and step-count checks before saving.

The **Agent** view can also draft one text file from your latest message. Review and edit its relative path and contents, choose a previously granted workspace, and select **Create file**. A native confirmation appears before the file is written. CORTEX creates only a new file; it will not overwrite an existing item or run generated content. Agent also offers five read-only Git inspections: status, diff summary, staged and unstaged tracked-file diffs, and the latest five commits. Each run needs a native confirmation, uses fixed arguments without a shell, and has a 12-second timeout and bounded output. To give an inspection to the model, choose **Attach result to Chat** and then send the message yourself.

The **Tasks** page also lets you create and manually track tasks with state transitions, timestamps, optional completion results, and failure codes. Tasks created from a conversation link back to it. If the backend closes while a task is running, startup recovery marks it failed as interrupted rather than repeating an action automatically. Conversation streams are limited to one active generation per conversation.

## Documentation

- [Project brief](PROJECT_BRIEF.md)
- [Architecture](ARCHITECTURE.md)
- [Development](DEVELOPMENT.md)
- [Security](SECURITY.md)
- [Design rules](DESIGN_RULES.md)
- [Agent instructions](AGENTS.md)

## License

License terms have not been selected yet.
