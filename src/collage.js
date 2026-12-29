// Second render engine: one large paper sheet, a continuous camera and per-word lyrics.
// A hidden window draws frame t on a canvas; FFmpeg receives the frames through stdin.
const { BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { SIZES } = require('./plan');
const { setupRetro } = require('./retro');
const { setupFilm } = require('./film');

// Runs inside the hidden window.
async function setup(cfg) {
  const { w, h, total, lyrics } = cfg;
  const kinetic = cfg.kinetic;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  for (const f of cfg.fonts) { const face = new FontFace(f.family, `url(${f.url})`, f.desc); await face.load(); document.fonts.add(face); }
  const images = await Promise.all(cfg.photos.map(src => new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error('Foto tidak bisa dibaca.'));
    img.src = src;
  })));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const gg = grain.getContext('2d');
  for (let i = 0; i < 9000; i++) {
    gg.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(60,40,20,.12)';
    gg.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1);
  }
  const paper = g.createPattern(grain, 'repeat');
  const colors = ['#c8553d', '#2f6f73', '#e3a72f', '#53628a'];
  const torn = (bw, bh, color) => {
    const points = [];
    const edge = (x0, y0, x1, y1) => { for (let i = 0; i < 14; i++) points.push([x0 + (x1 - x0) * i / 14 + rnd() * 9 - 4, y0 + (y1 - y0) * i / 14 + rnd() * 9 - 4]); };
    edge(-bw / 2, -bh / 2, bw / 2, -bh / 2); edge(bw / 2, -bh / 2, bw / 2, bh / 2);
    edge(bw / 2, bh / 2, -bw / 2, bh / 2); edge(-bw / 2, bh / 2, -bw / 2, -bh / 2);
    return () => {
      g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetX = 12; g.shadowOffsetY = 16;
      g.beginPath(); points.forEach(p => g.lineTo(p[0], p[1])); g.closePath();
      g.fillStyle = color; g.fill(); g.restore();
    };
  };
  const unit = Math.min(w, h);
  const count = kinetic ? images.length : Math.max(images.length, lyrics.length);
  // Winding grid: the route runs right, drops a row, then runs back.
  const panels = Array.from({ length: count }, (_, i) => ({
    img: images[i % images.length], x: (Math.floor(i / 3) % 2 ? 2 - i % 3 : i % 3) * w * 0.95, y: Math.floor(i / 3) * h * 0.95 + (i % 2) * h * 0.14, angle: (rnd() - 0.5) * 0.14,
    card: torn(w * 0.7, h * 0.6, '#f7f1e3'),
    scraps: [0, 1, 2].map(n => ({ x: (n - 1) * w * 0.34 + rnd() * 60, y: (n % 2 ? 0.34 : -0.34) * h, phase: rnd() * 6, draw: torn(unit * (0.12 + rnd() * 0.16), unit * 0.07, colors[(i + n) % 4]) }))
  }));
  const step = total / panels.length;
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const size = cfg.textSize || unit * (kinetic ? 0.13 : 0.075);
  const lines = lyrics.map((line, n) => {
    const words = line.text.split(/\s+/).filter(Boolean).slice(0, 24);
    const gap = Math.min(0.4, (line.end - line.start) * 0.7 / words.length);
    let x = 0, row = 0;
    const items = words.map((word, i) => {
      const font = `${(n + i) % 4 === 1 ? 'italic 700' : '700'} ${size * ((n + i) % 4 === 2 ? 1.2 : 1)}px ${['Barlow', 'Fraunces', 'Caveat', 'Barlow'][(n + i) % 4]}, sans-serif`;
      g.font = font;
      const bw = g.measureText(word).width + size * 0.5;
      if (x + bw > w * 0.84 && x) { x = 0; row++; }
      const item = { word, font, bw, x, row, at: line.start + i * gap, angle: (rnd() - 0.5) * 0.12, draw: torn(bw, size * 1.25, i % 4 === 2 ? '#1d1b18' : '#fbf6e9'), ink: i % 4 === 2 ? '#fbf6e9' : '#1d1b18' };
      x += bw + size * 0.15;
      return item;
    });
    const widths = [];
    items.forEach(it => { widths[it.row] = it.x + it.bw; });
    return { ...line, items, widths, rows: widths.length };
  });

  const i2 = item => lines.flatMap(l => l.items).indexOf(item);
  // Camera keys [time, x, y, zoom, roll], ported from automatic() in the skill's journey.py.
  const starts = panels.map((_, i) => !kinetic && lines[i] ? (i ? lines[i].start : 0) : i * step);
  const keys = [];
  panels.forEach((p, i) => {
    const begin = starts[i], end = i + 1 < count ? starts[i + 1] : total, d = Math.max(0.1, end - begin);
    const lean = (i % 2 ? -1 : 1) * 0.07, last = i === count - 1;
    const it = lines[i] && lines[i].items[0];
    const u = it ? p.x + (it.x + it.bw / 2 - lines[i].widths[0] / 2) * 0.6 : p.x, v = it ? p.y + h * 0.2 : p.y;
    const hold = Math.min(0.42, d * 0.24), depart = last ? end : end - Math.min(d * 0.23, 0.5);
    keys.push([begin, u, v, 1.6, -p.angle + lean], [begin + hold, u, v, 1.52, -p.angle + lean * 0.65],
      [Math.min(depart - d * 0.05, begin + hold + 0.38), p.x, p.y, 1.02, -p.angle - lean * 0.3], [depart, p.x, p.y, last ? 0.96 : 0.9, -p.angle - lean]);
  });
  const camera = t => {
    let n = 0;
    while (n < keys.length - 2 && keys[n + 1][0] <= t) n++;
    const a = keys[n], b = keys[n + 1], k = ease((t - a[0]) / Math.max(0.001, b[0] - a[0]));
    return a.map((value, j) => value + (b[j] - value) * k);
  };
  window.frame = t => {
    const i = Math.min(panels.length - 1, Math.floor(t / step));
    const a = panels[i], b = panels[Math.min(panels.length - 1, i + 1)];
    const [, cx, cy, zoom, roll] = camera(t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.filter = 'none';
    g.fillStyle = '#d9c7a3'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.scale(zoom, zoom); g.rotate(roll);
    g.translate(-cx, -cy);
    if (kinetic) {
      // Full-bleed photo, darkened, so the type carries the frame.
      g.setTransform(1, 0, 0, 1, 0, 0);
      const s = Math.max(w / a.img.width, h / a.img.height) * (1.04 + 0.08 * ((t % step) / step));
      g.filter = cfg.look;
      g.drawImage(a.img, (w - a.img.width * s) / 2, (h - a.img.height * s) / 2, a.img.width * s, a.img.height * s);
      g.filter = 'none'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, w, h);
    } else {
    g.fillStyle = paper; g.fillRect(-w * 2, -h * 2, w * 7, h * (Math.ceil(count / 3) + 4));
    panels.forEach((p, n) => {
      if (Math.hypot(p.x - cx, p.y - cy) > Math.hypot(w, h) * 1.8) return;
      g.save(); g.translate(p.x, p.y); g.rotate(p.angle);
      p.card();
      const iw = w * 0.64, ih = h * 0.54;
      const s = Math.max(iw / p.img.width, ih / p.img.height);
      g.save(); g.filter = cfg.look;
      g.drawImage(p.img, (p.img.width - iw / s) / 2, (p.img.height - ih / s) / 2, iw / s, ih / s, -iw / 2, -ih / 2, iw, ih);
      g.restore();
      g.fillStyle = 'rgba(232,214,160,.75)'; g.fillRect(-unit * 0.09, -h * 0.315, unit * 0.18, unit * 0.05);
      p.scraps.forEach((scrap, m) => {
        g.save(); g.translate(scrap.x + Math.sin(t * 1.3 + scrap.phase) * 14, scrap.y + Math.cos(t * 1.7 + scrap.phase) * 10);
        g.rotate(Math.sin(t * 0.9 + scrap.phase) * 0.18 + (m - 1) * 0.2); scrap.draw(); g.restore();
      });
      g.restore();
    });
    panels.forEach((p, n) => {
      const l = lines[n];
      if (!l) return;
      g.save(); g.translate(p.x, p.y); g.rotate(p.angle);
      l.items.forEach(it => {
        if (t < it.at) return;
        const q = ease((t - it.at) / 0.18);
        g.save();
        g.translate(-l.widths[it.row] / 2 + it.x + it.bw / 2, h * 0.3 - (l.rows - 1) * size * 0.7 + it.row * size * 1.4);
        g.rotate(it.angle); g.scale(1.3 - 0.3 * q, 1.3 - 0.3 * q); g.globalAlpha = q;
        it.draw(); g.font = it.font; g.fillStyle = it.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(it.word, 0, 0); g.restore();
      });
      g.restore();
    });
    }
    // Lyrics are drawn in screen space so they stay readable while the camera travels.
    g.setTransform(1, 0, 0, 1, 0, 0);
    const line = kinetic && lines.find(l => t >= l.start && t < l.end);
    if (line) line.items.forEach(it => {
      const p = ease((t - it.at) / 0.22);
      if (t < it.at) return;
      const baseY = cfg.position === 'top' ? h * 0.14 : cfg.position === 'center' ? h / 2 - (line.rows - 1) * size * 0.7 : h * 0.86 - (line.rows - 1) * size * 1.4;
      if (kinetic) {
        // Each word enters its own way: from the left, from the right, or slamming in.
        const way = i2(it) % 3;
        g.save();
        g.translate((w - line.widths[it.row]) / 2 + it.x + it.bw / 2 + (way === 2 ? 0 : (way ? 1 : -1) * w * 0.4 * (1 - p)), h / 2 + (it.row - (line.rows - 1) / 2) * size * 1.15);
        const k2 = way === 2 ? 2.2 - 1.2 * p : 1;
        g.scale(k2, k2); g.globalAlpha = p;
        g.font = it.font; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = way === 2 ? '#ffd23f' : '#fff'; g.fillText(it.word, 0, 0);
        g.restore();
        return;
      }
    });
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  };
}

