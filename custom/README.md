# Custom DeepSeek Harness Plugins

This directory holds additional plugins layered on top of the official
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Each
subdirectory is an independent DSH plugin that can be installed into a local
profile via a `cordis.patch.yml`.

The source here has been sanitized for sharing: no secrets, tokens, passwords,
emails, personal account names, company names, or channel identifiers are
included. Plug-in identifiers and code symbols use a generic `dsh-custom`
namespace instead of any personal scope.

## Plugins

### `dsh-adaptive-learning/`

Native adaptive intelligence for DeepSeek Harness — a standalone JavaScript
reimplementation of Hermes's adaptive layer with no Python or Hermes
dependency.

Capabilities:

- **Persistent memory** (`MEMORY.md` / `USER.md`) with bounded limits, atomic
  add/replace/remove, and per-session frozen snapshots.
- **Skill catalog** with create/read/patch/delete, categories, and restricted
  file operations.
- **`/hermes-learn`** skill authoring workflow.
- **Background review** as a DSH-native subagent fork (off by default).
- **Curator** due-checked integration (off by default).
- **RL trajectory capture**: converts DSH turns to ShareGPT format with
  execute/result/think XML tags.
- **Trajectory compression**: protected region detection, boundary snapping,
  LLM summarization, token budget enforcement.
- **Model action guard**: one-shot continuation when a model announces an
  immediate action but emits no tool call. Enabled by default; disable with
  `modelActionGuard: false`. The model substring the guard reacts to is
  configurable via `GUARDED_MODEL_TOKEN` in `src/action-guard.js`.
- **Capability diagnostics** through `hermes_status`.

Run the focused tests:

```bash
node --test custom/dsh-adaptive-learning/test/*.test.mjs
```

### `dsh-media-links/`

Authenticated local-file downloads for `MEDIA:` links in DeepSeek Harness
Web. Assistant Markdown links of the form `[file](MEDIA:/abs/path)` are
rewritten to a same-origin download route protected by a per-process random
token. The route accepts only `GET`/`HEAD`, requires an absolute path resolving
to a regular file, disables caching and MIME sniffing, and forces
`Content-Disposition: attachment`.

Run the focused tests:

```bash
node --test custom/dsh-media-links/test/*.test.mjs
```

## Layout

```
custom/
├── README.md                          ← this file
├── dsh-adaptive-learning/
│   ├── README.md
│   ├── cordis.patch.yml
│   ├── package.json
│   ├── src/
│   │   ├── action-guard.js
│   │   ├── compressor.js
│   │   ├── index.js
│   │   ├── learn.js
│   │   ├── memory.js
│   │   ├── options.js
│   │   ├── skills.js
│   │   └── trajectory.js
│   └── test/
│       ├── action-guard.test.mjs
│       └── runtime-contract.test.mjs
└── dsh-media-links/
    ├── README.md
    ├── cordis.patch.yml
    ├── index.js
    ├── package.json
    └── test/
        └── media-links.test.mjs
```

## Install

From inside a DSH profile (or wherever your harness resolves plugin bundles),
point each plugin's `dsh.bundle.patch` at its `cordis.patch.yml`, e.g. via
pnpm workspaces or a local `file:` dependency:

```bash
pnpm add @dsh-custom/adaptive-memory @dsh-custom/media-links --workspace
```

Then enable the patches in your profile's `cordis.patch.yml` (the in-repo
copies are ready to `insert:` directly).

> Secrets and machine-specific configuration (credentials, OAuth grants,
> provider API keys) are intentionally **not** part of this
> directory. Provide them through your local profile or environment at
> runtime.
