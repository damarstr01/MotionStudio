// Render plan: the single description of what the video should look like.
// Text commands, SKILL.md "motion-studio" blocks and AI replies all end up here.
const TRANSITIONS = ['fade', 'fadeblack', 'fadewhite', 'dissolve', 'wipeleft', 'wiperight', 'slideleft', 'slideright', 'slideup', 'slidedown', 'circleopen', 'cut'];
const MOTIONS = ['zoom-in', 'zoom-out', 'still'];
const ANIMATIONS = ['static', 'fade', 'fade-up'];
const POSITIONS = ['top', 'center', 'bottom'];
const STYLES = ['normal', 'collage', 'kinetic', 'retro', 'film'];
const FILTERS = ['none', 'bw', 'warm', 'vintage'];
const COLORS = ['white', 'black', 'yellow', 'red', 'pink', 'cyan'];
const SIZES = { '1:1': [1080, 1080], '9:16': [1080, 1920], '16:9': [1920, 1080] };

// "75", "1:15" or "01:15.5" -> seconds
function toSeconds(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  const match = String(value ?? '').trim().match(/^(?:(\d{1,3}):)?(\d{1,4}(?:[.,]\d+)?)$/);
  if (!match) return null;
  return Number(match[1] || 0) * 60 + Number(match[2].replace(',', '.'));
}

function clamp(value, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : null;
}

// Keeps only known keys with valid values, so untrusted input (AI, skill files) is safe to render.
function sanitizePlan(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  const pick = (key, list) => { if (list.includes(input[key])) out[key] = input[key]; };
  pick('transition', TRANSITIONS);
  pick('motion', MOTIONS);
  pick('textAnimation', ANIMATIONS);
  pick('textPosition', POSITIONS);
  pick('textColor', COLORS);
  pick('filter', FILTERS);
  pick('style', STYLES);
  if (Object.hasOwn(SIZES, input.aspect)) out.aspect = input.aspect;
  const number = (key, min, max) => { if (input[key] !== undefined && input[key] !== null && input[key] !== '') { const value = clamp(input[key], min, max); if (value !== null) out[key] = value; } };
  number('transitionSeconds', 0.1, 2);
  number('secondsPerPhoto', 0.3, 60);
  number('textSize', 24, 140);
  number('videoSeconds', 1, 600);
  const start = toSeconds(input.songStart);
  const end = toSeconds(input.songEnd);
  if (start !== null) out.songStart = start;
  if (end !== null && end > (start || 0)) out.songEnd = end;
  if (typeof input.caption === 'string') out.caption = input.caption.slice(0, 500);
  if (Array.isArray(input.lyrics)) {
    const lyrics = input.lyrics.slice(0, 200)
      .map(line => ({ start: toSeconds(line?.start), end: toSeconds(line?.end), text: String(line?.text || '').trim().slice(0, 200) }))
      .filter(line => line.start !== null && line.end !== null && line.end > line.start && line.text)
      .sort((a, b) => a.start - b.start);
    out.lyrics = lyrics;
  }
  return out;
}

const TIME = String.raw`(\d{1,3}:\d{1,2}(?:[.,]\d+)?|\d{1,4}(?:[.,]\d+)?)`;
const SEP = String.raw`\s*(?:-|–|—|sampai|sampe|s\/d|to)\s*`;
const LYRIC_LINE = new RegExp(String.raw`^\s*\[?${TIME}${SEP}${TIME}\]?\s*[:|]?\s+(\S.*)$`, 'i');

