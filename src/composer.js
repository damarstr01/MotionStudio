// The single "Arahan" panel: one input for instructions, effects, text, lyrics and skills.
let composerDraft = '';
let skillCache = [];
let composerBusy = false;

const HELP = `Ketik apa aja di kolom bawah, contohnya:
• potong lagu 00:30-00:45
• 2 detik per foto, transisi wipe, zoom out
• 9:16, filter vintage, teks kuning di tengah
• teks: Selamat ulang tahun
• 00:00-00:03 baris lirik pertama (waktu di video)
• ketik / untuk pasang skill (bebas lebih dari satu)`;

const skillPathsSelected = () => project.selectedSkillPaths || [];
const allSkills = () => [...skillCache, ...(project.skills || [])];
const skillName = path => allSkills().find(skill => skill.relativePath === path)?.name || path;

function planSummary() {
  const plan = effective.plan;
  const items = [['secondsPerPhoto', plan.songEnd || !project.plan?.secondsPerPhoto ? '' : `${plan.secondsPerPhoto} dtk/foto`], ['songEnd', plan.songEnd ? `lagu ${fmt(plan.songStart)}–${fmt(plan.songEnd)}` : ''], ['style', plan.style === 'collage' && 'gaya kolase'], ['aspect', plan.aspect], ['transition', plan.transition && `transisi ${plan.transition}`], ['motion', plan.motion], ['filter', plan.filter && plan.filter !== 'none' && `filter ${plan.filter}`], ['textAnimation', plan.textAnimation && `teks ${plan.textAnimation}`], ['textPosition', plan.textPosition && `teks ${plan.textPosition}`], ['textColor', plan.textColor], ['lyrics', plan.lyrics?.length && `${plan.lyrics.length} lirik`]];
  return items.filter(([, label]) => label).map(([, label]) => label);
}

function pushMessage(role, text) {
  localChatMessages.push({ role, text });
  project.chatHistory = localChatMessages;
}

function drawComposer() {
  const log = $('#chatLog');
  if (!log) return;
  log.innerHTML = `<div class="chat-bubble local">${escapeHtml(HELP)}</div>` + localChatMessages.filter(message => message.text).map(message => `<div class="chat-bubble ${message.role === 'ai' ? 'ai' : 'local'}">${escapeHtml(message.text)}</div>`).join('');
  log.scrollTop = log.scrollHeight;
  $('#planChips').innerHTML = planSummary().map(label => `<span class="skill-chip">${escapeHtml(label)}</span>`).join('') + (Object.keys(project.plan || {}).length ? '<button id="resetPlan" class="small-button">Reset</button>' : '');
  $('#skillChips').innerHTML = skillPathsSelected().map(path => `<span class="skill-chip" data-edit="${escapeHtml(path)}">/${escapeHtml(skillName(path))} <b data-remove="${escapeHtml(path)}">✕</b></span>`).join('');
  $('#resetPlan')?.addEventListener('click', async () => { project.plan = {}; await saveQuietly(); renderAll(); });
  $$('[data-remove]').forEach(button => button.addEventListener('click', async event => {
    event.stopPropagation();
    project.selectedSkillPaths = skillPathsSelected().filter(path => path !== button.dataset.remove);
    await saveQuietly(); renderAll();
  }));
  $$('[data-edit]').forEach(chip => chip.addEventListener('click', () => editSkill(chip.dataset.edit)));
}

async function editSkill(path) {
  const host = $('#skillEditor');
  const imported = (project.skills || []).find(skill => skill.relativePath === path);
  const text = project.skillNotes?.[path] ?? imported?.content ?? await api.readSkill(path);
  host.classList.remove('hidden');
  host.innerHTML = `<div class="skill-editor-head"><b>${escapeHtml(skillName(path))}</b><small>Yang ngatur render lokal cuma blok motion-studio.</small></div><textarea id="skillText" class="prop-input skill-editor-input" rows="8" spellcheck="false"></textarea><div class="composer-actions"><button id="saveSkill" class="button primary">Simpan</button><button id="closeSkill" class="button ghost">Tutup</button></div>`;
  $('#skillText').value = text;
  $('#saveSkill').addEventListener('click', async () => {
    project.skillNotes = { ...(project.skillNotes || {}), [path]: $('#skillText').value };
    await saveQuietly(); renderAll(); showToast('Skill disimpan di proyek ini.');
  });
  $('#closeSkill').addEventListener('click', () => host.classList.add('hidden'));
}

async function addSkill(path) {
  project.selectedSkillPaths = [...new Set([...skillPathsSelected(), path])];
  const input = $('#composerInput');
  input.value = composerDraft = input.value.replace(/(^|\s)\/[^\s/]*$/, '$1');
  $('#suggest').innerHTML = '';
  await saveQuietly(); renderAll(); input.focus();
}

