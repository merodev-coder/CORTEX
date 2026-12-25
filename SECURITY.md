# Security Model

## Privacy modes

Local inference and local data are the default direction. External AI providers are opt-in, use user-supplied credentials, and receive prompts over the network. The UI must make this boundary clear. Do not add telemetry or background network calls without an explicit product decision.

## Workspace access

In Settings → File access, protect files or entire folders by path. This overrides overlapping workspace grants and blocks workspace reads, edits, search results, parent moves and deletions. Git checks are unavailable in workspaces containing protected paths. Protection stays at the selected path if an outside program moves the file. It does not erase previous chats, revoke sent attachments or isolate other Windows processes. Avoid workspaces that untrusted processes can modify concurrently.

New manually chosen workspaces start with quick creation off. Opting in to personal folders at startup also enables quick creation and unprompted explicit edits for that grant. Choose individual project folders for tighter control. A native confirmation enables it per workspace for new folders containing up to eight text files. Voice recognition and model output can be wrong. Use a dedicated project folder and choose Ask each time to disable the permission.

Users grant access to specific workspace roots through the native desktop folder picker. Electron main persists those grants and validates relative paths for every file operation, rejecting traversal and symlinks. Deletion requires a native confirmation and is recorded in a local JSON Lines audit file. The renderer receives file contents only through the narrow preload API and only for a granted root.

The user can explicitly attach the currently open text file to a chat message. Pixel stores that attachment with the local conversation and includes it in the selected model's prompt as untrusted reference data. It does not grant the model general workspace browsing or write access.

## Quick panel and compatible endpoints

The floating panel accepts speech or typed requests. Local recognition requires Windows microphone access. The companion submits a transcript after a pause, including in external mode. Press Escape to cancel. API keys are held in process memory for the session. Only connect to trusted destinations. Endpoint changes require a native prompt. Remote requests use HTTPS and reject redirects. Chat data remains in the local conversation database and the provider can retain submitted content under its own policies.

The quick panel validates every proposed command against a fixed schema. It can launch Paint, trace a predefined cat or create a new folder with limited text files under a granted workspace. Review the native confirmation before approving. File writes can partially succeed. Pointer control depends on Paint focus and canvas detection. Press Escape to interrupt drawing.

## Commands and tools

Never execute unrestricted model-generated shell text. Expose narrow tools with validated arguments, explicit working directories, bounded output, timeouts, cancellation, and policy checks. High-impact actions require user approval.

Agent planning returns schema-validated text only. Saving a plan creates pending task records; no generated step is passed to a command or filesystem tool. The file drafting path accepts one workspace-relative proposal, allows the user to edit it, requires native approval, and creates a new file only. Existing files are protected by exclusive create semantics, and the audit record contains the relative path without file contents.

Plan and file-draft requests have per-request abort controllers in Electron main. The renderer can cancel a request, and closing the desktop window aborts any outstanding agent request so the backend can cancel the provider call.

The Agent's initial command surface contains only Git status, diff summary, staged and unstaged tracked diffs, and recent commits. IPC accepts a fixed command enum and a saved workspace grant; Electron main re-resolves the workspace root before use and presents a native confirmation. The process uses `execFile` with a hard-coded argument list, `shell: false`, a 12-second timeout, and bounded output. Git diff disables external diff and text conversion. No project scripts, hooks, or model-generated shell text are intentionally invoked. Results are not sent to a provider until the user chooses to attach them to a chat message.

## Credentials and logs

Connection keys stay in backend memory for the session. Do not paste keys into chat. Prompts and attachments may persist in the local SQLite conversation history, which is not encrypted by Pixel.

## Desktop boundaries

Use a sandboxed renderer, context isolation, and a narrow preload API. Validate IPC payloads and keep privileged APIs in the main process/backend. Restrict top-level navigation to the exact development origin or packaged renderer file, and deny new windows. Restrict the local API to loopback and require a random bearer token for all routes except the non-sensitive health check. Keep the token in user-scoped local app data and out of the renderer.

## Windows activation and speech

Clicking the companion or using the configured shortcut can start capture. The bundled Whisper model processes English audio locally. The selected external provider can receive the resulting text. Browser searches send the query to the search service. Windows button actions require explicit confirmation.

## Scope of the 0.4.0 review

- Checked npm production and development dependency reports and replaced the affected nested esbuild dependency. A clean advisory report is not a security certification.
- Denied browser permission requests in Electron. Pixel uses a separate native recording helper. The website denies microphone, camera and geolocation access.
- Added direct workspace exclusions for common secrets such as .env variants, private key files and cloud credentials. Do not rely on a filename filter to identify every secret. Use explicit exclusions and keep secrets outside granted projects. Approved Git diffs may contain sensitive data.
- The optional VS Code link stores active file metadata locally. Pixel revalidates file access and asks for confirmation on active-tab edits. Other processes running as your user can change local files. Pixel is not an OS sandbox for other apps.
- The updater verifies an Ed25519 signature over the installer name and SHA-256 digest. The initial download lacks an Authenticode certificate. Download only from the project release page and compare the published checksum.

This was a source review and a set of functional checks. It did not include an independent penetration test, a complete audit of native binaries or a guarantee that generated code is safe.
