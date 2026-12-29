---
name: lyric-collage-byinternlab
description: Create, revise and extend mixed-media collage lyric videos for uploaded music with adaptive cutouts, colors and type, timed lyrics, and a continuous panning and zooming camera. Use for Lyric-Collage-ByInternlab, $lyric-collage-byinternlab, the former lyric-collage workflow, kolase lirik, preview 5 detik, or continuing an approved music edit.
---

# Lyric-Collage-ByInternlab

Turn the user's actual recording into a playable, synchronized MP4. Respond in their language. Take responsibility for transcription, direction, assets, rendering and checks. Treat each new recording as a new visual story within one recognizable series.

## Decide what to deliver

- For a new song default to a five-second preview, capped at the selected duration. Stop after the preview. Honor any explicit duration, concept-only request, or instruction to go straight to the full video. A short source is the full available recording. Do not loop or invent missing audio.
- Resolve the selected track, start, end and time base. Default to the whole upload. Keep different uploads separate unless a mix is requested. Ask only about a material ambiguity, such as which of two audio versions to use. Seek existing work and assets before requesting a re-upload.
- Keep edits separate by song and revision. For "same art, new camera" retain audio, cues, character, objects and palette. Recompose only to support camera travel. For "too similar" keep the analog print craft but vary the visual metaphor, palette, layout, action and cadence. For "ideas first" offer distinct short directions and wait.
- Treat a correction as authoritative for that recording. Apply it wherever applicable and check spacing again. Respect the scope of a targeted revision. Return a new preview when the approved opening itself needs changes. On "continue", "lanjut full" or equivalent, use the latest clearly selected preview and finish the requested range without another approval round.

## Listen and direct

1. Read references/render.md for setup, project schema, lettering and audio. Read references/direction.md and view references/look.jpg for the print style. Read references/journey.md for the default continuous camera, and references/movement.md plus references/movement.jpg for the approved framing and timing. Consult references/approved-layout.json for a working example of matching panel positions. Treat reference images as guides only. Never paste them or example lyrics into an unrelated video.
2. Analyze the selected range once with scripts/music.py. Listen to the audio itself, including changes in energy, pauses and delivery. Prefer supplied lyrics and corrections. Match them to the selected performance. Transcribe or align the rest by listening, replaying short or slowed extracts as needed. Use the actual remix. Never infer words from beat analysis or substitute generic web lyrics. If vocals remain unclear, ask a focused question quoting the alternatives and time. If audio cannot be heard, request a transcript or time map. Do not fabricate lyrics.
3. Record timed layers in project.json relative to the selection. Subtract the source offset once. Use one to three words per reveal and preserve language, repeated syllables and pickups. Lead a verified vocal by up to 70 ms if helpful. Treat accents and tempo as hints for physical movement. Leave instrumental passages free of new lyrics. Ask about a genuinely uncertain tag if material. Keep its audio when omitting text unless the user explicitly asks for an audio change.
4. Choose a recurring subject, supporting details, and a visual payoff tied to the actual lyric. Change the energy of the motion with the arrangement. Use original photographic cutouts or supplied material with paper edges, offset shadows, tactile textures and hand marks. Animate objects separately. Keep faces and bodies rigid. Vary compositions on repeated lines. Do not settle for text-only slides or reuse story props across unrelated songs.

## Move the camera and render

- Direct one continuous sheet with scripts/journey.py. Use close framing, a pullback to reveal context, a diagonal push to another word, a downward sweep and a lateral move with gentle roll. Let the camera settle for reading. Use the approved preset for a matching route and retime it to vocal anchors, or adapt the same moves with explicit keys or the adaptive path to suit the song. Never assume the preset supplies art or works with arbitrary panel positions. Plan beyond the preview boundary to avoid a jump later.
- For a different reference, inspect the supplied clip when available. If a link fails, report that and use an identified uploaded reference, or request the short segment or a description. Limit changes to requested features. Distinguish an interpretation from an exact match.
- Use scripts/collage.py directly only for deliberately separate pages, rips or iris transitions. Keep all project-specific edits outside the installed package. Prefer a square 1080 × 1080 H.264 MP4 at 60 fps with AAC, stereo for stereo input. Preserve speed, pitch, mix and selected length. Add no branding, extra intro, sound effects or captions outside the design. Other aspect ratios require custom framing and renderer changes, plus a new proof.
- Run the framing check, inspect contact sheets and a moving draft, then review final-resolution frames including landings, fast moves and both ends. Check words against vocals by ear. Verify duration, decoded frames, audio alignment, original language, contrast, glyphs, face clearance and a 6% margin while reading. Use references/recovery.md for errors and revision procedures.

## Preserve and deliver

- Retain source, selection, analysis, assets, per-word timing, seed, camera keys, render code changes and approved MP4 together. Use durable project storage where available. Offer an editable project on request. Do not promise persistence of scratch work.
- For an approved opening, preserve the matching MP4 video stream with journey.py --extend. Check decoded opening frames, the join and the ending. Use the complete original audio once. If the preview came from the middle of a longer requested edit, position it at the correct offset instead of prepending it. Never claim an exact match without comparing.
- Deliver only the requested playable file and any specifically requested extras. Mention consequential uncertainties or deviations. If rendering is blocked, explain the exact limitation, preserve reusable work and distinguish unfinished work from a completed MP4. No automatic publishing, panel updates, messages or external uploads.

## Motion Studio render settings

The desktop app applies only this block; it is an approximation of the guide above.

```motion-studio
style: collage
transition: slideleft
motion: zoom-in
filter: warm
textAnimation: fade-up
textPosition: center
```
