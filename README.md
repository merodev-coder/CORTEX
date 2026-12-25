# Pixel

**A pixel companion for Windows**

![Pixel website](apps/website/public/pixel.png)

Pixel is a local-first AI desktop companion built to help people work with their own projects, files, and tools. It is designed around shortcut activation, voice interaction, and user-controlled permissions.

The project has two deliverables:

- **Desktop application:** an Electron app with a local Node.js and TypeScript backend. Local inference through Ollama is the preferred offline path. Optional external AI providers require user configuration and send prompts to the selected provider.
- **Website:** a separate public landing page for product information, creator details, support, and eventual downloads. It is not required by the desktop app at runtime.

## Project status

Download the [Windows x64 preview](https://github.com/merodev-coder/PIXEL/releases/latest). This build is unsigned and Windows may block installation. The installer includes the local backend. Ollama and model files are separate.

After setup, local chat, task storage and workspace tools can run without Wi-Fi or an API key. The desktop backend listens only on this PC. The website is a separate download page and never needs access to desktop data.

## Desktop setup for 0.3.3

Pixel walks along the bottom of the current monitor and occasionally does a backflip. Drag and release to drop him, or flick to throw. He bounces off screen edges and lands above the taskbar. Windows reduced motion keeps him stationary and skips the bounce.

The public release uses Windows speech recognition. For Pixel Developer, see the private preview section below. Pixel sends text to the selected chat model after submission. Use **Finish dictation** in chat to keep the transcript, edit it and press Enter. Windows needs a speech language, a default microphone and microphone access for desktop apps.

In chat or beside the character, try “Create a folder called Demo and create a file named notes.txt inside it”. Pixel uses the selected workspace or opens the folder picker. Simple commands create empty files locally. Source code and more complex requests may require a model and confirmation.

If an earlier updater fails, close Pixel and run the current Windows installer over the existing installation. Starting with 0.3.2, downloads display progress and retry interrupted transfers. A slow transfer can continue while data arrives.

1. Open Pixel and minimize the main window. Drag the character to reposition it. Click it or double-tap left Alt to listen. Edit the transcript beside Pixel, press Enter to send or Escape to cancel.
2. In Settings, use a local Ollama model or enter an OpenAI-compatible base URL, model ID and optional API key. External chat sends your prompts and included context to that provider. Reconnect after restarting Pixel. The key stays in memory for the session.
3. In Files, choose a project folder. In Settings → File access, protect individual files or entire folders. Exclusions override workspace grants. Earlier conversations and attachments remain in history.
4. Optionally enable quick creation for a workspace. Try “Create a Launch folder with tasks.txt and budget.csv” in the character panel. This simple command works without a model and creates empty files. Use a model to generate content. Source code requires confirmation and never runs automatically.

## Windows updates

Starting with the published 0.3.0 installer, Pixel checks GitHub Releases at launch, on reconnect and every six hours. Settings also has **Check for updates**. GitHub receives normal network request metadata. Checks send no prompts, files or provider keys. Offline work remains available.

Save edits and choose **Update now**. Pixel verifies the download, installs in place and restarts. If you switch apps during the download, return to Pixel and choose **Restart to update**. Reconnect session-only providers after restarting. Portable users should download the new ZIP. Older installations need one manual upgrade to the published 0.3.0 build.

### Publishing a Windows update

Bump the desktop version and lockfile. Run the Windows release draft workflow against the successful main build. Download the draft installer and verify its SHA-256 against the tested Windows artifact. On the signing machine, run `node apps/desktop/sign-update.mjs <installer-path> <verified-sha256>` and attach the resulting `.exe.sig` file to the draft before publishing. Keep an encrypted backup of the ignored `.pixel-keys/update.pem` outside the repository. Never replace that key during routine builds. The Ed25519 signature protects updates and is separate from Windows Authenticode.

## Stack

- Node.js, TypeScript, Fastify, SQLite, Drizzle ORM, and Zod for the local backend
- Electron and React for the desktop application
- React and Liquid Glass components for the website and desktop interface
- Canvas, Pixelify Sans and local Inter fonts for the website
- Vitest for unit and integration tests

## Engineering priorities

- Local storage and offline-capable workflows
- Explicit workspace permissions and safe file operations
- Controlled command execution with confirmation for sensitive actions
- Provider adapters that make external AI optional
- Persistent, recoverable agent task state
- Narrow, validated boundaries between the renderer, Electron, and backend

## Development

The website, desktop shell, and backend foundation are in place. The backend includes an optional local Ollama adapter and API routes. The Agent supports reviewed plans, sequential local drafts, create-only workspace file proposals and approved read-only Git inspections. Choose **Draft all steps** after reviewing a plan. Each step uses the previous draft as context and saves its text on the task board. Stop drafting to leave later steps pending. Drafts cannot run commands, change files or publish content. Start the local development stack with `npm run dev` after installing dependencies. See [DEVELOPMENT.md](DEVELOPMENT.md) for the workflow and prerequisites.

### Website

Use Node 22.18+ and run `npm run dev:website`. For production, run `npm run build:website` then `npm start -w @cortex/website` (loopback port 4173). The website server handles `GET /api/windows` independently of the desktop backend. The download button links directly to the latest GitHub release’s Pixel-Setup-x64.exe asset, so it also works when the API is unavailable. The Windows release workflow copies the verified versioned installer to that stable filename. Publish both installers with identical hashes. The listening animation is a visual demonstration with no microphone access. A short scroll follows Pixel across five bridges. Click the mailbox on the Files hill to read a letter. With reduced motion enabled, the landscape switches directly between stops. The website uses a [transparent sprite sheet](apps/visuals/pixel/pixel.png) and [animation timings](apps/visuals/pixel/pixel.json). The sheet contains four columns and eight rows of 24 × 24 pixel cells. Frame numbers start at zero, run left to right and use the bottom of the feet at (12, 22) as the anchor. Deploy under Privacy saves a verified offline copy of the website in this browser. Downloads still require a network connection. The site respects reduced motion and stops rendering while hidden.

For static hosting, run `npm ci` and `npm run build:website` from the repository root with Node 22.18+ and publish the contents of `apps/website/dist` at the domain root. The download dialog can look up the installer directly on GitHub when the local API route returns a 404 or HTML. Allow connections to https://api.github.com in the host's content security policy. For a Node host, use the same build and start with `npm start -w @cortex/website`. Set `HOST=0.0.0.0` and the assigned `PORT` for a container behind a public HTTPS proxy. Keep the desktop backend private.

### Local LLaMA chat

1. Install Ollama from [ollama.com/download](https://ollama.com/download) and start it.
2. In a terminal, run `ollama pull llama3.2:3b` (or another model supported by your hardware). Pixel never downloads a model automatically.
3. Run `npm install`, then `npm run dev` from this repository.
4. Choose **Chat**, select an installed model, and start a conversation. Conversations are stored in local SQLite and are restored when the app reopens.

The Ollama model status and streaming conversation flow are implemented. With Ollama running and the default model installed, run `npm run build:backend` then `node apps/backend/live-llama.mjs` for a live chat, planning and drafting check using an in-memory database.

### Cloudflare Workers Builds

Connect the `pixel` Worker to `main` with the repository root (`/`) as the working directory. Use `npm run build:website` for the build, `npx wrangler deploy` for production and `npx wrangler versions upload` for preview versions. Leave the Worker name, compatibility date and asset path in the root `wrangler.jsonc`. Remove any old command-line overrides from the dashboard.

### Windows desktop

Click the pixel character to speak or drag it anywhere on the desktop. Hide it in Settings. With Pixel open or minimized, double-tap **Left Alt** to speak directly to the character. Pixel takes short walks when idle and pauses near the pointer. Windows reduced motion disables walking. Press Escape to dismiss it. The sidebar toggle remembers your layout across restarts. Settings lets you switch to a mouse side button, a keyboard combination or no trigger. The Alt and mouse triggers still reach the foreground application. A registered keyboard shortcut can override an application shortcut.

The public release uses Windows speech recognition for one phrase. Press Enter to submit in either mode. If Windows cannot hear you, check the default input device and desktop microphone permissions, or type in the field. Try “Open Paint and draw a cat” or type “Create a folder named Notes with ideas.txt and todo.md”. Choose a workspace granted in Files first for folder requests. Paint requires confirmation. New folders ask unless quick creation is enabled. The cat is a fixed pointer drawing on a new canvas. Escape or a focus change interrupts it. The panel supports up to eight new TXT, MD, CSV or JSON files per new folder. It reports partial completion if a write fails.

### Use an API without Ollama

Open Settings and enter the base URL of an OpenAI-compatible Chat Completions endpoint, its model ID and a key if required. Use HTTPS for remote services. HTTP works on loopback only. Select **Connect API** and review the destination. Start a new chat for the new provider. The connection lasts until you disconnect or quit. The provider receives submitted messages, relevant history and attached text and may charge for use. For offline chat, follow the Ollama setup above.

### Dictation in chat

Choose **Dictate** to capture one phrase using an installed Windows speech recognizer. Keep the window focused. Review the transcript and press **Send** when ready. Recognition requires a compatible Windows language pack and microphone access. Recording stops on cancellation, loss of focus or after 30 seconds.

Run `Pixel-Setup-<version>-x64.exe` on Windows 10 or 11 x64. Setup installs for your account under `%LOCALAPPDATA%\Programs\Pixel`, creates a Start menu entry and offers a desktop shortcut. Close Pixel before upgrading. Upgrades from CORTEX or Backsol are designed to retain the original installation directory, settings and database. Use Windows Settings → Apps to uninstall. Your local conversations, tasks and settings remain on disk. The development installer is unsigned.

To build from source on Windows x64, install Node 22.18+ and .NET Framework 4.8, then run `npm ci` and `npm run package:windows`. Each build writes the installer, its SHA-256 checksum and a portable ZIP to a new folder under `release/windows-*`. For portable use, extract the entire ZIP and run `Pixel.exe`. Each packaged launch uses its own loopback port and temporary authentication token. Ollama, models and Git are separate installations.

### Scoped local files

Open **Files** in the desktop app and choose a folder to grant Pixel access. The file browser can list and search that folder, open and save text files up to 2 MiB, create files and folders, rename items, and delete files or folders after a native confirmation. Remove the grant at any time to revoke access. Symlinks and binary files are not opened. The model receives file text only when you explicitly attach the open file to a chat message.

From the file editor, **Ask Pixel** attaches the open text as reference context to your next chat message. One attachment of up to 12,000 characters is allowed per message. Attachment text is saved with the conversation and sent to the selected local Ollama model; it is not read from other files automatically.

### Task planning and persistence

In a conversation, choose **Plan steps** to ask its selected local Ollama model for a structured plan based on the latest user message and recent chat context. Cancel a plan or file draft while the local model is working. Edit a plan title and steps, reorder them, or add and remove steps before choosing **Track these steps** to save the ordered steps to the **Tasks** page. Saving creates local task records only; it does not execute commands or change files. Plans are limited to 12 steps and must pass schema validation before they appear, then length and step-count checks before saving.

The **Agent** view can also draft one text file from your latest message. Review and edit its relative path and contents, choose a previously granted workspace, and select **Create file**. A native confirmation appears before the file is written. Pixel creates only a new file; it will not overwrite an existing item or run generated content. Agent also offers five read-only Git inspections: status, diff summary, staged and unstaged tracked-file diffs, and the latest five commits. Each run needs a native confirmation, uses fixed arguments without a shell, and has a 12-second timeout and bounded output. To give an inspection to the model, choose **Attach result to Chat** and then send the message yourself.

The **Tasks** page also lets you create and manually track tasks with state transitions, timestamps, optional completion results, and failure codes. Tasks created from a conversation link back to it. If the backend closes while a task is running, startup recovery marks it failed as interrupted rather than repeating an action automatically. Conversation streams are limited to one active generation per conversation.

## Documentation

- [Project brief](PROJECT_BRIEF.md)
- [Architecture](ARCHITECTURE.md)
- [Development](DEVELOPMENT.md)
- [Security](SECURITY.md)
- [Design rules](DESIGN_RULES.md)
- [Agent instructions](AGENTS.md)

## Private Windows speech preview

Pixel Developer installs alongside Pixel with separate settings, folder permissions and conversation storage. It skips public app updates. Exit the regular app before trying shared shortcuts. Click the character and speak English. Pause for about 0.9 seconds to finish speaking. Pixel transcribes and sends automatically while focused. Enter can end recording early. Esc closes the bubble. Typing in the bubble cancels automatic submission. In the main window, existing drafts and attachments still need review.

On first launch, choose **Allow personal folders** to grant access to your Windows profile and the personal libraries listed in the prompt. App data, selected credential directories and your protected paths are excluded. Settings → File access lets you disable this grant, protect additional files or folders, and require prompts. Separately granted workspaces retain their own permissions.

- “Create a folder named hi on my Desktop” uses the Windows Desktop location.
- “Create a file named script.js in the hi folder and put some JavaScript code in it” asks the configured model for text. Pixel writes it locally. New files cannot overwrite existing ones. For AI edits, Pixel includes the target file (up to 14,000 bytes). Pixel asks before sharing nonempty file contents with an external provider for the first time in a session. A generated replacement must be fenced and the original must still match. Review code before running it.
- “Create a JavaScript file in that folder with some random code” defaults to `script.js`. Other defaults include `script.py`, `index.html` and `notes.txt`. Give a different filename if the default already exists. When the model returns several fenced blocks, Pixel selects a single matching language. For simple JavaScript sample requests, Pixel can use a labeled local starter if no model is available.
- “Open Brave and search YouTube for piano lessons” uses a standard Windows Brave installation. “Open YouTube” uses your default browser. These commands work without an AI key.

The companion remembers the most recently created folder during the session. Type the location explicitly to override it. Pixel supports specific commands and does not run arbitrary model-generated shell instructions.

#### Edit an existing file

- “Edit that file and add a greeting function” targets the most recent single file. Name a file such as “Edit script.js in the hi folder and add error handling” to select it directly.
- “Change apples to oranges in notes.txt” replaces a single exact match locally. “Append tomorrow at noon to notes.txt” adds a line. Both support undo.

- “Rename that file to groceries” keeps the file extension. “Rename that folder to Weekend” updates the working location for follow-up edits. Existing destinations are protected.

#### Windows tools in the developer build

These commands run locally without a chat model. Try “Open Notepad” or “Open Visual Studio Code” using a registered Windows app name. Pixel also recognizes “Prave” as Brave in launch requests.

Try “Open Chrome”, “Search YouTube for Node.js tutorials in Edge” or “Open Brave and go to github.com”. Named browser commands check standard Windows installation paths. Web searches send the query to Brave Search for Brave, Bing for Edge, and Google for Chrome and Firefox. YouTube searches go to YouTube. “Open YouTube” uses your default browser.

With one visible window for the target process, try “List buttons in Calculator” and then “Press Seven in Calculator” if Seven appears in the list. Pixel asks for confirmation before invoking a button. This requires Windows UI Automation support and a unique match. Custom controls may be unavailable.

“Open Paint” launches Paint. “Draw a cat” and “Draw a face” use a fresh canvas and preset mouse strokes after confirmation. Pixel checks the canvas locally. Press Escape to interrupt drawing.

After building the Windows helper, run `node apps/desktop/verify-controls.mjs` on an interactive Windows desktop to check button discovery, rejection and invocation in a temporary test app.

#### Continue a task across commands

- Say “Open Brave”, then “Search up YouTube.com”. Pixel remembers the last successfully launched browser for the session. Name another browser to switch. Bare web searches default to Brave Search in the system browser. Search terms go to the search service.
- Say “Create a JavaScript folder”, “Create a JavaScript file in that folder”, then “Open that file in VS Code and add 100 lines of code”. Generating code requires a connected model. Pixel checks the requested line increase before saving. If the model misses the count, the original stays in place. “Open that folder in VS Code” opens the project itself.
- To work with a file you opened yourself, say “Connect VS Code” once. Approve installation of Pixel Editor Link in your standard Windows VS Code extensions directory, then fully restart VS Code. Save and focus a local file inside an allowed folder. Say “Hey Pixel, improve this code” and check the path in the confirmation.

The optional extension records the active local path, document version, focus time and unsaved status under `%LOCALAPPDATA%\PixelEditorLink`. It removes its record on normal shutdown. It does not read your clipboard. Disable or uninstall Pixel Editor Link in VS Code to stop sharing metadata. An external model receives the saved file contents only after session approval. Pixel checks the active tab again before writing. Use “Undo my last edit” to restore the previous contents.

#### Try a project offline

1. Say “Create a Node.js project named Orbit on my Desktop.” Pixel writes a starter, test, package manifest and README. “Make a Python project named Orbit” creates a Python starter with a test and README instead. Pixel does not execute either project.
2. Type `Create notes.txt containing "First milestone"`. The quoted text is written locally inside the last project. Use the microphone button to listen again without closing the bubble.
3. Type `Append "Add tests" to it` and then `Show it in Explorer`. Follow-ups use the most recent single file, and access rules still apply.
4. Use `Undo my last edit` to restore the last assistant replacement or append. Pixel keeps one previous version in memory until you quit, change access or edit again. Undo checks for subsequent changes and never deletes newly created files.

Esc dismisses the bubble and cancels pending generation for that session. It does not roll back completed writes or guarantee cancellation at the external provider.

The preview runs Whisper Small English on the CPU. The microphone helper streams up to 27 seconds of mono audio in memory. No speech API key is required. Sending the resulting text uses your configured chat provider, which can be external.

To reproduce on Windows x64, stage these files under the ignored `release/speech/` directory.

- From [whisper.cpp v1.8.2](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.8.2), use the x64 CPU archive with SHA-256 `b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732`. Copy `whisper-cli.exe`, `whisper.dll`, `SDL2.dll`, `ggml.dll`, `ggml-base.dll` and `ggml-cpu.dll`.
- Add [ggml-small.en-q5_1.bin](https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en-q5_1.bin). Packaging checks its SHA-256. Include the whisper.cpp and OpenAI Whisper licenses as `whisper-license.txt` and `model-license.txt`.

Run `cmd /c "set PIXEL_DEVELOPER=1&& npm run package:windows"` from the repository root. The installer and checksum appear under `release/windows-*/`. Ordinary packaging continues to use Windows dictation.

## License

License terms have not been selected yet.
