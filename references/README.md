# Skills and reference files

Use this repository layout for the items we discussed:

- `skills/`: copies of skill instructions you are allowed to keep and share with this project. Suggested files include `lagu/SKILL.md`, `fotocici/SKILL.md`, `lyric-collage-byinternlab/SKILL.md`, and `hyperframes-main/` skills you plan to use.
- `presets/`: Motion Studio local preset definitions. `lyric-collage.json` is an initial, limited mapping; it is not a complete implementation of the source skill.
- `references/videos/`: manually added video references.
- `references/images/`: photos or visual references.
- `references/audio/`: audio examples you have rights to share. For songs you only need to use locally, import them in the app instead of committing them here.
- `references/notes/`: written direction, shot lists, lyric timing notes, and other project guidance.

## Adding files manually

Copy files into the right folder on your PC. In GitHub Desktop, review the changed files, write a commit message, then choose **Commit to main** and **Push origin**. Or use GitHub's **Add file → Upload files**. Keep private media and files you don't have permission to share out of the repository.

GitHub blocks individual files larger than 100 MB. Use Git LFS for large shareable assets (with its storage and bandwidth limits), or keep the files locally and import them into Motion Studio. The app's current skill import reads skill metadata for display; it does not execute arbitrary skill scripts or automatically turn every skill into a full editing workflow. A skill needs a local preset or code integration to affect rendering.