function suggestSkills() {
  const match = $('#composerInput').value.match(/(?:^|\s)\/([^\s/]*)$/);
  const box = $('#suggest');
  if (!match) { box.innerHTML = ''; return; }
  const query = match[1].toLowerCase();
  const found = allSkills().filter(skill => !skillPathsSelected().includes(skill.relativePath) && `${skill.name} ${skill.relativePath}`.toLowerCase().includes(query));
  box.innerHTML = found.map((skill, index) => `<button class="${index ? '' : 'first'}" data-add="${escapeHtml(skill.relativePath)}">/${escapeHtml(skill.name)}<small>${skill.supported ? 'ngatur render' : 'panduan (butuh AI)'} · ${escapeHtml(skill.relativePath)}</small></button>`).join('') || '<div class="prop-note">Skill tidak ditemukan.</div>';
  $$('[data-add]').forEach(button => button.addEventListener('click', () => addSkill(button.dataset.add)));
}

function applyPlanPatch(patch) {
  const { caption, beatsPerPhoto, ...rest } = patch;
  if (caption !== undefined) project.caption = caption;
  const next = { ...(project.plan || {}) };
  for (const [key, value] of Object.entries(rest)) if (value === null) delete next[key]; else next[key] = value;
  // Setting a photo duration and choosing a song range are two ways to set the length; the newest wins.
  if (rest.secondsPerPhoto) { project.export.secondsPerPhoto = rest.secondsPerPhoto; if (rest.songEnd === undefined) delete next.songEnd; project.export.syncToMusic = false; }
  project.plan = next;
  return beatsPerPhoto;
}

async function sendInstruction() {
  const input = $('#composerInput');
  const command = input.value.trim();
  if (!command || composerBusy) return;
  composerBusy = true;
  const history = [...localChatMessages];
  input.value = composerDraft = '';
  pushMessage('local', command);
  drawComposer();
  try {
    const { plan, notes } = await api.parseCommand(command);
    const beats = applyPlanPatch(plan);
    if (beats) {
      project.audioAnalysis = await api.analyzeAudioBeats(project.id);
      const seconds = Number((project.audioAnalysis.beatInterval * beats).toFixed(2));
      project.export = { ...project.export, beatsPerPhoto: beats, secondsPerPhoto: seconds, syncToMusic: true };
      project.plan = { ...project.plan, secondsPerPhoto: seconds };
    }
    if (project.plan?.songEnd && (plan.secondsPerPhoto || beats)) notes.push('potongan lagu dipakai, jadi foto dibagi rata (detik per foto/beat diabaikan)');
    await saveQuietly();
    if (notes.length) pushMessage('ai', `Diterapkan: ${notes.join(', ')}.`);
    const provider = $('#useAi')?.checked ? $('#aiActiveProvider').value : '';
    if (provider) {
      const response = await api.aiChat({ providerId: provider, providerIds: [provider], prompt: command, history, project: { name: project.name, preset: project.preset, status: project.status, effectInstruction: JSON.stringify(effective.plan), assets: project.assets, skills: project.skills }, skillNotes: project.skillNotes || {}, skillPaths: skillPathsSelected() });
      for (const item of response.responses || []) {
        if (item.error) { pushMessage('ai', `AI gagal: ${item.error}`); continue; }
        // What the user typed explicitly beats the model's suggestion.
        const suggested = { ...item.plan };
        if (plan.secondsPerPhoto && plan.songEnd === undefined) delete suggested.songEnd;
        // An AI guess must not drop a song range that is already chosen.
        if (!plan.secondsPerPhoto && project.plan?.songEnd && suggested.songEnd === undefined) delete suggested.secondsPerPhoto;
        applyPlanPatch({ ...suggested, ...plan });
        pushMessage('ai', item.reply);
      }
    } else if (!notes.length) {
      pushMessage('ai', 'Aku belum ngerti arahan itu. Lihat contoh di atas, atau sambungkan API di API Monitor supaya bisa pakai bahasa bebas.');
    }
    await saveQuietly();
    if (effective.guideOnly.length && !provider) pushMessage('ai', `Skill ${effective.guideOnly.join(', ')} cuma berupa panduan teks, jadi butuh AI supaya berpengaruh.`);
    if (effective.plan.songEnd && !assets('audio').length) pushMessage('ai', 'Potongan lagu baru kepakai setelah lagunya diimpor.');
  } catch (error) { pushMessage('ai', `Gagal: ${error.message}`); }
  finally {
    await saveQuietly();
    composerBusy = false;
    renderAll();
  }
}

