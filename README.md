# Motion Studio

Windows desktop MVP for assembling a local photo and music slideshow with editable motion presets. The app keeps project files on the user's PC and exports MP4 locally.

## Development

Requirements: Node.js 22 or newer and npm.

```powershell
npm install
npm start
```

## Build the Windows app

Push to `main`, or run the **Build Windows app** workflow from the Actions tab. A successful build automatically creates or replaces the public rolling Release tagged `latest` and attaches one complete Windows installer, `MotionStudio-Setup.exe`. Download and run that file to install the app. The workflow also uploads the installer as a `MotionStudio-Windows` Actions artifact for 14 days.

The app checks the public `latest` Release at startup and shows a dialog when its build commit is newer than the installed commit. **Unduh installer** opens the single-file installer in your browser. The app does not install updates automatically.

## Current MVP scope

- Import photos, one audio file, and a local video reference.
- Create and save local projects.
- One **Arahan** input for transitions, motion, filters, aspect ratio (1:1, 9:16, 16:9), photo duration, song range, caption, timed lyrics and skills (`/`).
- Analyze a selected song's tempo and set photo duration to one, two, or four beats per photo.
- Scan `skills/**/SKILL.md` recursively, edit project-specific instructions for discovered or imported skills, and select them as AI context. The packaged app includes skills committed to the repository at build time.
- Sort the Karya collection by Draft, Revisi, or Final; mark each project, keep numbered revision exports, and send deleted projects to the Recycle Bin.
- Apply supported local chat instructions to create a revision and render it automatically when photos are present.
- Show available/total RAM, free disk space, GPU details when Windows exposes them, and a live render ETA.
- Export a square H.264/AAC MP4 slideshow locally.
- Keep source media in the project asset folder.

Skills never execute code. Local rendering applies only a fenced `motion-studio` block inside a `SKILL.md`; the rest of the guide is context for the optional AI. Per-word lyric timing, paper-cutout collage and full HyperFrames workflows are not implemented.

```motion-studio
transition: wipeleft
motion: zoom-out
textAnimation: fade-up
```

Keys and values are listed in `src/plan.js`. Tests: `node --test test/plan.test.js` (set `FFMPEG_PATH` to an FFmpeg with `drawtext` on Linux).

## Optional AI APIs

Open **API Monitor**, paste an API key, fetch the model list, pick a model and test. The app supports OpenAI, Anthropic, and Gemini API endpoints. API credentials are encrypted with Electron safe storage on Windows. A normal ChatGPT, Claude, or Google account login is not itself an API key. Provider API use can be billed or rate limited under each provider's terms.

With a configured provider, the Arahan panel can send your instruction and any number of selected skills (they share one size budget) and applies the returned render settings. The app counts request and token usage returned by the API. It does not know authoritative remaining quota or reset date, so use each provider's dashboard. Cloud requests include prompt/history, project summary, and up to three selected skill text files; source photos, audio, and video are not uploaded by this feature.

## Local files

Projects and copied media are stored under the user's local application data folder in `MotionStudio/Projects`.

## License

This app source is MIT licensed. Third-party dependencies retain their own licenses.
