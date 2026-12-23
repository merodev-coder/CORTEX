# CORTEX Project Brief

## Product

CORTEX is a local-first, voice-first AI desktop companion. It combines user-configured AI, controlled local tools, task planning, local memory, and a customizable 3D character. It does not provide a proprietary model.

## Deliverables

1. A desktop application that works without a cloud account or remote database and can use local inference.
2. A separate public website for product information, creator details, support, and published downloads.

The website is not a runtime dependency of the desktop application. External AI is optional and must be explicitly configured; prompts sent to an external provider leave the machine.

## Brand

- Royal Purple: `#723CD6`
- White: `#FCFFFF`
- Sunglow Gold: `#EDB158`
- Tagline: “Your AI. Your Environment. Your Rules.”

The supplied references establish a dark purple interface, restrained gold highlights, a prominent companion, and a clean landing page. The palette should inform shared design tokens without making every surface glossy.

## Delivery phases

1. Repository foundation and documentation
2. Website and brand system
3. Desktop shell and secure IPC
4. Fastify backend, database, migrations, and tests
5. Local and optional external AI providers
6. Voice capture, recognition, synthesis, and playback
7. Permissioned agent tools and task recovery
8. Persistent 3D companion and user model import
9. Security, packaging, and release readiness

Each phase must be presented as complete only after its behavior is implemented and verified.
