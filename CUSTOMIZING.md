# 🎨 Customizing Milky Vault

There are three levels, from easy to "edit the code". Start at the top.

---

## 1. The easy way: Settings → Look

Click **⚙** (top right) → **🎨 Look**. Everything you change shows in the galaxy right away.

| Section | What it does |
|---|---|
| **Style** | Ready-made looks: *Milky Way* (default), *Nebula*, *Deep ocean*, *Minimal*. Choosing one replaces your slider and color changes. |
| **Colors** | Accent (buttons and highlights), the color of space, the glowing core, and the glass panels. |
| **Stars and glow** | Star size, glow, twinkle, how visible the link lines are, colored haze, decorative dust. |
| **Shape** | How tightly the arms curl, how wide and long they are, how flat the galaxy is. |
| **Motion** | Rotation speed, how long the camera takes to fly to a star, how long a star's birth takes. |
| **Panels** | How see-through and blurry the panels are, corner roundness, text size. |
| **Subject colors** | Pick your own color for each subject (spiral arm). |

- A **↺** next to a setting puts that one back to the default. **Reset everything** undoes all of it.
- Your changes are saved by themselves in `~/.config/milky-vault/look.json`.
  Only the things you *changed* are in there. Deleting the file brings back the defaults.
- `look.json` is not in your vault and not in Git: it's about this app on this computer, not about your notes.

> Tip: if the galaxy feels slow, lower **Dust per note** and **Far-away stars**.

---

## 2. Changing the defaults: `theme.ts`

All defaults live in one file:
[`src/renderer/src/theme/theme.ts`](src/renderer/src/theme/theme.ts).
Every line has a comment saying what it does. Change a value, save, and start the app with `vault`
(it rebuilds itself when the code changed).

Things you can only change here:

| Want to… | Change |
|---|---|
| Use another font | `ui.fontFamily`, e.g. `"'JetBrains Mono', monospace"` (the font must be installed on your computer) |
| Change the colors new subjects get | `galaxy.subjectPalette` (used in order, alphabetical by folder) |
| Give a subject a fixed color for everyone | `galaxy.subjectColors`, e.g. `'school/math': '#7ab8ff'` |
| Change right/wrong/warning colors | `ui.good`, `ui.bad`, `ui.warning` |
| Make the note or chat panel wider | `ui.noteWidth`, `ui.chatWidth` |
| Change what Calm mode does | the `calm` section |
| Make the galaxy sharper or faster | `galaxy.maxPixelRatio` (2 = sharp, 1 = faster on big screens) |

Your Settings → Look changes are put **on top of** these defaults, so they still win.

### Add a slider to Settings → Look
Open [`src/renderer/src/theme/look.ts`](src/renderer/src/theme/look.ts) and add one line to a group in
`LOOK_GROUPS`, for example:

```ts
{ path: 'animation.hoverRadius', label: 'Hover distance', kind: 'range', min: 6, max: 30, step: 1 },
```

The `path` must be a value that exists in `theme.ts` (section + name). A test checks this for you.

### Add your own style (preset)
In the same file, add an entry to `PRESETS`:

```ts
{ name: 'Sunset', description: 'Warm orange', values: { 'ui.accent': '#ffb36e', 'galaxy.coreColor': '#ffcf9e' } },
```

Tip: make the look you like with the sliders, then copy the `values` from `~/.config/milky-vault/look.json`.

---

## 3. Other things you can change

| What | Where |
|---|---|
| How the AI behaves (tagging, chat, flashcards, quizzes) | [`src/main/ai/prompts.ts`](src/main/ai/prompts.ts): all AI instructions in plain English |
| Where your vault is, folder rules, search model | [`src/main/config.ts`](src/main/config.ts) |
| How much text the study tools send | `STUDY_MAX_CHARS` in `src/main/config.ts` |
| When flashcards come back (days) | `BOX_INTERVAL_DAYS` in [`src/main/study/cards.ts`](src/main/study/cards.ts) |
| API prices (if Anthropic changes them) | [`src/main/ai/pricing.ts`](src/main/ai/pricing.ts) |
| How Claude should treat your vault | `~/vault/CLAUDE.md` (your vault's own rules) |

---

## If something breaks

- **The look is weird:** Settings → Look → **Reset everything**, or delete `~/.config/milky-vault/look.json`.
- **You edited a code file and the app won't start:** run `vault --fg` to see the error, or undo your change with
  `git checkout -- <file>` (for example `git checkout -- src/renderer/src/theme/theme.ts`).
- **Check your edit before starting:** `npm run typecheck` points at the line with a typo.
