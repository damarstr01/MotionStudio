---
name: make-your-day
description: "Create a landscape photo music edit in the Make Your Day reference style, with animated message bubbles, green portrait collage, rotating CD artwork, social feeds, status cards, a photo library grid and grayscale music cover. Use when the user requests the Make Your Day template or this reference style."
---

# Make Your Day

Render a photo edit matching the visual sequence in `reference/TikTok - Make Your Day_4.mp4`. The reference is 4:3 landscape, 30 fps, 908 frames (30.27 seconds). The bundled renderer exports 1536×1152 at 30 fps.

## Inputs

Use nine or more user-provided photos, ordered for the opening message, green hero, CD thumbnail, portrait, three-person collage, social post and status story. The library uses nine slots. Ten or more photos also give the closing cover a separate image. With fewer photos, ask whether to repeat them and use `--allow-repeat` if approved. Never extract the reference subject as a substitute for the user's photos.

The reference soundtrack is included in `assets/audio/reference-audio.m4a`. A user can supply another track with `--audio`. For a different song, update the preset's title, artist, chat words, disc text and timestamped cues to match the selected audio. Use a copy of `presets/make-your-day.json` and pass `--preset` to preserve the default. Cue times are seconds from the start of the video.

## Render

Use Python with Pillow, NumPy and OpenCV, plus FFmpeg on PATH. Dependencies are listed in `requirements.txt`. The renderer accepts explicit photo paths so originals remain untouched.

```powershell
python "<SKILL_DIR>/scripts/render.py" --photos "photo1.jpg" "photo2.jpg" ... --out "output.mp4"
```

Replace the ellipsis with the remaining photo paths. Add `--allow-repeat` when approved. Optional `--title`, `--artist` and `--handle` override display labels. Use `--preview --out preview.jpg` for a contact sheet. Existing output files are preserved. Supply `--ffmpeg` if FFmpeg is outside PATH.

## Sequence

The opening SMS transitions into a green portrait layout, spin, CD spread, portrait and trio, social post, dark status updates, story, library mosaic and grayscale cover. A second pass changes the disc and photo arrangement. A short end card closes the edit.

Review a preview for crop placement and text readability. The visual cuts use the reference's timings. For a different audio track, review the cue times against the vocals and adjust the preset as needed. The visual transitions remain on the reference schedule.

## Motion Studio render settings

The desktop app applies only this block; it is an approximation of the guide above.

```motion-studio
aspect: 16:9
transition: fade
motion: zoom-in
filter: warm
```
