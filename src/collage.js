// Second render engine: one large paper sheet, a continuous camera and per-word lyrics.
// A hidden window draws frame t on a canvas; FFmpeg receives the frames through stdin.
const { BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { SIZES } = require('./plan');

// Runs inside the hidden window.
async function setup(cfg) {
  const { w, h, total, lyrics } = cfg;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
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
  const panels = images.map((img, i) => ({
    img, x: i * w * 0.85, y: (i % 2 ? 1 : -1) * h * 0.22, angle: (rnd() - 0.5) * 0.14,
    card: torn(w * 0.7, h * 0.6, '#f7f1e3'),
    scraps: [0, 1, 2].map(n => ({ x: (n - 1) * w * 0.34 + rnd() * 60, y: (n % 2 ? 0.34 : -0.34) * h, phase: rnd() * 6, draw: torn(unit * (0.12 + rnd() * 0.16), unit * 0.07, colors[(i + n) % 4]) }))
  }));
  const step = total / panels.length;
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const kinetic = cfg.kinetic;
  const size = cfg.textSize || unit * (kinetic ? 0.13 : 0.075);
  const lines = lyrics.map((line, n) => {
    const words = line.text.split(/\s+/).filter(Boolean).slice(0, 24);
    const gap = Math.min(0.4, (line.end - line.start) * 0.7 / words.length);
    let x = 0, row = 0;
    const items = words.map((word, i) => {
      const font = `${i % 3 === 1 ? 'italic 700' : '900'} ${size}px ${['Impact', 'Georgia', 'Arial Black'][(n + i) % 3]}, sans-serif`;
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
  window.frame = t => {
    const i = Math.min(panels.length - 1, Math.floor(t / step));
    const a = panels[i], b = panels[Math.min(panels.length - 1, i + 1)];
    const move = Math.min(1.2, step * 0.45);
    const k = ease((t - (i + 1) * step + move) / move);
    const mix = (p, q) => p + (q - p) * k;
    const zoom = 1.04 + 0.1 * ((t % step) / step) * (1 - k) - 0.22 * Math.sin(Math.PI * k);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.filter = 'none';
    g.fillStyle = '#d9c7a3'; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2); g.scale(zoom, zoom); g.rotate(-mix(a.angle, b.angle) * 0.7);
    g.translate(-mix(a.x, b.x), -mix(a.y, b.y));
    if (kinetic) {
      // Full-bleed photo, darkened, so the type carries the frame.
      g.setTransform(1, 0, 0, 1, 0, 0);
      const s = Math.max(w / a.img.width, h / a.img.height) * (1.04 + 0.08 * ((t % step) / step));
      g.filter = cfg.look;
      g.drawImage(a.img, (w - a.img.width * s) / 2, (h - a.img.height * s) / 2, a.img.width * s, a.img.height * s);
      g.filter = 'none'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, w, h);
    } else {
    g.fillStyle = paper; g.fillRect(-w * 2, -h * 2, w * (panels.length + 4), h * 4);
    panels.forEach((p, n) => {
      if (Math.abs(n - i) > 2) return;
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
    }
    // Lyrics are drawn in screen space so they stay readable while the camera travels.
    g.setTransform(1, 0, 0, 1, 0, 0);
    const line = lines.find(l => t >= l.start && t < l.end);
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
      g.save();
      g.translate((w - line.widths[it.row]) / 2 + it.x + it.bw / 2, baseY + it.row * size * 1.4 + (1 - p) * 40);
      g.rotate(it.angle); g.scale(1.25 - 0.25 * p, 1.25 - 0.25 * p); g.globalAlpha = p;
      it.draw();
      g.font = it.font; g.fillStyle = it.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(it.word, 0, 0);
      g.restore();
    });
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  };
}

async function renderCollage({ plan, photos, audio, caption, output, ffmpeg, onStart, onFrame }) {
  if (!photos.length) throw new Error('Tambahkan setidaknya satu foto terlebih dahulu.');
  const fps = 30;
  const [w, h] = SIZES[plan.aspect] || SIZES['1:1'];
  const songStart = audio ? plan.songStart || 0 : 0;
  const total = audio && plan.songEnd > songStart ? plan.songEnd - songStart : photos.length * (plan.secondsPerPhoto || 3);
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
    const cfg = { w, h, total, lyrics, photos: sources, look, textSize: plan.textSize, kinetic: plan.style === 'kinetic', position: plan.textPosition };
    await win.webContents.executeJavaScript(`(${setup})(${JSON.stringify(cfg)}).then(() => true)`);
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
