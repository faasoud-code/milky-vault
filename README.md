# 🌌 Milky Vault

**A personal knowledge vault shown as a living Milky Way.**
Every note is a star. Every subject is a spiral arm. The galaxy grows as you learn.

<p align="center">
  <img src="docs/images/galaxy.png" alt="The galaxy: coloured spiral arms of notes around a glowing core" width="49%" />
  <img src="docs/images/note-panel.png" alt="A note opened in the glass side panel" width="49%" />
</p>

Your notes stay plain Markdown files in `~/vault`: readable without the app, compatible
with [Obsidian](https://obsidian.md), and versioned with Git so nothing is ever lost.

---

## ✨ Features

| | Feature | Status |
|---|---|---|
| 🌠 | 3D galaxy of your notes: rotate, zoom, hover for titles, click to fly in and read | ✅ Phase 1 |
| 🎨 | One colour per subject, glowing links between related notes, calm mode | ✅ Phase 1 |
| 💻 | `vault` terminal command and app-menu entry | ✅ Phase 1 |
| 📥 | Drag & drop upload (PDF, Word, Markdown, text, images), quick notes, star-birth animation | ✅ Phase 2 |
| 🔄 | Live galaxy: notes added anywhere (Obsidian, an editor) appear instantly; every change saved to Git | ✅ Phase 2 |
| 🔎 | Instant search (`Ctrl+K`) by words *and* by meaning, fully offline, results light up in the galaxy | ✅ Phase 3 |
| 🤖 | AI files uploads (subject, tags, summary, related links) and a chat that answers from *your* notes with sources | ✅ Phase 4 |
| 📊 | Usage tracker: requests, Pro limit windows, what used the most; AI pauses itself at your limit | ✅ Phase 4 |
| 💳 | Optional Anthropic API backend: costs in dollars, monthly budget with warnings, credit tracking | ✅ Phase 5 |
| 🎓 | Flashcards (saved as notes, spaced review) and quizzes from a note or a whole subject | ✅ Phase 6 |
| ◈ | Investments notebook: holdings table with cost, value and gain, a note per stock, no advice | ✅ Phase 6 |
| 🎨 | Settings → Look: styles, colors, glow, shape and speeds, a color per subject, all live | ✅ Phase 7 |

---

## 🚀 Getting started

### Install (Windows or Linux)

Download the newest version from the **[Releases page](https://github.com/faasoud-code/milky-vault/releases/latest)**:

| System | File | How |
|---|---|---|
| **Windows** 10/11 | `Milky-Vault-Setup-….exe` | Run it. Windows may say *"Windows protected your PC"* because the app isn't signed: click **More info → Run anyway**. |
| **Linux** | `Milky-Vault-….AppImage` | Right-click → Properties → allow running as a program (or `chmod +x Milky-Vault-*.AppImage`), then double-click. |

On first start the app makes your own vault: a `vault` folder in your home folder
(`C:\Users\<you>\vault` on Windows, `~/vault` on Linux). Your notes stay on your computer.

**Optional extras**
- **AI features** (filing uploads, chat, flashcards, quizzes) need your **own** Claude account, either:
  - a Claude Pro plan + [Claude Code](https://claude.com/claude-code) installed and logged in
    (Linux: `curl -fsSL https://claude.ai/install.sh | bash` · Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`,
    which also needs [Git for Windows](https://git-scm.com/download/win)), then run `claude` once to log in; **or**
  - your own Anthropic API key (Settings → AI; you pay per use).

  Everything else (galaxy, upload, search, investments, look) works without AI.
- **[Git](https://git-scm.com)** installed = automatic history of every note change. Without it, that's simply off.

### Run from the source code (for developers, Linux)

**Needs:** [Node.js](https://nodejs.org) 22 or newer, Git.

```bash
git clone https://github.com/faasoud-code/milky-vault.git
cd milky-vault
npm install
npm run install-launcher   # adds the `vault` command and an app-menu entry
vault                      # opens the app (first run creates ~/vault)
```

## 🕹️ Using it

| Do this | To |
|---|---|
| `Ctrl+K` | Search (by words and by meaning) |
| `Ctrl+J` | Ask the AI about your notes |
| `Ctrl+L` | Study: flashcards or a quiz (from the open note, or a whole subject) |
| **Investments** button | Your holdings and stock notes |
| Drag files onto the window | Upload them (or press **Upload** / `Ctrl+O`) |
| `Ctrl+N` | Write a quick note |
| Drag / scroll | Rotate / zoom the galaxy |
| Hover a star | See the note's title |
| Click a star | Fly to it and open the note |
| Double-click empty space | Fly back to the overview |
| `Esc` | Close the note |
| `F` | Show frames per second |
| **Calm** button | Less animation |

```bash
vault           # open the app (your terminal stays free)
vault --demo    # a 4,000-star test galaxy (your notes are not touched)
vault --fg      # run in the terminal and show log messages
```

## 🗂️ Your vault

```
~/vault/
├── CLAUDE.md            how the vault is organised (also read by Claude Code)
├── school/
│   ├── math/            one folder per subject = one spiral arm
│   └── history/
│       ├── french-revolution.md
│       └── french-revolution-flashcards.md   a flashcard deck ("question :: answer" lines)
├── investments/
│   ├── holdings.md      what you own: a normal Markdown table
│   └── ASML.md          one note per stock
└── files/               uploaded originals (PDF, Word, images)
```

Notes are Markdown with optional frontmatter (`title`, `tags`, `created`, `summary`) and
Obsidian-style `[[wikilinks]]`.

Notes can be in **English, Dutch or German**: search by meaning works across languages
(an English question finds a Dutch or German note).

Flashcard decks use the same format as Obsidian's *Spaced Repetition* plug-in, so they work there
too. How well you know each card is stored in the app (not in the note), so the notes stay clean.
The holdings table can be edited in the app or by hand; the app only rewrites the table itself.
Prices are typed in by you (nothing is fetched from the internet), and neither the app nor the AI
gives buy or sell advice.

The search index lives outside the vault in `~/.config/milky-vault/` (`index.db` plus a small
multilingual model for meaning search, ~130 MB, downloaded once). It is only a cache: delete it
and it rebuilds itself.

## 🤖 AI and privacy

By default all AI goes through your **Claude Pro plan** via the installed
[Claude Code](https://claude.com/claude-code) CLI (`claude -p`), so it costs nothing extra.
It runs locked down inside `~/vault`: only the read-only tools Read/Grep/Glob, no shell, no web,
no edits, no plug-ins, sessions not saved, and any `ANTHROPIC_API_KEY` is removed so it can never
bill an API account by accident. The app itself writes the notes; Claude only returns text or JSON.

Background work (tagging uploads) uses a light model and runs one task at a time with a pause
button. Every AI call is logged in `~/.config/milky-vault/app.db` for the usage page. When your
Pro limit is reached, AI features pause until the reset time Claude Code reports.

**Optional: the Anthropic API.** Add your own API key in Settings (it is checked with Anthropic and
stored encrypted in your system keychain, never in the vault or Git). You can use the API for
everything, only for background tasks ("Pro + API"), or just until a Pro limit resets; the app
offers that switch but never makes it by itself, and switches back to Pro on time. Costs are
calculated from the token usage the API returns and the prices in
[`src/main/ai/pricing.ts`](src/main/ai/pricing.ts); set a monthly budget to get warnings at 50%,
80% and 100% and (optionally) pause the API. An optional Admin key shows Anthropic's own cost
numbers next to the app's estimate. Your real bill is always on the Anthropic console.

---

## 🛠️ For developers

Built with **Electron · TypeScript · React · Vite · Three.js**.

```
milky-vault/
├── src/
│   ├── main/                Node side: window, file access, Git
│   │   ├── vault/           reading notes, links, watcher, Git, first-run setup, demo data
│   │   ├── import/          uploads: PDF/Word text extraction, saving notes and originals
│   │   ├── search/          SQLite full-text index + local meaning model (no AI costs)
│   │   ├── ai/              AI provider layer, Claude Code backend, usage log, queue, prompts
│   │   ├── study/           flashcards (Markdown format, review schedule) and quizzes
│   │   ├── investments/     the holdings table and stock-note template
│   │   ├── config.ts        vault location and folder rules
│   │   └── ipc.ts           what the window is allowed to ask for
│   ├── preload/             safe bridge: exposes window.vault
│   ├── renderer/src/        the window (React)
│   │   ├── galaxy/          3D engine: scene, layout math, shaders
│   │   │   └── layers/      stars, links, dust, nebula, core, background
│   │   ├── hud/             small overlay widgets (counter, buttons, messages)
│   │   ├── panels/          side panels (note reader)
│   │   ├── upload/          drop overlay, upload dialog, quick note
│   │   ├── search/          the Ctrl+K search box
│   │   ├── chat/            the AI chat panel
│   │   ├── ai/              usage badge, usage page, AI notices
│   │   ├── study/           study window, flashcard practice, quiz
│   │   ├── investments/     holdings window
│   │   ├── settings/        settings window: AI tab and Look tab
│   │   ├── components/      shared pieces (pop-up window, subject picker)
│   │   ├── theme/           ⭐ theme.ts: every default colour, size and speed; look.ts: the Look sliders
│   │   └── styles/          CSS (uses the theme's variables)
│   └── shared/              types + the main ↔ window contract
├── tests/                   unit tests (vitest) + sample PDF/Word files
├── scripts/                 launcher installer, icon generator
├── .github/workflows/       automatic checks (Linux + Windows) and release builds
├── electron-builder.yml     how the installable app (.AppImage / .exe) is made
├── resources/               app icon
└── docs/images/             screenshots for this page
```

| Command | Does |
|---|---|
| `npm run dev` | Run with live reload while editing |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build (the `vault` command does this automatically) |
| `npm run dist` | Makes the Linux `.AppImage` in `dist/` |

**Releasing a new version:** set `"version"` in `package.json`, commit, then
`git tag v1.2.3 && git push origin v1.2.3`. GitHub builds the Linux and Windows apps and puts them on the
Releases page ([`.github/workflows/release.yml`](.github/workflows/release.yml)).
Every push also runs the tests on Linux and Windows ([`checks.yml`](.github/workflows/checks.yml)).

Want a different look? Open **⚙ Settings → 🎨 Look** in the app, or read
[**CUSTOMIZING.md**](CUSTOMIZING.md) for everything else (defaults in
[`theme.ts`](src/renderer/src/theme/theme.ts), AI instructions, folder rules).
