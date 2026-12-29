// Template 6: cream paper, cassette, vinyl, guitar, red string, word-by-word lyrics and polaroids.
// Runs inside the hidden render window, so the function must be self-contained.
async function setupRetro(cfg) {
  const { w, h, total, lyrics } = cfg;
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  for (const f of cfg.fonts) { const face = new FontFace(f.family, `url(${f.url})`, f.desc); await face.load(); document.fonts.add(face); }
  const images = await Promise.all(cfg.photos.map(src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('Foto tidak bisa dibaca.')); i.src = src; })));
  const u = Math.min(w, h), RED = '#8c2130', INK = '#181513', CREAM = '#ece2cc';
  const ease = x => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const box = (x, y, bw, bh, color, r = 0) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, bw, bh, r); g.fill(); };
  const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const text = (s, x, y, px, color, family = 'Barlow', italic = '') => { g.fillStyle = color; g.font = `${italic} 700 ${px}px ${family}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const at = (x, y, angle, scale, draw) => { g.save(); g.translate(x, y); g.rotate(angle); g.scale(scale, scale); draw(); g.restore(); };
  const vinyl = spin => { disc(0, 0, u * .34, '#1d1a19'); g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1.5; for (let r = .15; r < .33; r += .018) { g.beginPath(); g.arc(0, 0, u * r, 0, 7); g.stroke(); } g.rotate(spin); disc(0, 0, u * .12, RED); text('MONO', 0, -u * .065, u * .03, CREAM); disc(0, 0, u * .012, CREAM); };
  const cassette = spin => {
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 16; g.shadowOffsetY = 12; box(-u * .39, -u * .25, u * .78, u * .5, INK, u * .03); g.shadowColor = 'transparent';
    box(-u * .35, -u * .215, u * .7, u * .35, '#f4ecd8', u * .012);
    ['#e3a72f', '#cf6a2c', RED, '#274b63'].forEach((c, i) => box(-u * .35, -u * .09 + i * u * .035, u * .7, u * .035, c));
    box(-u * .23, -u * .075, u * .46, u * .12, INK, u * .06);
    for (const x of [-u * .15, u * .15]) at(x, -u * .015, spin, 1, () => { disc(0, 0, u * .045, CREAM); disc(0, 0, u * .022, INK); for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); box(-u * .006, u * .015, u * .012, u * .022, INK); } });
    box(-u * .07, -u * .045, u * .14, u * .06, '#6b5138');
    text('A', -u * .3, -u * .165, u * .06, RED); text('STEREO  /  NORMAL POSITION     C 60', 0, u * .1, u * .028, INK);
    for (const x of [-u * .2, -u * .07, u * .07, u * .2]) disc(x, u * .19, u * .014, '#4a4440');
  };
  const guitar = () => { box(-u * .012, -u * .2, u * .024, u * .2, '#6b4428'); box(-u * .025, -u * .235, u * .05, u * .045, INK, 4); disc(0, u * .02, u * .055, '#e0a235'); disc(0, u * .1, u * .075, '#e0a235'); disc(0, u * .045, u * .022, INK); box(-u * .03, u * .12, u * .06, u * .012, INK); };
  const polaroid = (img, n, pw) => {
    const ph = pw * 1.2, m = pw * .06;
    g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 14; g.shadowOffsetY = 10; box(-pw / 2, -ph / 2, pw, ph, '#fbf8ef'); g.shadowColor = 'transparent';
    const iw = pw - m * 2, ih = pw - m, s = Math.max(iw / img.width, ih / img.height);
    g.save(); g.filter = cfg.look; g.drawImage(img, (img.width - iw / s) / 2, (img.height - ih / s) / 2, iw / s, ih / s, -iw / 2, -ph / 2 + m, iw, ih); g.restore();
    text(`${String(n + 1).padStart(2, '0')} |`, -pw * .34, ph * .42, pw * .055, INK);
    box(-pw * .14, -ph / 2 - pw * .04, pw * .28, pw * .09, 'rgba(214,190,140,.7)');
  };
  // One station on the paper per lyric line (or per photo when there are no lyrics).
  const count = Math.max(1, lyrics.length || images.length);
  const outro = Math.min(5, total * .2), body = total - outro;
  const stations = Array.from({ length: count }, (_, i) => ({
    x: i * w * 1.25, y: (i % 2) * h * .5,
    start: lyrics[i] ? lyrics[i].start : i * body / count, angle: (i % 2 ? .05 : -.05), line: lyrics[i]
  }));
  if (stations[0]) stations[0].start = 0;
  for (const s of stations) {
    const words = s.line ? s.line.text.split(/\s+/).filter(Boolean).slice(0, 8) : [];
    const gap = s.line ? Math.min(.45, (s.line.end - s.line.start) * .7 / Math.max(1, words.length)) : 0;
    s.words = words.map((word, i) => ({ word, at: s.line.start + i * gap, style: i % 3, angle: (i % 2 ? .035 : -.035) }));
  }
  window.frame = t => {
    let i = 0; while (i + 1 < count && stations[i + 1].start <= t) i++;
    const now = stations[i], prev = stations[Math.max(0, i - 1)];
    const move = ease((t - now.start) / .55);
    const cx = prev.x + (now.x - prev.x) * move, cy = prev.y + (now.y - prev.y) * move;
    const intro = 1 - ease(t / 1.6);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
    const zoom = 1 + intro * .9 + .05 * ease((t - now.start) / 3);
    g.translate(w / 2, h / 2); g.scale(zoom, zoom); g.rotate(prev.angle + (now.angle - prev.angle) * move); g.translate(-cx, -cy);
    g.strokeStyle = 'rgba(90,70,40,.08)'; g.lineWidth = 1;
    for (let x = Math.floor((cx - w) / 40) * 40; x < cx + w; x += 40) { g.beginPath(); g.moveTo(x, cy - h); g.lineTo(x, cy + h); g.stroke(); }
    for (let y = Math.floor((cy - h) / 40) * 40; y < cy + h; y += 40) { g.beginPath(); g.moveTo(cx - w, y); g.lineTo(cx + w, y); g.stroke(); }
    stations.forEach((s, n) => {
      if (Math.abs(n - i) > 2) return;
      at(s.x, s.y, 0, 1, () => {
        g.strokeStyle = RED; g.lineWidth = u * .004; g.beginPath(); g.moveTo(-w * .6, h * .36);
        g.bezierCurveTo(-w * .2, h * .18, -w * .25, h * .52, 0, h * .4); g.bezierCurveTo(w * .25, h * .28, w * .3, h * .5, w * .65, h * .3); g.stroke();
        at(n % 2 ? -w * .5 : w * .5, -h * .46, 0, .75, () => vinyl(t * 1.6));
        if (n % 2 === 0) at(-w * .4, h * .34, -.4, .8, guitar);
      });
    });
    // Title cassette sits above the first station.
    if (i < 2) at(stations[0].x, stations[0].y - h * .2 * (1 - intro), -.06, 1, () => { g.globalAlpha = 1 - ease((t - 2.2) / .5); if (g.globalAlpha > 0) cassette(t * 3); });
    stations.forEach((s, n) => {
      if (Math.abs(n - i) > 1) return;
      const withPhoto = images.length && n % 3 === 1;
      if (withPhoto) at(s.x - w * .2, s.y, -.06, 1, () => polaroid(images[n % images.length], n, u * .4));
      s.words.forEach((word, k) => {
        if (t < word.at) return;
        const q = ease((t - word.at) / .22);
        const size = (cfg.textSize || u * .12) * (withPhoto ? .7 : 1);
        const x = s.x + (withPhoto ? w * .23 : 0), y = s.y + (k - (s.words.length - 1) / 2) * size * 1.05 + (!withPhoto && n === 0 ? h * .2 : 0);
        at(x, y, word.angle, 1.25 - .25 * q, () => {
          g.font = word.style === 2 ? `700 ${size * 1.2}px Caveat` : `${word.style ? '' : 'italic'} 700 ${size}px Fraunces`;
          const full = g.measureText(word.word).width, fit = Math.min(1, w * (withPhoto ? .42 : .8) / full);
          g.scale(fit, fit);
          if (word.style === 0) box(-full / 2 - size * .2, -size * .65, full + size * .4, size * 1.3, RED);
          g.beginPath(); g.rect(-full / 2 - size * .2, -size, (full + size * .4) * q, size * 2); g.clip();
          g.fillStyle = word.style === 0 ? CREAM : word.style === 2 ? RED : INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word.word, 0, 0);
          if (word.style === 2) { g.strokeStyle = RED; g.lineWidth = size * .035; g.beginPath(); g.moveTo(-full / 2, size * .55); g.quadraticCurveTo(0, size * .45, full / 2, size * .58); g.stroke(); }
        });
      });
    });
    // Ending: polaroids pile up on a red sheet.
    if (images.length && t > body) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = ease((t - body) / .4); g.fillStyle = RED; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      const each = outro / images.length;
      images.forEach((img, n) => {
        const born = body + n * each * .8;
        if (t < born) return;
        const q = ease((t - born) / .25);
        at(w / 2 + Math.sin(n * 2.4) * w * .07, h / 2 + Math.cos(n * 1.7) * h * .04 + (1 - q) * h * .5, Math.sin(n * 3.1) * .14, 1, () => polaroid(img, n, u * .68));
      });
    }
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  };
}

module.exports = { setupRetro };
