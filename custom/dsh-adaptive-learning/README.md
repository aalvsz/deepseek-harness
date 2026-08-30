# dsh-custom/adaptive-memory

Native adaptive intelligence for DeepSeek Harness — no Hermes or Python dependency.

Reimplements Hermes's adaptive intelligence layer as a standalone DSH plugin in JavaScript. It provides what Hermes provides on top of the base agent loop — persistent memory, reusable skills, skill authoring, background review, curator, and RL trajectory collection — without requiring a separate Hermes installation.

## Capabilities

- **Persistent memory** (MEMORY.md / USER.md) with bounded limits, atomic add/replace/remove, and per-session frozen snapshots
- **Skill catalog** with create/read/patch/delete, categories, and restricted file operations
- **`/hermes-learn`** skill authoring workflow
- **Background review** as a DSH-native subagent fork (off by default)
- **Curator** due-checked integration (off by default)
- **RL trajectory capture**: converts DSH turns to ShareGPT format with execute/result/think XML tags
- **Trajectory compression**: protected region detection, boundary snapping, LLM summarization, token budget enforcement
- **Model action guard**: one-shot continuation when a model announces immediate work but emits no tool call
- **Capability diagnostics** through `hermes_status`

The action guard is enabled by default and can be disabled with `modelActionGuard: false`. It only reacts to normal model stops with no tool call and short, explicit future-action language. It does not continue questions or messages that request authentication, permission, confirmation, or other user input.

## No dependencies

Zero npm runtime dependencies. No Hermes. No Python. No subprocess.
