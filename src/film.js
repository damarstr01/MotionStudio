// Template 3: bright film/polaroid lyric video. Runs inside the hidden render window.
async function setupFilm(cfg) {
  const { w, h, total } = cfg;
  for (const f of cfg.fonts) { const face = new FontFace(f.family, `url(${f.url})`, f.desc); await face.load(); document.fonts.add(face); }
  const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Foto tidak bisa dibaca.')); i.src = src; });
  const all = await Promise.all(cfg.photos.map(load));
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  // A picture with transparent corners is a cutout; everything else is a normal photo.
  const isCutout = img => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 32);
    return [[0, 0], [31, 0], [0, 31], [31, 31]].filter(([a, b]) => x.getImageData(a, b, 1, 1).data[3] < 20).length >= 2;
  };
  const cuts = all.filter(isCutout);
  const photos = all.filter(i => !cuts.includes(i));
  if (!photos.length) photos.push(...cuts);
  const u = Math.min(w, h);
  const photo = i => photos[i % photos.length];
  const cover = (img, x, y, bw, bh) => {
    const s = Math.max(bw / img.width, bh / img.height);
    g.drawImage(img, (img.width - bw / s) / 2, (img.height - bh / s) / 2, bw / s, bh / s, x, y, bw, bh);
  };
  const text = (s, x, y, size, font, color, max = w * 0.9) => {
    g.font = `700 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y, max);
  };
  const card = (img, x, y, bw, angle) => {
    g.save(); g.translate(x, y); g.rotate(angle);
    g.shadowColor = 'rgba(60,30,30,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
    g.fillStyle = '#fff'; g.fillRect(-bw / 2, -bw * 0.4, bw, bw * 0.8); g.shadowColor = 'transparent';
    cover(img, -bw * 0.45, -bw * 0.35, bw * 0.9, bw * 0.62); g.restore();
  };
  const strip = (x, y, angle, shift, start) => {
    const cell = u * 0.3;
    g.save(); g.translate(x, y); g.rotate(angle);
    g.fillStyle = '#1a1214'; g.fillRect(-cell * 6, -cell * 0.6, cell * 12, cell * 1.2);
    for (let i = -6; i < 6; i++) {
      const left = i * cell + (shift % cell);
      cover(photo(start + i + 60 - Math.floor(shift / cell)), left + cell * 0.05, -cell * 0.42, cell * 0.9, cell * 0.84);
      g.fillStyle = '#fff';
      for (let k = 0; k < 4; k++) { g.fillRect(left + k * cell / 4, -cell * 0.55, cell / 9, cell * 0.08); g.fillRect(left + k * cell / 4, cell * 0.47, cell / 9, cell * 0.08); }
    }
    g.restore();
  };
  const person = (n, zoom, k) => {
    const img = cuts[n % cuts.length];
    const s = Math.min(w * 0.8 / img.width, h * 0.92 / img.height) * zoom;
    g.drawImage(img, w / 2 - img.width * s / 2 + (1 - k) * w * 0.08, h - img.height * s, img.width * s, img.height * s);
  };
  const order = ['stand', 'pair', 'cross', 'polaroid', 'desk', 'words', 'reel', 'stand', 'pair', 'cross', 'blue', 'desk', 'words', 'reel'];
  const lines = cfg.lyrics;
  const count = lines.length || order.length;
  const starts = Array.from({ length: count }, (_, i) => lines.length ? (i ? lines[i].start : 0) : i * total / count);
  const ease = v => { const k = Math.max(0, Math.min(1, v)); return 1 - (1 - k) ** 3; };
  window.frame = t => {
    let i = 0;
    while (i < count - 1 && starts[i + 1] <= t) i++;
    const local = t - starts[i], d = Math.max(0.1, (starts[i + 1] ?? total) - starts[i]);
    const p = local / d, k = ease(local / 0.45);
    let scene = order[i % order.length];
    if (!cuts.length && ['stand', 'pair', 'blue'].includes(scene)) scene = 'polaroid';
    const line = lines[i] && t < lines[i].end ? lines[i].text : '';
    const words = line.split(/\s+/).filter(Boolean);
    const shown = words.slice(0, Math.ceil(local / Math.min(0.35, d * 0.6 / (words.length || 1)))).join(' ');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    g.fillStyle = '#fdfaf7'; g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2 + (1 - k) * w * 0.12, h / 2); g.scale(1 + p * 0.06, 1 + p * 0.06); g.translate(-w / 2, -h / 2);
    if (scene === 'stand' || scene === 'pair' || scene === 'blue') {
      if (scene !== 'stand') text(shown.toUpperCase(), w / 2, h * 0.22, u * 0.17, 'Barlow', scene === 'blue' ? '#6bbbd6' : '#6d2f3c');
      person(scene === 'stand' ? 0 : scene === 'pair' ? 1 : 2, scene === 'blue' ? 1 + 0.9 * (1 - ease(local / 0.8)) : 1, k);
      if (scene === 'stand') text(shown, w * 0.26, h * 0.82, u * 0.065, 'Barlow', '#7a5a48', w * 0.45);
    } else if (scene === 'cross') {
      strip(w * 0.2, h * 0.14, -0.55, t * u * 0.16, i); strip(w * 0.8, h * 0.14, 0.55, -t * u * 0.16 + u * 9, i + 3); strip(w / 2, h * 0.92, -0.08, t * u * 0.2, i + 5);
      text(shown.toUpperCase(), w / 2, h / 2, u * 0.13, 'Barlow', '#161012', w * 0.7);
    } else if (scene === 'polaroid') {
      card(photo(i), w * 0.28, h / 2 + (1 - k) * h * 0.2, u * 0.55, -0.08);
      text(shown, w * 0.7, h / 2, u * 0.11, 'Caveat', '#8a6a5a', w * 0.45);
    } else if (scene === 'desk') {
      g.fillStyle = '#d8d2c8'; g.fillRect(-w, -h, w * 3, h * 3);
      g.strokeStyle = 'rgba(90,80,70,.2)'; for (let y = 0; y < h; y += u * 0.06) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      card(photo(i + 1), w * 0.12, h * 0.25, u * 0.4, -0.3); card(photo(i + 2), w * 0.9, h * 0.78, u * 0.4, 0.25);
      card(photo(i), w / 2, h / 2, Math.min(w * 0.7, u * 1.05), -0.04 + p * 0.04);
      text(shown, w * 0.62, h * 0.82, u * 0.1, 'Caveat', '#fff');
    } else if (scene === 'words') {
      g.globalAlpha = 0.18;
      [[0.14, 0.14], [0.85, 0.2], [0.18, 0.85], [0.84, 0.82]].forEach(([x, y], n) => text(line.toUpperCase(), w * x + Math.sin(t + n) * 20, h * y, u * 0.08, 'Barlow', '#6d2f3c', w * 0.34));
      g.globalAlpha = 1;
      const half = Math.ceil(words.length / 2), seen = shown ? shown.split(' ') : [];
      text(seen.slice(0, half).join(' ').toUpperCase(), w / 2, h * 0.43, u * 0.16, 'Barlow', '#3d1220');
      text(seen.slice(half).join(' ').toUpperCase(), w / 2, h * 0.59, u * 0.16, 'Barlow', '#3d1220');
    } else {
      [0.15, 0.85].forEach((x, n) => strip(w * x, h / 2, Math.PI / 2 + 0.08, (n ? -1 : 1) * t * u * 0.12 + u * 9, i + n * 2));
      text(shown, w / 2, h / 2, u * 0.11, 'Caveat', '#5a2e24', w * 0.42);
    }
    g.restore();
    for (let n = 0; n < 36; n++) {
      g.fillStyle = scene === 'blue' ? (n % 2 ? '#4f86c6' : '#6fcf80') : (n % 2 ? '#f2b8b0' : '#e8c98a'); g.globalAlpha = 0.45;
      g.beginPath(); g.arc((n * 197 + Math.sin(t + n) * 30) % w, (n * 131 + t * (20 + n % 5 * 9)) % h, 3 + n % 6, 0, 7); g.fill();
    }
    g.globalAlpha = 1 - ease(local / 0.25); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  };
}

module.exports = { setupFilm };