// Understands plain Indonesian/English commands without any API.
function parseCommand(text) {
  const plan = {};
  const notes = [];
  const lyrics = [];
  const rest = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[•●▪◦‣*]|-(?=\s))\s*/, '');
    const lyric = line.match(LYRIC_LINE);
    const caption = line.match(/^\s*(?:teks|text|caption|tulisan)\s*[:=]\s*(.*)$/i);
    if (lyric && toSeconds(lyric[2]) > toSeconds(lyric[1])) lyrics.push({ start: toSeconds(lyric[1]), end: toSeconds(lyric[2]), text: lyric[3] });
    else if (caption) plan.caption = caption[1].trim().replace(/^["']|["']$/g, '');
    else rest.push(line);
  }
  if (lyrics.length) { plan.lyrics = lyrics; notes.push(`${lyrics.length} baris lirik bertimestamp`); }
  if (plan.caption !== undefined) notes.push(plan.caption ? `teks "${plan.caption}"` : 'teks dihapus');

  let command = rest.join(' ').toLowerCase();
  const take = (regex) => { const match = command.match(regex); if (match) command = command.replace(match[0], ' '); return match; };
  const set = (key, value, note) => { plan[key] = value; notes.push(note); };

  if (take(/(hapus|tanpa|buang)\s+(semua\s+)?(lirik|teks|caption)/)) { plan.caption = ''; plan.lyrics = []; notes.push('teks & lirik dihapus'); }

  const perPhoto = take(new RegExp(String.raw`(\d+(?:[.,]\d+)?)\s*(?:detik|dtk|s)\s*(?:per|\/|tiap|setiap)\s*(?:foto|gambar)`))
    || take(/(?:per|tiap|setiap)\s*(?:foto|gambar)\s*(\d+(?:[.,]\d+)?)\s*(?:detik|dtk|s)\b/);
  if (perPhoto) set('secondsPerPhoto', Number(perPhoto[1].replace(',', '.')), `${perPhoto[1]} detik per foto`);

  const videoLength = take(/(?:durasi(?:\s+video(?:\s*nya)?)?|video(?:\s*nya)?(?:\s+durasi)?|panjang\s+video(?:\s*nya)?)\s*(?:jadi\s+|sekitar\s+)?(\d+(?:[.,]\d+)?)\s*(?:detik|dtk|s)\b/);
  if (videoLength) set('videoSeconds', Number(videoLength[1].replace(',', '.')), `durasi video ${videoLength[1]} detik`);

  const transSeconds = take(/(?:durasi\s+)?transisi\s+(\d+(?:[.,]\d+)?)\s*(?:detik|dtk|s)\b/);
  if (transSeconds) set('transitionSeconds', Number(transSeconds[1].replace(',', '.')), `transisi ${transSeconds[1]} detik`);

  const range = take(new RegExp(String.raw`(?:(?:potong\s+)?(?:lagu|musik|audio)\s*(?:dari|mulai)?\s*|(?:dari\s+)?(?:menit|detik)(?:\s+ke)?\s+|dari\s+)?${TIME}${SEP}(?:(?:menit|detik)(?:\s+ke)?\s+)?${TIME}`));
  if (range && toSeconds(range[2]) > toSeconds(range[1])) {
    plan.songStart = toSeconds(range[1]); plan.songEnd = toSeconds(range[2]);
    notes.push(`lagu ${range[1]} sampai ${range[2]}`);
  }
  if (take(/(lagu\s+(full|penuh|utuh)\s+dari\s+awal|hapus\s+potongan(\s+lagu)?)/)) { plan.songStart = null; plan.songEnd = null; notes.push('potongan lagu dihapus'); }

  const aspect = take(/\b(9\s*:\s*16|16\s*:\s*9|1\s*:\s*1|vertikal|portrait|tiktok|reels?|landscape|horizontal|youtube|kotak|square)\b/);
  if (aspect) {
    const key = /9\s*:\s*16|vertikal|portrait|tiktok|reel/.test(aspect[1]) ? '9:16' : /16\s*:\s*9|landscape|horizontal|youtube/.test(aspect[1]) ? '16:9' : '1:1';
    set('aspect', key, `rasio ${key}`);
  }

  const transitions = [
    [/fade\s*(hitam|black)/, 'fadeblack'], [/(fade\s*(putih|white)|flash)/, 'fadewhite'], [/dissolve|larut/, 'dissolve'],
    [/(wipe|sapu)\s*(kanan|right)/, 'wiperight'], [/wipe|sapu/, 'wipeleft'],
    [/(slide|geser)\s*(atas|up)/, 'slideup'], [/(slide|geser)\s*(bawah|down)/, 'slidedown'],
    [/transisi\s*(slide|geser)\s*(kanan|right)|slide\s*(kanan|right)/, 'slideright'], [/transisi\s*(slide|geser)|slide\s*(kiri|left)?\b/, 'slideleft'],
    [/lingkaran|circle|bulat/, 'circleopen'], [/(hard\s*)?cut\b|tanpa transisi|langsung ganti/, 'cut'], [/(transisi\s*)?fade(?![\s-]*(up|in|masuk|dari))/, 'fade']
  ];
  const textFade = take(/(teks|text|lirik|caption)\s+(fade[\s-]*up|muncul\s+dari\s+bawah|fade\s*(in|masuk)?|diam)/);
  if (textFade) set('textAnimation', /up|bawah/.test(textFade[2]) ? 'fade-up' : /diam/.test(textFade[2]) ? 'static' : 'fade', `animasi teks: ${textFade[2]}`);
  else if (take(/fade[\s-]*up/)) set('textAnimation', 'fade-up', 'teks fade-up');
  // Matched without consuming, so a colour or size between "teks" and the position is still read below.
  const position = command.match(/(teks|text|lirik|caption)\s+(?:(?:warna\s+)?(?:putih|hitam|kuning|merah|pink|cyan|besar|gede|kecil|sedang)\s+)*(di\s*)?(atas|tengah|bawah)/);
  if (position) set('textPosition', { atas: 'top', tengah: 'center', bawah: 'bottom' }[position[3]], `teks di ${position[3]}`);
  const color = take(/(teks|text|lirik|caption)\s+(warna\s+)?(putih|hitam|kuning|merah|pink|cyan)/);
  if (color) set('textColor', { putih: 'white', hitam: 'black', kuning: 'yellow', merah: 'red', pink: 'pink', cyan: 'cyan' }[color[3]], `teks ${color[3]}`);
  const size = take(/(teks|text|lirik|caption)\s+(besar|gede|kecil|sedang)/);
  if (size) set('textSize', { besar: 80, gede: 80, kecil: 40, sedang: 58 }[size[2]], `teks ${size[2]}`);

  if (take(/(tanpa|hapus)\s+(kolase|collage)/)) set('style', 'normal', 'tanpa kolase');
  else if (take(/kinetic(\s*typography)?|kinetik/)) set('style', 'kinetic', 'gaya kinetic typography');
  else if (take(/template\s*3\b|referensi\s*3\b/)) set('style', 'film', 'template film polaroid');
  else if (take(/(template\s*)?(kaset|referensi\s*6)\b/)) set('style', 'retro', 'template retro kaset');
  else if (take(/kolase|collage/)) set('style', 'collage', 'gaya kolase');

  if (take(/zoom\s*(out|keluar|menjauh)/)) set('motion', 'zoom-out', 'kamera zoom out');
  else if (take(/(tanpa|jangan|no)\s*(ada\s*)?(zoom|gerak)|diam\s*aja|foto\s+diam/)) set('motion', 'still', 'foto diam');
  else if (take(/zoom(\s*(in|masuk))?/)) set('motion', 'zoom-in', 'kamera zoom in');

  const transition = transitions.find(([regex]) => take(regex));
  if (transition) set('transition', transition[1], `transisi ${transition[1]}`);

  if (take(/hitam\s*putih|black\s*(and|&)?\s*white|monokrom/)) set('filter', 'bw', 'filter hitam putih');
  else if (take(/vintage|jadul|retro/)) set('filter', 'vintage', 'filter vintage');
  else if (take(/warm|hangat/)) set('filter', 'warm', 'filter hangat');
  else if (take(/(tanpa|hapus)\s*filter|warna\s+asli/)) set('filter', 'none', 'tanpa filter');

  const beats = take(/(?:sesuai|ikut|sync(?:\s*ke)?)\s*beat|(\d)\s*beat(?:\s*per\s*foto)?/);
  if (beats) { plan.beatsPerPhoto = Number(beats[1]) || 2; notes.push(`durasi foto ikut beat (${plan.beatsPerPhoto} beat)`); }

  return { plan, notes };
}

