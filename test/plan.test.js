const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ffmpeg = process.env.FFMPEG_PATH || require('ffmpeg-static');
const { parseCommand, parseSkillBlock, sanitizePlan, buildRender } = require('../src/plan');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'motion-'));
const run = args => {
  const result = spawnSync(ffmpeg, args, { encoding: 'utf8' });
  assert.strictEqual(result.status, 0, result.stderr.slice(-2000));
};
const photos = [0, 1, 2].map(i => path.join(dir, `p${i}.png`));
photos.forEach((file, i) => run(['-y', '-f', 'lavfi', '-i', `testsrc=s=${600 + i * 100}x700`, '-frames:v', '1', file]));
const audio = path.join(dir, 'song.wav');
run(['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=30', audio]);

function render(options) {
  const output = path.join(dir, `out-${Math.random().toString(16).slice(2)}.mp4`);
  const built = buildRender({ photos, textDir: dir, output, ...options });
  for (const item of built.textFiles) fs.writeFileSync(item.file, item.text);
  run(built.args);
  const info = spawnSync(ffmpeg, ['-i', output], { encoding: 'utf8' }).stderr;
  const [, h, m, s] = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return { duration: Number(h) * 3600 + Number(m) * 60 + Number(s), info, output, built };
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.15, `${actual} != ${expected}`);

test('video length follows seconds per photo', () => {
  near(render({ plan: { secondsPerPhoto: 3 } }).duration, 3 * 3 - 2 * 0.45);
});
test('short durations are respected', () => {
  near(render({ plan: { secondsPerPhoto: 1, transition: 'cut' } }).duration, 3);
});
test('song range decides length, even past the end of the song', () => {
  near(render({ plan: { songStart: 5, songEnd: 12 }, audio }).duration, 7);
  near(render({ plan: { songStart: 25, songEnd: 33 }, audio }).duration, 8);
});
test('every transition, filter, ratio and text option renders', () => {
  const { TRANSITIONS, FILTERS, MOTIONS, ANIMATIONS } = require('../src/plan');
  for (const transition of TRANSITIONS) render({ plan: { transition, secondsPerPhoto: 0.6 } });
  FILTERS.forEach((filter, i) => render({ plan: { filter, motion: MOTIONS[i % 3], secondsPerPhoto: 0.5 } }));
  for (const textAnimation of ANIMATIONS) render({ plan: { textAnimation, secondsPerPhoto: 0.5 }, caption: "Itu 100% 'aku': kamu, dia; [kita]" });
  const tall = render({ plan: { aspect: '9:16', secondsPerPhoto: 0.5, lyrics: [{ start: 0, end: 0.5, text: 'satu' }, { start: 0.5, end: 1, text: 'dua' }] } });
  assert.match(tall.info, /1080x1920/);
});
test('commands are parsed', () => {
  const { plan } = parseCommand('potong lagu 00:30-00:45, transisi wipe, 9:16, teks kuning\n00:00-00:03 halo dunia');
  assert.deepStrictEqual([plan.songStart, plan.songEnd, plan.transition, plan.aspect, plan.textColor], [30, 45, 'wipeleft', '9:16', 'yellow']);
  assert.strictEqual(plan.lyrics[0].text, 'halo dunia');
  assert.strictEqual(parseCommand('2 detik per foto').plan.secondsPerPhoto, 2);
  assert.strictEqual(parseCommand('detik 10 sampai detik 25').plan.songEnd, 25);
  assert.deepStrictEqual(parseCommand('jangan kepanjangan ya').plan, {});
});
test('skill blocks and untrusted values are filtered', () => {
  assert.deepStrictEqual(parseSkillBlock('x\n```motion-studio\ntransition: wipeleft\nfilter: evil\n```\n'), { transition: 'wipeleft' });
  assert.deepStrictEqual(sanitizePlan({ transition: "fade';x", textColor: 'red:x=1', aspect: '__proto__' }), {});
});

test('bulleted lines, text position and collage command', () => {
  const { plan } = parseCommand('• teks: Halo\n• teks kuning di tengah, kolase\n• 00:00-00:03 lirik satu');
  assert.strictEqual(plan.caption, 'Halo');
  assert.strictEqual(plan.textColor, 'yellow');
  assert.strictEqual(plan.textPosition, 'center');
  assert.strictEqual(plan.style, 'collage');
  assert.strictEqual(plan.lyrics.length, 1);
  assert.strictEqual(plan.songEnd, undefined);
});

test('collage renders with word-by-word text', () => {
  const result = render({ plan: { style: 'collage', aspect: '9:16', secondsPerPhoto: 1 }, caption: 'satu dua tiga' });
  near(result.duration, result.built.total);
  assert.strictEqual(result.built.textFiles.length, 3);
});

test('video length and retro template commands', () => {
  const { plan } = parseCommand('durasi video nya 30 detik, template kaset');
  assert.equal(plan.videoSeconds, 30);
  assert.equal(plan.style, 'retro');
});
