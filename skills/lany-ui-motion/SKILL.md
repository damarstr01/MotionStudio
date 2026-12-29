---
name: lany-ui-motion
description: Create square motion typography videos in the provided contoh-lany visual style, with animated chat bubbles, dark social posts, layered Mac windows, photo collages and bold kinetic type. Use when the user asks for LANY-style UI motion edits or this reference style.
---

# LANY UI motion

Use [the original reference video](references/contoh-lany.mp4) for visual comparison. Create a 1:1 video with the visual sequence described in [the scene guide](references/scenes.md). Use user-provided photos, text and optional audio. Keep originals untouched. The reference establishes composition and timing; do not extract its subject or reuse its soundtrack as a default.

## Inputs

Collect the photo paths, display name and handle, chat messages, lyric phrases with start times, and optional audio file and start offset. Use the user's requested duration and cue times. If lyrics or audio timing are missing, ask for them when synchronization is required. Do not invent song lyrics. For a visual-only preview, use neutral placeholder cards and silence.

## Render

The script uses Pillow and FFmpeg. Install Pillow in the active environment and ensure `ffmpeg` is on PATH. Read `template/config.json` for the editable scene settings. Copy the config to a writable project folder and supply absolute photo and audio paths. Cue times are seconds from the beginning of the output.

Each cue has the form `{"start": 6.0, "end": 7.2, "text": "user-provided text"}`. The end is optional. Set `display_words` to the short words used for the tweet and typography scenes. Set `audio_start` to the desired offset in the supplied audio file.

```powershell
python "<SKILL_DIR>/scripts/render.py" --config "project/config.json" --out "project/video.mp4"
```

Use `--preview "project/contact.jpg"` to inspect keyframes before rendering. Use `--ffmpeg <path>` when needed. The renderer refuses to overwrite existing output. The default is 25 seconds at 30 fps and 1080×1080. `--size` changes the square export size.

Review the contact sheet and final playback for face crops, text overflow, scene boundaries and audio alignment. The built-in motion is an approximation of the reference. Adjust cue times and framing to the actual track and photos.

## Motion Studio render settings

The desktop app applies only this block; it is an approximation of the guide above.

```motion-studio
aspect: 1:1
transition: slideup
textAnimation: fade-up
textPosition: center
```