// Turns an FFmpeg log (with showinfo scene cuts) of a reference video into settings.
function referenceSettings(log) {
  const out = {};
  const size = log.match(/Video: .*?, (\d{2,5})x(\d{2,5})/);
  if (size) {
    let ratio = size[1] / size[2];
    if (/rotation of -?(90|270)/.test(log)) ratio = 1 / ratio;
    out.aspect = ratio < 0.8 ? '9:16' : ratio > 1.3 ? '16:9' : '1:1';
  }
  const time = log.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const cuts = (log.match(/pts_time:/g) || []).length;
  if (time && cuts) {
    const duration = Math.min(120, Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]));
    out.secondsPerPhoto = clamp(duration / (cuts + 1), 0.3, 60);
    out.transition = 'cut';
  }
  return out;
}

// A SKILL.md can carry render settings in a fenced block:
// ```motion-studio
// transition: wipeleft
// ```
function parseSkillBlock(markdown) {
  const block = String(markdown || '').match(/^```motion-studio[ \t]*\r?\n([\s\S]*?)^```/m);
  if (!block) return {};
  const raw = {};
  for (const line of block[1].split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z]+)\s*:\s*(.+?)\s*$/);
    if (match) raw[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return sanitizePlan(raw);
}

const ffPath = value => String(value).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "'\\''");

