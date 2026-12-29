# Motion Studio

Windows desktop MVP for assembling a local photo and music slideshow with editable motion presets. The app keeps project files on the user's PC and exports MP4 locally.

## Development

Requirements: Node.js 22 or newer and npm.

```powershell
npm install
npm start
```

## Build the Windows app

Push to `main`, or run the **Build Windows app** workflow from the Actions tab. A successful build automatically creates or replaces the private rolling Release tagged `latest` and attaches one complete Windows installer, `MotionStudio-Setup.exe`. Download and run that file to install the app. The workflow also uploads the installer as a `MotionStudio-Windows` Actions artifact for 14 days.

The app's **Cek update** button opens the private rolling Release in your browser. Sign in to GitHub to view and download its current installer. The app does not embed a GitHub access token or install updates automatically.

## Current MVP scope

- Import photos, one audio file, and a local video reference.
- Create and save local projects.
- Apply local Lyric Collage, Zoom + Fade, or No Sideways presets.
- Scan `skills/**/SKILL.md` recursively, inspect skill text in the Skill panel, and refresh after adding a skill folder. The packaged app includes skills committed to the repository at build time.
- Sort the Karya collection by Draft, Revisi, or Final; mark each project, keep numbered revision exports, and send deleted projects to the Recycle Bin.
- Apply supported local chat instructions to create a revision and render it automatically when photos are present.
- Show available/total RAM, free disk space, GPU details when Windows exposes them, and a live render ETA.
- Export a square H.264/AAC MP4 slideshow locally.
- Keep source media in the project asset folder.

Skill guides are catalogued as reference documents; the app does not execute arbitrary skill scripts or automatically turn every guide into a rendering workflow. Current render support is a square photo slideshow with centered zoom, fade transitions, optional caption, and optional audio. Lyric timing, beat detection, animated typography, and HyperFrames workflows need explicit implementation before they affect exported video.

## Optional AI APIs

In AI Chat, open **API / Setelan**, enter a provider model ID and API key, and save. The app supports OpenAI, Anthropic, and Gemini API endpoints. API credentials are encrypted with Electron safe storage on Windows. A normal ChatGPT, Claude, or Google account login is not itself an API key. Provider API use can be billed or rate limited under each provider's terms; free access and reset windows are not guaranteed by this app.

You can send a prompt to one selected provider or check **Kirim ke semua API yang sudah disetel sekaligus** to compare up to three. Each response can suggest an implemented preset; click its own Apply button to save a numbered revision and render locally. The app counts request and token usage returned by the API. It does not know authoritative remaining quota or reset date, so use each provider's dashboard. Cloud requests include prompt/history, project summary, and up to three selected skill text files; source photos, audio, and video are not uploaded by this feature.

## Local files

Projects and copied media are stored under the user's local application data folder in `MotionStudio/Projects`.

## License

This app source is MIT licensed. Third-party dependencies retain their own licenses.
