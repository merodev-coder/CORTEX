# Development

## Foundation milestone

The first implementation milestone establishes repository conventions, workspace/package scripts, strict TypeScript, a Fastify health endpoint, SQLite and Drizzle migrations, and Vitest. Website and desktop work follows as separate applications.

## Prerequisites

Planned tools include a supported Node.js LTS release, npm, Git, and Windows build tools required by native dependencies. Ollama is optional and only needed to exercise local model integration. Exact versions and setup commands will be recorded once the workspace is initialized.

## Quality gates

Meaningful changes should include relevant tests and pass formatting/linting, type checks, tests, and production builds for affected applications. Never describe a feature as working without checking it.

## Git workflow

Commit coherent completed units using conventional commit messages, for example `docs: establish project architecture` or `feat(backend): add health endpoint`. Do not create commits for work that is incomplete or unverified. Keep secrets, local databases, generated builds, and credentials out of Git.

## UI system

Use the official Liquid Glass documentation and supported shadcn installation flow when frontend work begins. Preserve upstream files in `components/liquid-glass/` unchanged and compose them through documented props. Frontend tasks must include the mandatory rules in `DESIGN_RULES.md`.
