# CLAUDE.md - Milky Vault (app code)

Electron + TypeScript + React + Vite (electron-vite) + Three.js desktop app that shows the
Markdown vault in `~/vault` as a 3D galaxy. The owner is a student who knows only a little
Python: explain changes simply, keep files small and well named, comment the "why".

## Layout
- `src/shared/` - types and the IPC contract (`api.ts`) used by both sides. Add fields here first.
- `src/main/` - Node side. `index.ts` (window), `ipc.ts` (handlers), `config.ts` (paths, folder rules),
  `vault/` (scanner, markdown parsing, link resolution, git, watcher, first-run templates, demo data),
  `import/` (file types, PDF/Word extraction, writing notes + originals), `protocol.ts` (vault:// images),
  `search/` (SearchIndex: node:sqlite FTS5 + local embeddings via @huggingface/transformers, model in
  config.ts; vectors brute-forced in memory, fused with RRF in ranking.ts; db.ts SCHEMA_VERSION bump = rebuild).
  Index synced on every getSnapshot. Index at userData/index.db (override with MILKY_DATA_DIR for tests).
  `ai/`: every AI call goes through `AiService.run()` (provider.ts = the contract; proProvider.ts + claudeCli.ts =
  Claude Code backend, locked down with --tools/--restricted/--strict-mcp-config/dontAsk, API keys stripped,
  init event verified). Prompts only in `prompts.ts`. Usage log + background queue + limit pause in
  userData/app.db (appDb.ts: append-only migrations, never drop). Settings in userData/settings.json.
  Uploads with empty subject go to inbox/ and the tagging task moves them.
  API backend: apiProvider.ts (@anthropic-ai/sdk, beta messages stream, own read-only tools in vaultTools.ts,
  server-side fallbacks on Opus/Sonnet), pricing.ts = price table + costUsd, officialCost.ts = Admin cost sync.
  AiService routes per tier (sourceFor), keeps a limit pause per backend, enforces the budget, and never switches
  to the paid API by itself (only via the user's "use the API until then" button; returnToProAt switches back).
  Keys: secrets.ts (Electron safeStorage via GNOME Keyring; never plaintext; renderer only sees "saved" + hint).
  Startup errors show a dialog (index.ts start()); the data folder is created if missing.
  `study/`: flashcard decks = notes tagged `flashcards` (`question :: answer` lines, cards.ts) at
  `<note>-flashcards.md` / `<subject>/<name>-flashcards.md`; card progress (Leitner boxes) in app.db study_cards,
  keyed by question hash; quizzes not saved. `investments/`: holdings.md table parse/rewrite (only the table),
  stock notes `investments/<TICKER>.md`; no prices fetched, no advice.
  `FileVault` and `DemoVault` both implement `VaultSource`. Git commands are serialized in `git.ts`.
  The watcher sends `vault:changed`; the renderer reloads the snapshot and new ids get the birth animation.
- `src/preload/index.ts` - exposes `window.vault` (exactly `VaultApi`). Renderer is sandboxed, no Node.
- `src/renderer/src/`
  - `theme/theme.ts` - THE single place for default colors, fonts, glow, speeds. Never hard-code style values elsewhere;
    UI values reach CSS as variables via `applyTheme.ts`. `theme/look.ts`: Settings → Look fields (LOOK_GROUPS,
    paths into theme.ts), PRESETS, `buildTheme(look)` = defaults + user changes. The user's changes live in
    userData/look.json (main/look.ts, sanitized by shared/look.ts), loaded before first render (main.tsx);
    `GalaxyScene.setTheme()` rebuilds layers live without moving the camera. See CUSTOMIZING.md.
  - `galaxy/` - engine. `GalaxyScene.ts` (camera, input, loop) composes `layers/*` (each implements `Layer`).
    `layout.ts` is pure math (tested). One shared point shader in `shaders.ts`.
  - `hud/` overlay widgets, `panels/` side panels, `upload/` drop/upload/quick note, `search/` Ctrl+K palette,
    `chat/` AI chat, `ai/` usage badge/page + notices (useAi hook), `settings/`, `study/` (StudyDialog, practice, quiz),
    `investments/` (holdings window), `components/` shared UI, `lib/` hooks.
- `tests/` - vitest unit tests for pure logic.
- `scripts/install-launcher.sh` writes `~/.local/bin/vault` + `.desktop` entry; `make-icon.py` makes the icon.
- Distribution: `electron-builder.yml` (Linux AppImage, Windows NSIS; excludes onnxruntime GPU/other-OS
  binaries and onnxruntime-web, unpacks native modules). `npm run dist` builds the AppImage locally.
  GitHub Actions: `checks.yml` (tests on ubuntu + windows on every push), `release.yml` (tag `v*` → build
  both, `gh release create`). userData is pinned to `<appData>/milky-vault` in index.ts so dev and packaged
  builds share data. Must work on Windows too: build paths with `join`, note ids always use `/`,
  Claude Code is `claude.exe` there (claudeCli.ts), never spawn through a shell. Repo is public: no secrets/personal data.

## Rules
- The vault must stay plain Markdown readable without the app and Obsidian-compatible
  (YAML frontmatter, `[[wikilinks]]`). Never write app-only data into note files. Originals live in `~/vault/files/`.
- The SQLite index (later phases) lives outside the vault and must be rebuildable from the files.
- Keep 60 fps with thousands of stars: no per-star objects, keep everything in buffer geometries.
- Every AI call goes through one provider layer (phase 4+); log every call for the usage tracker.
- Node/npm live in `~/.local/bin` (user install). Install packages with
  `npm install --before=<date two weeks ago>` (exact versions pinned via .npmrc).
- Verify UI changes with the screenshot helper:
  `MILKY_SCREENSHOT=/path/shot.png [MILKY_DEMO=1] [MILKY_VAULT_DIR=...] [MILKY_SCREENSHOT_SELECT=<note id>]`
  `[MILKY_SCREENSHOT_EVAL="__dropFiles([...])" | "__quickNote()" | "window.vault.importFiles([...])"] npx electron .`
  (after `npm run build`). Test against a scratch vault via `MILKY_VAULT_DIR` + `MILKY_DATA_DIR`, never the real
  `~/vault` or `~/.config/milky-vault/index.db`. `__search()` opens the search box; `__chat('question')`,
  `__usage()`, `__settings('ai'|'look')`, `__study({noteId|deckId})`, `__investments()` too
  (the EVAL is one expression: wrap several statements in `(()=>{...})()`; only one app instance can run). Real AI tests use the user's Pro limits: keep them few and use haiku.
  AI unit tests use a FakeProvider and recorded Claude Code output in tests/fixtures/claude-*.
- Check: `npm test && npm run typecheck && npm run build`.

## Build phases (owner approves each before the next)
1. skeleton + `vault` command + galaxy of existing notes  ← done
2. upload + note storage + star-birth animation (+ quick note Ctrl+N, live watcher)  ← done
3. search (no AI): words + local meaning model  ← done
4. AI provider layer (Claude Code `claude -p`, Pro plan) + usage tracker + tagging/summaries + chat  ← done
5. optional Anthropic API backend + dollar cost tracking + budget  ← done (not yet tested with a real key)
6. study tools + investments section  ← done
7. settings screen/theme + CUSTOMIZING.md  ← done
