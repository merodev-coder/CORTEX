# Pixel architecture

Pixel runs on one Windows PC. The packaged Electron main process starts a Fastify backend and owns its lifetime. The website is built and deployed separately. It serves product information and download links and has no access to desktop conversations.

```text
React renderer and companion
          │ preload IPC
          ▼
Electron main ──► command router ──► workspace service ──► granted folders
          │                    └──► Windows helpers and browser launchers
          │ authenticated loopback HTTP
          ▼
Fastify ──┬──► conversations and tasks ──► Drizzle / SQLite
          └──► provider adapters ──► local Ollama or configured external API
```

## Why split these responsibilities?

The main process needs access to native windows, file pickers and the local filesystem. Keeping these operations together makes the same workspace rules apply to chat commands and desktop tools. The backend can be tested with Fastify injection and a disposable database without starting Electron.

### Following a request across turns

“Open Brave” resolves a known executable and starts it with a fixed argument list. Only a successful process launch updates the session browser. “Search up YouTube.com” reuses that selection. Pixel also remembers recent folders and files in memory. Restarting clears these references. Stored grants and exclusions survive a restart.

### Editing a saved file

1. The optional VS Code extension reports the path, focus time, version and dirty flag of the active document. The main process treats those values as untrusted and checks that the file is in a granted folder.
2. Pixel asks the user to verify the active file. For an external provider it requests permission before sending nonempty file contents for the first time in a session.
3. A model proposes replacement text. The target path comes from the user request or verified editor context. The model cannot redirect the write.
4. Pixel checks the editor state again, writes a temporary file beside the original, compares the saved contents to the original snapshot and renames the replacement into place. A concurrent change detected during the check stops the write. This is optimistic concurrency control, with a small race between the final check and rename.
5. A single in-memory undo record stores the before and after bytes. Undo checks the current file against the replacement and respects any new exclusions.

### Failure handling

The [offline demo](demo.mts) demonstrates recovery after reopening the database. SQLite holds tasks and conversation history. Desktop commands and saved task records have different lifetimes. A browser launch is never replayed from task history.

## Boundary rules

- The renderer collects a user-entered API key at connection time. The provider holds the key in memory for the session. The renderer has no general shell or filesystem API.
- Native folder selection and scoped desktop file operations stay in Electron main; the renderer can address only saved grants and relative paths through validated IPC.
- IPC and HTTP inputs are validated at entry points.
- The backend binds only to loopback, requires a user-local bearer token for application routes, and allows only a non-sensitive health check without authentication.
- AI providers implement a capability-aware interface for request, streaming, and cancellation. Ollama/local inference is a first-class mode.
- Tool calls pass through policy checks and workspace grants. Model output is untrusted input.
- SQLite is the source of truth for structured task/conversation state; project files and model assets remain ordinary local files.
- Windows activation and dictation use separate child processes. The packaged desktop owns the lifetime of its local Fastify utility process.

## Task lifecycle

Plans and task transitions are persisted (`pending`, `running`, `completed`, `failed`, `cancelled`) with bounded results, failure codes, and start/finish timestamps. On backend restart, any task left running is marked failed with `interrupted_by_restart`; the system never blindly repeats an operation that may have changed user data. Retries must distinguish safe idempotent operations from operations that need renewed user confirmation.

The first agent-planning path asks the conversation's local provider for a JSON proposal and validates it before showing it to the renderer. A user can save its ordered steps as pending task records. Planning and saving task records do not invoke filesystem or command tools.

The Agent can draft one workspace-relative text file. The renderer can edit the proposal, but all writes go through Electron main and the existing workspace grant service. Electron main presents a native confirmation; the service rejects traversal and symlinks, records the approved relative path, and creates the file with exclusive `wx` semantics so existing files are not overwritten.

The Agent can request Git status, a diff summary, staged or unstaged tracked diffs, or the latest five commits for a granted workspace. Electron main validates an enum command and a live workspace root, then asks for native confirmation before starting Git with a fixed argument list and no shell. Diff disables external diff and text conversion. Output is bounded and time limited. The result stays in the Agent view until the user explicitly attaches it to a chat message.
