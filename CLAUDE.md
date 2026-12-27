# Fun with Nihongo

A three.js site of games for learning Japanese, hosted on Netlify, with its race server on Render.

## Read first
- **`ARCHITECTURE.md`** for how the system is built: stack, data, run and check commands. It's the source of truth for behavior.
- **`DESIGN.md`** before any visual work. It's the source of truth for how the interface looks.
- **The `frontend-design` skill**: invoke it before writing or restyling UI. Small copy edits and bug fixes don't need it.

When design guidance conflicts, follow this order: the user's request, then `DESIGN.md`, then the skill.

Keep each file to its job. How to work goes here, how it looks goes in `DESIGN.md`, and how it's built goes in `ARCHITECTURE.md`. Don't put style choices (fonts, colors, effects) in this file.

## Project layout
| Path | What it is |
|---|---|
| `ARCHITECTURE.md`, `DESIGN.md` | Sources of truth, above |
| `HANDOFF.md`, `CHANGELOG.md` | Current state, and what each version did |
| `src/`, `shared/`, `server/`, `scripts/` | The app. `ARCHITECTURE.md` says what each holds. |
| `scripts/paint/`, `src/scene/paint/` | The painter, and the scenery it makes. Run `npm run paint` instead of editing the images. |
| `brand_assets/` | Original logos, photos and brand files. Empty for now. |
| `screenshot.mjs` | Captures pages for visual checks |
| `IMPROVEDESIGN.md` | Why the design setup works this way, plus prompts to reuse. Reference only. |

When a version adds a folder, add it here, and its run, lint and build commands to `ARCHITECTURE.md`.

## Building UI
- Take colors, fonts and shadows from the project's design tokens. Don't hardcode values. Record where the tokens live in `DESIGN.md`.
- Reuse existing components before creating new ones.
- Design for phones first, then check 390, 768 and 1440px.
- Every clickable element needs hover, `:focus-visible` and active states.
- Animate only `transform` and `opacity`. Never use `transition-all`.
- Body text needs at least 4.5:1 contrast, and large headings 3:1.
- Respect the player's animation setting: on by default, with a visible switch to turn it off.
- Use real assets and content. Mark placeholders clearly. Never invent clients, figures or testimonials.

## New pages and big changes
1. **Brief:** who it's for, its main job, the feeling, and what to avoid. Ask for real content and references early.
2. **Concepts:** for a new direction, show three that differ in layout and idea, not just color. Wait for the user to pick.
3. **Record** the choice in `DESIGN.md`, and why the others lost.
4. **Prove it:** get the first screen and one section right before building the rest.
5. **Build** the remaining pages.
6. **Critique** the screenshots: what looks templated, and what could be removed? For a big change, suggest doing this in a fresh session.

**While `DESIGN.md` says "Status: not decided", do steps 1-3 before building any UI.** Don't fill it in with guesses.

## With `/version-workflow`
The skill's gates still apply. When a version includes UI:
- **Scope:** also read `DESIGN.md`. If it needs a new direction, settle the brief and concepts before the plan.
- **Verify:** take screenshots after each visual step, and show them at Gate 3.
- **Close out:** update `DESIGN.md` with lasting decisions and known issues.

## Working from a reference image
- Match its layout, spacing, type and color. Don't add to it or improve it.
- Compare screenshots with the reference at least twice, naming specific differences.

## Checking visual work
Check whether a dev server is already running before starting one. Never screenshot a `file:///` URL. Run from the project root:

```bash
node screenshot.mjs http://localhost:[port] [label]     # 390, 768 and 1440px
node screenshot.mjs [url] [label] --widths=390          # one width
node screenshot.mjs [url] [label] --popups              # first screen, pop-ups open
```

- Each run saves a folder in `temporary screenshots/`. That's the one place temporary output may go inside the project. Don't commit it.
- Look at `-full.png` for rhythm and the numbered screens for detail. Fix what's wrong and capture again.
- Check spacing, type size and wrapping, alignment, contrast, image cropping and sideways scrolling.
- Before finishing, run the lint or build command from `ARCHITECTURE.md`.
- This machine has Noto Sans CJK JP installed, so Japanese text renders in screenshots even when the site's own web font fails to load. Check that the intended font actually loaded, and set `lang="ja"` on Japanese text so kanji use Japanese letterforms.
