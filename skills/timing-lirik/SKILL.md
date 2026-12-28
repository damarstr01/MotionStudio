---
name: timing-lirik
description: Analyze the latest user-supplied song audio for lyric phrase timestamps and musical beat markers. Use when the user asks to time lyrics to an MP3 or prepare vocal/beat cues for a lyric animation. Produces timing data only.
---

# Timing Lirik

Use the timing workflow concept from expectations-lyric-edit as inspiration. Analyze the actual supplied song independently. Never reuse Olivia Rodrigo template timestamps, lyrics, BPM, or fixed scene lengths.

## Inputs

Use the most recently uploaded or explicitly selected local audio file. Honor the requested time range and lyrics if supplied. If no range is specified, analyze the entire file. If the source is ambiguous or unavailable, identify the missing input. Keep audio local.

## Workflow

1. Inspect duration and sample rate with ffprobe. Record the source filename, selected start/end in source seconds, and any playback offset.
2. Analyze vocals using an available local transcription tool. If user-provided lyrics exist, align those words to the vocal audio. Singing recognition can mishear words. Flag uncertain matches and do not invent missing lyrics. If no transcription tool is available, explain the limitation and provide a way to supply timed lyrics or install a local model with permission.
3. Detect musical onsets and estimate BPM and beat phase using a local audio analysis tool when available. Beat timing is independent of vocal timing. Mark uncertain BPM or beats as estimates. Do not force words onto beats.
4. Produce phrase start/end timestamps in source time and clip-relative time. Add word-level timestamps only when alignment supports them. Preserve pauses and avoid overlapping phrases unless the vocals overlap.
5. Suggest animation cue times tied to vocal onsets and musical accents. Specify cue type, start, end and optional emphasis. Leave visual execution to the caller. Never render a video unless requested.
6. Check chronological ordering, boundaries and offset arithmetic. Separate automatic estimates from manually verified timing. If possible review the relevant audio and adjust uncertain boundaries.

## Output

Return a concise timestamp table and, when requested or useful for an editor, save SRT plus JSON. Use milliseconds for interchange. In JSON include source, clip_start_s, clip_end_s, timing_confidence, bpm (nullable), beat_times_s and cues. Each cue has text, source_start_s, source_end_s, clip_start_s, clip_end_s, and optional animation_cues. State whether beat_times_s use source or clip time. Frame numbers, when requested, are round(clip_seconds * fps).

For lyric animation, suggest word reveal, mask, scale or emphasis on the measured vocal timing. The downstream animator may be JavaScript Animation, Kinetic Typography, or another tool. Never claim automatic transcript timestamps are exact word alignment.
