# Security Model

## Privacy modes

Local inference and local data are the default direction. External AI providers are opt-in, use user-supplied credentials, and receive prompts over the network. The UI must make this boundary clear. Do not add telemetry or background network calls without an explicit product decision.

## Workspace access

Users grant access to specific workspace roots. Resolve and validate paths against granted roots for each operation; account for traversal, symlinks, and time-of-check/time-of-use changes. Destructive operations require confirmation and audit records.

## Commands and tools

Never execute unrestricted model-generated shell text. Expose narrow tools with validated arguments, explicit working directories, bounded output, timeouts, cancellation, and policy checks. High-impact actions require user approval.

## Credentials and logs

Store provider keys using OS-protected credential storage. Redact secrets from errors and logs. Keep local audit logs useful without recording unnecessary prompt or file contents.

## Desktop boundaries

Use a sandboxed renderer, context isolation, and a narrow preload API. Validate IPC payloads and keep privileged APIs in the main process/backend. Restrict the local API to loopback and authenticate its desktop client.