async function makeVideo() {
  if (composerBusy) return;
  composerBusy = true;
  const stop = api.onExportProgress(({ frame, total, remaining }) => {
    const percent = total ? Math.min(100, Math.round(frame / total * 100)) : 0;
    $('#renderProgress i').style.width = percent + '%';
    $('#renderStatus').textContent = `Render ${percent}%`;
    $('#renderEta').textContent = Number.isFinite(remaining) ? `${fmt(remaining)} tersisa` : '';
  });
  try {
    const result = await api.applyRevision(project, localChatMessages.filter(message => message.role === 'local').at(-1)?.text || 'Revisi');
    project = result.project;
    pushMessage('ai', result.rendered ? `Revisi ${project.revisionNumber} selesai: ${result.output}` : result.reason);
    $('#renderStatus').textContent = result.rendered ? 'Render selesai' : 'Render belum jalan';
    await saveQuietly();
  } catch (error) { pushMessage('ai', `Render gagal: ${error.message}`); }
  finally { stop(); $('#renderEta').textContent = ''; composerBusy = false; renderAll(); }
}

async function renderComposer(host) {
  const open = $('#composerInput');
  if (open) { drawComposer(); return; }
  host.innerHTML = `<div class="composer"><div id="chatLog" class="chat-thread"></div><div id="skillEditor" class="skill-editor hidden"></div><div id="planChips" class="chip-row"></div><div id="skillChips" class="chip-row"></div><div id="suggest" class="suggest"></div><textarea id="composerInput" class="prop-input composer-input" rows="3" placeholder="Arahan, transisi, teks, lirik… atau / untuk skill"></textarea><label id="aiRow" class="ai-clear-key hidden"><input id="useAi" type="checkbox" checked> Pakai AI (makan token) <select id="aiActiveProvider" class="prop-select"></select></label><div class="composer-actions"><button id="sendInstruction" class="button ghost">Terapkan (Enter)</button><button id="makeVideo" class="button primary">Buat video</button><button id="presetCollage" class="small-button">Preset Lyric Collage</button><button id="presetRetro" class="small-button">Template 6: Retro Kaset</button><button id="presetFilm" class="small-button">Template 3: Film Polaroid</button><button id="importSkill" class="small-button">＋ SKILL.md</button></div></div>`;
  const input = $('#composerInput');
  input.value = composerDraft;
  input.addEventListener('input', () => { composerDraft = input.value; suggestSkills(); });
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    const first = $('#suggest [data-add]');
    if (first) addSkill(first.dataset.add); else sendInstruction();
  });
  $('#sendInstruction').addEventListener('click', sendInstruction);
  $('#makeVideo').addEventListener('click', makeVideo);
  $('#presetCollage').addEventListener('click', async () => {
    const path = 'skills/lyric-collage-byinternlab/SKILL.md';
    project.selectedSkillPaths = [...new Set([...skillPathsSelected(), path])].filter(item => item !== 'skills/kinetic-typography/SKILL.md');
    // An earlier typed style would override the skill, so the preset sets it directly.
    project.plan = { ...(project.plan || {}), style: 'collage', aspect: '1:1', filter: 'warm' };
    if (!input.value.trim()) input.value = composerDraft = 'potong lagu 00:30-00:35\n00:00-00:02 lirik baris pertama\n00:02-00:05 lirik baris kedua';
    await saveQuietly(); renderAll(); input.focus();
    showToast('Preset terpasang. Ganti waktu dan liriknya, tekan Enter, lalu Buat video.');
  });
  $('#presetFilm').addEventListener('click', async () => {
    project.plan = { ...(project.plan || {}), style: 'film', aspect: '16:9', filter: 'none' };
    await saveQuietly(); renderAll();
    showToast('Template 3 terpasang. Impor foto dan PNG cutout, isi lirik, lalu Preview.');
  });
  $('#presetRetro').addEventListener('click', async () => {
    project.plan = { ...(project.plan || {}), style: 'retro', aspect: '1:1', filter: 'none' };
    await saveQuietly(); renderAll();
    showToast('Template retro kaset terpasang. Isi lirik bertimestamp, lalu Preview.');
  });
  $('#importSkill').addEventListener('click', async () => {
    const skill = await api.importSkill();
    if (!skill) return;
    project.skills = [...(project.skills || []), skill];
    await addSkill(skill.relativePath);
  });
  drawComposer();
  try {
    skillCache = await api.listSkills();
    const settings = await api.getAiSettings();
    const ready = settings.providers.filter(provider => provider.configured && provider.model);
    if (ready.length && $('#aiRow')) {
      $('#aiRow').classList.remove('hidden');
      $('#aiActiveProvider').innerHTML = ready.map(provider => `<option value="${provider.id}">${escapeHtml(provider.label)}</option>`).join('');
      if (ready.some(provider => provider.id === settings.activeProvider)) $('#aiActiveProvider').value = settings.activeProvider;
    } else if ($('#useAi')) $('#useAi').checked = false;
    drawComposer();
  } catch (error) { showToast(`Skill/AI gagal dimuat: ${error.message}`); }
}
