# Motion Studio Discussed Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the current local editor MVP into the Windows video workflow discussed in chat: managed projects and revisions, skill-aware local presets, useful render/system status, and optional AI-assisted edits.

**Architecture:** Keep media, project files, and rendering local. Store project status and revision snapshots in each project JSON. Treat skill files as declarative guidance; only explicit app presets or integrations may affect the renderer. Add cloud AI behind an optional provider adapter and keep credentials encrypted in Windows-backed Electron safe storage.

**Tech Stack:** Electron, Node.js, vanilla HTML/CSS/JavaScript, FFmpeg.

**Spec:** The product discussion in this ChatGPT thread; this plan records the concrete requirements available in the current repo.

## Global Constraints

- The app remains usable for local presets without an API key.
- Media files and projects remain on the user's PC unless the user explicitly exports or shares them.
- Skill markdown is read as text and never executed as arbitrary JavaScript or shell commands.
- API keys are stored encrypted using Electron `safeStorage`, not in project JSON or Git.
- Show token use measured by this app; label provider quota as unknown unless the provider exposes authoritative remaining quota.
- Deleting a project uses Windows Recycle Bin through Electron `shell.trashItem`.

## Review Focus

- Projects without photos: revision metadata still saves, and the UI explains that render waits for media.
- Broken or missing media paths: gallery and export remain usable and show a useful error.
- Duplicate revision names: outputs receive monotonic revision numbers and never overwrite prior versions.
- Skill files with nested folders, missing frontmatter, and multiline descriptions: catalog scan remains safe and readable.
- Missing GPU counters or API credentials: resource values show unavailable and local workflows still work.

---

### Task 1: Project statuses and revision history

**Files:** `src/main.js`, `src/preload.js`, `src/renderer.js`, `src/styles.css`

- [x] Store status values Draft, Revision, and Final in project JSON.
- [x] Make Karya status tabs filter the project list and add a per-project status selector.
- [x] Add a revision history record with number, timestamp, summary, preset, and optional MP4 path.
- [x] Preserve old revision exports under each project's `exports/` folder.
- [x] Keep delete-to-Recycle-Bin behavior available for selected projects.

### Task 2: Local apply-to-revision flow

**Files:** `src/main.js`, `src/preload.js`, `src/renderer.js`

- [x] Show a visible local assistant response for supported typed instructions.
- [x] Add an Apply action that records a revision and runs the local render automatically when media exists.
- [x] Save the revision even without photos and explain that export is waiting for media.
- [x] Keep the original project available and mark the new output as Revision until the user selects Final.

### Task 3: Resource monitor and render ETA

**Files:** `src/main.js`, `src/preload.js`, `src/index.html`, `src/renderer.js`, `src/styles.css`

- [x] Report total/available system RAM and free disk space for the project volume.
- [x] Show GPU model and available VRAM counters when Windows exposes them; show unavailable rather than fabricated values otherwise.
- [x] Calculate a live render ETA from elapsed time and FFmpeg frame progress.
- [x] Keep monitoring local and refresh without blocking the editor.

### Task 4: Skill and preset mapping

**Files:** `presets/*.json`, `src/main.js`, `src/renderer.js`, `README.md`

- [x] Keep recursive SKILL.md discovery and let the user inspect skill instructions in the catalog.
- [x] Add explicit local mappings for the discussed lyric collage, no-sideways, beat-sync, and typography workflows. Beat-sync adjusts photo duration to the analyzed tempo; caption typography supports static and fade-up motion. Per-word lyric animation remains unsupported.
- [x] Display supported and unsupported requirements in the preset definitions and skill catalog.
- [x] Never imply that merely copying a skill makes its full workflow run.

### Task 5: Optional AI provider settings and chat

**Files:** `src/main.js`, `src/preload.js`, `src/renderer.js`, `src/index.html`, `src/styles.css`, `README.md`

- [x] Add provider slots, encrypted API key storage, a connection check, model selection, and per-request usage tracking.
- [x] Show provider usage recorded by the app and a link to the provider's dashboard; do not invent remaining quota or reset dates.
- [x] Display AI suggestions in chat and require Apply before saving a revision.
- [x] Keep cloud AI optional; local editing remains available with empty keys.

### Task 6: Windows build and handoff

**Files:** `.github/workflows/build-windows.yml`, `README.md`

- [x] Include the skill/preset data needed by the packaged app.
- [x] Build a single-file Windows installer in GitHub Actions, upload it as an artifact, and publish or replace the public rolling Release automatically.
- [x] Document how to get the updated EXE and where local projects, revisions, and API settings live.