async function renderCollage({ plan, photos, audio, caption, output, ffmpeg, onStart, onFrame }) {
  if (!photos.length) throw new Error('Tambahkan setidaknya satu foto terlebih dahulu.');
  const fps = plan.style === 'collage' ? 60 : 30;
  const fonts = await Promise.all([['Barlow', 'BarlowCondensed_700Bold', 'normal'], ['Fraunces', 'Fraunces_700Bold', 'normal'], ['Fraunces', 'Fraunces_700Bold_Italic', 'italic'], ['Caveat', 'Caveat_700Bold', 'normal']].map(async ([family, file, style]) => ({ family, desc: { weight: '700', style }, url: `data:font/ttf;base64,${(await fs.readFile(path.join(__dirname, 'fonts', `${file}.ttf`))).toString('base64')}` })));
  const [w, h] = SIZES[plan.aspect] || SIZES['1:1'];
  const songStart = audio ? plan.songStart || 0 : 0;
  const total = plan.videoSeconds || (audio && plan.songEnd > songStart ? plan.songEnd - songStart : photos.length * (plan.secondsPerPhoto || 3));
  const lyrics = plan.lyrics?.length ? plan.lyrics : caption.trim() ? [{ start: 0, end: total, text: caption }] : [];
  const sources = await Promise.all(photos.map(async file => {
    const type = { '.png': 'png', '.webp': 'webp', '.gif': 'gif', '.bmp': 'bmp' }[path.extname(file).toLowerCase()] || 'jpeg';
    return `data:image/${type};base64,${(await fs.readFile(file)).toString('base64')}`;
  }));
  const look = { bw: 'grayscale(1)', warm: 'sepia(.25) saturate(1.15)', vintage: 'sepia(.55) contrast(.92)' }[plan.filter] || 'none';

  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, backgroundThrottling: false } });
  let child;
  try {
    await win.loadURL('about:blank');
    const cfg = { fonts, w, h, total, lyrics, photos: sources, look, textSize: plan.textSize, kinetic: plan.style === 'kinetic', position: plan.textPosition };
    await win.webContents.executeJavaScript(`(${plan.style === 'film' ? setupFilm : plan.style === 'retro' ? setupRetro : setup})(${JSON.stringify(cfg)}).then(() => true)`);
    const sound = audio ? ['-ss', String(songStart), '-i', audio, '-map', '0:v', '-map', '1:a', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k'] : [];
    child = spawn(ffmpeg, ['-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0', ...sound, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-t', String(total), '-movflags', '+faststart', '-y', output], { windowsHide: true });
    onStart?.(child);
    let stderr = '';
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-1800); });
    child.stdin.on('error', () => {});
    const closed = new Promise((ok, fail) => { child.on('error', fail); child.on('close', ok); });
    const frames = Math.round(total * fps);
    for (let n = 0; n < frames && child.exitCode === null && !child.killed; n++) {
      const data = await win.webContents.executeJavaScript(`frame(${n / fps})`);
      if (!child.stdin.write(Buffer.from(data, 'base64'))) await Promise.race([once(child.stdin, 'drain'), closed]);
      onFrame?.(n + 1, frames);
    }
    child.stdin.end();
    if (await closed !== 0) throw new Error(stderr || 'Render kolase dibatalkan.');
    return { canceled: false, output, duration: total };
  } finally {
    if (child && child.exitCode === null) child.kill();
    win.destroy();
  }
}

module.exports = { renderCollage };
