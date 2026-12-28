# Motion Studio

Windows desktop MVP for assembling a local photo and music slideshow with editable motion presets. The app keeps project files on the user's PC and exports MP4 locally.

## Development

Requirements: Node.js 22 or newer and npm.

```powershell
npm install
npm start
```

## Build the Windows app

Push to `main`, or run the **Build Windows app** workflow from the Actions tab. Download and extract the `MotionStudio-Windows` artifact from the completed workflow, then open `Motion Studio.exe`.

## Current MVP scope

- Import photos, one audio file, and a local video reference.
- Create and save local projects.
- Apply local Zoom + Fade or No Sideways presets.
- Export a square H.264/AAC MP4 slideshow locally.
- Keep source media in the project asset folder.

The initial build does not yet integrate cloud AI or parse arbitrary agent skill scripts. HyperFrames skill rules can be mapped into additional declarative presets as the editor grows.

## Local files

Projects and copied media are stored under the user's local application data folder in `MotionStudio/Projects`.

## License

This app source is MIT licensed. Third-party dependencies retain their own licenses.