function wrapText(text, maxChars) {
  return String(text).split(/\r?\n/).map(paragraph => {
    const lines = [''];
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const last = lines[lines.length - 1];
      if (last && (last + ' ' + word).length > maxChars) lines.push(word);
      else lines[lines.length - 1] = last ? `${last} ${word}` : word;
    }
    return lines.join('\n');
  }).join('\n');
}

// Pure function: returns FFmpeg arguments plus the text files that must be written first.
function buildRender({ plan = {}, photos, audio, caption = '', textDir, output, fontFile }) {
  if (!photos?.length) throw new Error('Tambahkan setidaknya satu foto terlebih dahulu.');
  const fps = 30;
  const [w, h] = SIZES[plan.aspect] || SIZES['1:1'];
  const count = photos.length;
  const transition = plan.transition || 'fade';
  const songStart = audio ? (plan.songStart || 0) : 0;
  const targetLength = plan.videoSeconds || (audio && plan.songEnd > songStart ? plan.songEnd - songStart : null);
  let fade = transition === 'cut' || count < 2 ? 0 : (plan.transitionSeconds || 0.45);
  let seconds = plan.secondsPerPhoto || 3;
  if (targetLength) {
    // The chosen song range decides the video length; photos share it evenly.
    fade = Math.min(fade, targetLength / count / 2);
    seconds = (targetLength + (count - 1) * fade) / count;
  } else fade = Math.min(fade, seconds / 2);
  // Work in whole frames so that xfade offsets always match the real clip lengths.
  const fadeFrames = Math.round(fade * fps);
  const totalFrames = targetLength ? Math.round(targetLength * fps) : null;
  const clipFrames = Math.max(fadeFrames + 1, targetLength ? Math.ceil((totalFrames + (count - 1) * fadeFrames) / count) : Math.round(seconds * fps));
  const total = (totalFrames || count * clipFrames - (count - 1) * fadeFrames) / fps;
  const clipSeconds = clipFrames / fps;

  const motion = plan.motion || 'zoom-in';
  const zoom = motion === 'still' ? '1' : motion === 'zoom-out' ? 'max(1.08-0.00035*on,1)' : 'min(1+0.00035*on,1.08)';
  const look = { bw: ',hue=s=0', warm: ',colorbalance=rs=0.08:bs=-0.08', vintage: ',curves=preset=vintage' }[plan.filter] || '';

  const args = [];
  for (const photo of photos) args.push('-loop', '1', '-framerate', String(fps), '-t', String(clipSeconds), '-i', photo);
  if (audio) args.push('-ss', String(songStart), '-i', audio);

  const collage = plan.style === 'collage';
  const even = value => Math.round(value / 2) * 2;
  const [cw, ch] = [even(w * 0.76), even(h * 0.66)];
  const border = even(w * 0.025);
  // Collage: each photo becomes a tilted paper card on a paper-coloured sheet.
  const prepare = i => collage
    ? `[${i}:v]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},setsar=1,pad=${cw + border * 2}:${ch + border * 2}:${border}:${border}:color=white,format=rgba,rotate=${i % 2 ? 0.05 : -0.05}:ow=rotw(0.05):oh=roth(0.05):c=none[card${i}];color=c=0x${['d9c7a3', 'c9d3c0', 'd8b7ad'][i % 3]}:s=${w}x${h}:r=${fps}:d=${clipSeconds}[paper${i}];[paper${i}][card${i}]overlay=(W-w)/2:(H-h)/2:shortest=1,`
    : `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},`;

  const filters = photos.map((_photo, i) =>
    `${prepare(i)}zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${w}x${h}:fps=${fps},trim=end_frame=${clipFrames},setpts=PTS-STARTPTS,fps=${fps},setsar=1${look},format=yuv420p[v${i}]`);
  let current = 'v0';
  if (count > 1 && !fadeFrames) {
    filters.push(`${photos.map((_p, i) => `[v${i}]`).join('')}concat=n=${count}:v=1:a=0[joined]`);
    current = 'joined';
  } else {
    for (let i = 1; i < count; i++) {
      const offset = (i * (clipFrames - fadeFrames)) / fps;
      filters.push(`[${current}][v${i}]xfade=transition=${transition === 'cut' ? 'fade' : transition}:duration=${fadeFrames / fps}:offset=${offset}[mix${i}]`);
      current = `mix${i}`;
    }
  }

  const textFiles = [];
  const lyrics = plan.lyrics || [];
  // Timed lyrics replace the always-on caption.
  const texts = lyrics.length ? lyrics.filter(line => line.start < total) : caption.trim() ? [{ start: 0, end: total, text: caption }] : [];
  const fontSize = plan.textSize || 58;
  // Collage reveals the words one by one within the first 70% of each line.
  const shown = !collage ? texts : texts.flatMap(line => {
    const words = line.text.split(/\s+/).filter(Boolean).slice(0, 40);
    const end = Math.min(line.end, total);
    const step = Math.min(0.4, (end - line.start) * 0.7 / words.length);
    return words.map((_word, n) => ({ start: line.start + n * step, end: n === words.length - 1 ? end : line.start + (n + 1) * step, text: words.slice(0, n + 1).join(' ') }));
  });
  const baseY = { top: 'h*0.12', center: '(h-text_h)/2', bottom: 'h*0.80-text_h/2' }[plan.textPosition] || 'h*0.80-text_h/2';
  shown.forEach((line, i) => {
    const file = `${textDir}/text-${i}.txt`;
    textFiles.push({ file, text: wrapText(line.text, Math.max(8, Math.floor(w / (fontSize * 0.55)))) });
    const animation = plan.textAnimation || 'static';
    const progress = `min(max((t-${line.start})/0.4\\,0)\\,1)`;
    const motionPart = animation === 'static' ? `:y=${baseY}`
      : animation === 'fade' ? `:y=${baseY}:alpha='${progress}'`
        : `:y='${baseY}+50*(1-${progress})':alpha='${progress}'`;
    const font = fontFile ? `fontfile='${ffPath(fontFile)}':` : '';
    const label = `text${i}`;
    filters.push(`[${current}]drawtext=${font}textfile='${ffPath(file)}':expansion=none:fontcolor=${plan.textColor || 'white'}:fontsize=${fontSize}:line_spacing=8:shadowcolor=black@0.7:shadowx=2:shadowy=2:x=(w-text_w)/2${motionPart}:enable='between(t\\,${line.start}\\,${Math.min(line.end, total)})'[${label}]`);
    current = label;
  });

  if (audio) filters.push(`[${count}:a]apad,atrim=duration=${total},asetpts=PTS-STARTPTS[aout]`);
  args.push('-filter_complex', filters.join(';'), '-map', `[${current}]`);
  if (audio) args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '192k');
  else args.push('-an');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', String(fps), '-t', String(total), '-movflags', '+faststart', '-y', output);
  return { args, textFiles, total, fps, secondsPerPhoto: clipSeconds, width: w, height: h };
}

module.exports = { toSeconds, sanitizePlan, parseCommand, parseSkillBlock, referenceSettings, buildRender, TRANSITIONS, MOTIONS, ANIMATIONS, POSITIONS, FILTERS, STYLES, COLORS, SIZES };
