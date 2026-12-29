const api = window.motionStudio;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let project = null;
let activePanel = 'media';
let activeKind = 'photo';
let selectedAssetId = null;
let selectedProjectIds = new Set();
let projectStatusFilter = 'all';
let timelineZoom = 1;
let localChatMessages = [];
let pendingProposal = null;
let aiSettingsCache = { providers: [] };
let activeSkillPath = null;
let queuedChatPrompt = '';
let queuedChatSkillPath = '';
let selectedSkillPaths = new Set();
let panelDrafts = {};
let apiFormDraft = {};
let draftSaveTimer = null;
const AI_PROVIDER_FALLBACKS = [
  { id: 'openai', label: 'OpenAI / ChatGPT API', dashboard: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', label: 'Anthropic / Claude API', dashboard: 'https://console.anthropic.com/settings/keys' },
  { id: 'gemini', label: 'Google Gemini API', dashboard: 'https://aistudio.google.com/app/apikey' }
];
let playing = false;
let playStart = 0;
let elapsedAtStart = 0;
let toastTimer;

function fileUrl(file) {
  return api.fileUrl(file);
}
function fmt(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function showToast(text) {
  const toast = $('#toast'); toast.textContent = text; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}
function duration() {
  const count = project?.assets?.filter(a => a.kind === 'photo').length || 0;
  const sec = Number(project?.export?.secondsPerPhoto) || 3;
  return Math.max(0, count * sec - Math.max(0, count - 1) * 0.45);
}
function setProject(value) {
  project = value;
  localChatMessages = Array.isArray(value.chatHistory) ? [...value.chatHistory] : [];
  pendingProposal = null;
  $('#projectName').value = project.name || 'Proyek baru';
  renderAll();
}
function assets(kind) { return (project?.assets || []).filter(a => a.kind === kind); }
function reorderProjectAssets(kind, fromId, toId) {
  const ordered=assets(kind);const from=ordered.findIndex(asset=>asset.id===fromId);const to=ordered.findIndex(asset=>asset.id===toId);if(from<0||to<0||from===to)return;
  ordered.splice(to,0,ordered.splice(from,1)[0]);let next=0;project.assets=project.assets.map(asset=>asset.kind===kind?ordered[next++]:asset);saveQuietly().then(()=>renderAll()).catch(error=>showToast(`Urutan foto gagal disimpan: ${error.message}`));
}
function enablePhotoDrag(elements, idFor) {
  elements.forEach(element=>{element.draggable=true;element.addEventListener('dragstart',event=>{event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',idFor(element));element.classList.add('dragging');});element.addEventListener('dragend',()=>element.classList.remove('dragging'));element.addEventListener('dragover',event=>{event.preventDefault();event.dataTransfer.dropEffect='move';});element.addEventListener('drop',event=>{event.preventDefault();reorderProjectAssets('photo',event.dataTransfer.getData('text/plain'),idFor(element));});});
}
function renderAll() {
  if (!project) return;
  renderPanel(); renderProperties(); renderTimeline(); renderPreview();
}
function panelName(panel) {
  return ({media:'Media',audio:'Audio',compose:'Arahan',text:'Teks',effects:'Efek',skills:'Skill & preset',chat:'AI Chat','api-monitor':'API Monitor',projects:'Koleksi karya'})[panel] || 'Media';
}
function localPresetProposal(text) {
  const command = text.toLowerCase();
  if (command.includes('lyric') || command.includes('lirik') || command.includes('kolase')) return { preset: 'lyric-collage', summary: 'Terapkan preset Lyric Collage' };
  if (command.includes('no sideways') || command.includes('jangan') || command.includes('tidak ke samping') || command.includes('tanpa samping')) return { preset: 'no-sideways', summary: 'Hilangkan gerakan kamera ke samping' };
  if (command.includes('zoom') || command.includes('fade')) return { preset: 'zoom-fade', summary: 'Terapkan gerakan Zoom + Fade' };
  return null;
}
function renderChatMessages() {
  const log = $('#chatLog'); if (!log) return;
  log.innerHTML = localChatMessages.map((message, index) => message.action
    ? `<button data-apply-proposal="${index}" class="button primary proposal-button">Terapkan saran ${escapeHtml(message.providerLabel || 'lokal')} & buat revisi</button>`
    : `<div class="chat-bubble ${message.role}">${escapeHtml(message.text)}</div>`).join('');
  $$('[data-apply-proposal]').forEach(button => button.addEventListener('click', () => applyLocalProposal(Number(button.dataset.applyProposal))));
}
function fallbackAiSettings() {
  return { activeProvider: 'gemini', providers: AI_PROVIDER_FALLBACKS.map(provider => ({ ...provider, model: '', configured: false, usage: { requests: 0, inputTokens: 0, outputTokens: 0 } })) };
}
function renderAiProviderControls(settings) {
  aiSettingsCache = settings;
  const select = $('#aiActiveProvider');
  const forms = $('#aiProviderForms');
  if (!select) return;
  const providers = Array.isArray(settings.providers) && settings.providers.length ? settings.providers : fallbackAiSettings().providers;
  select.innerHTML = providers.map(provider => `<option value="${provider.id}">${escapeHtml(provider.label)}${provider.configured ? ' · siap' : ' · belum disetel'}</option>`).join('');
  select.value = providers.some(provider => provider.id === settings.activeProvider) ? settings.activeProvider : providers[0].id;
  if (!forms) return;
  forms.innerHTML = providers.map(provider => {const draft=apiFormDraft[provider.id]||{};return `<div class="ai-provider-card" data-provider-form="${provider.id}"><b>${escapeHtml(provider.label)}</b><label class="prop-label">Model ID</label><input id="model-${provider.id}" class="prop-input" value="${escapeHtml(draft.model ?? provider.model ?? '')}" placeholder="isi ID model dari dashboard"><label class="prop-label">API key <small>(kosongkan untuk mempertahankan key tersimpan)</small></label><input id="key-${provider.id}" class="prop-input" type="password" autocomplete="new-password" value="${escapeHtml(draft.apiKey||'')}" placeholder="${provider.configured ? 'Sudah tersimpan' : 'tempel API key'}"><label class="ai-clear-key"><input id="clear-${provider.id}" type="checkbox" ${draft.clearKey?'checked':''}> Hapus key tersimpan</label><div class="ai-usage-line">${provider.usage?.requests || 0} request · ${provider.usage?.inputTokens || 0} masuk / ${provider.usage?.outputTokens || 0} keluar · kuota tersisa cek dashboard</div><button class="small-button" data-test-provider="${provider.id}">Tes API (pakai token)</button> <button class="small-button" data-dashboard="${provider.id}">Buka dashboard key</button></div>`;}).join('');
  providers.forEach(provider=>{const id=provider.id;const update=()=>apiFormDraft[id]={model:$(`#model-${id}`)?.value||'',apiKey:$(`#key-${id}`)?.value||'',clearKey:$(`#clear-${id}`)?.checked||false};$(`#model-${id}`)?.addEventListener('input',update);$(`#key-${id}`)?.addEventListener('input',update);$(`#clear-${id}`)?.addEventListener('change',update);});
  if ($('#aiUsage')) $('#aiUsage').textContent = 'Token dihitung dari respons API. Sisa kuota dan tanggal reset dicek di dashboard penyedia.';
  $$('[data-dashboard]').forEach(button => button.addEventListener('click', () => api.openAiDashboard(button.dataset.dashboard)));
  $$('[data-test-provider]').forEach(button => button.addEventListener('click', async () => {
    try {
      await api.saveAiSettings({ activeProvider: select.value, providers: Object.fromEntries(providers.map(provider => ({ ...provider, model: $(`#model-${provider.id}`)?.value || provider.model || '', apiKey: $(`#key-${provider.id}`)?.value || '', clearKey: $(`#clear-${provider.id}`)?.checked || false })).map(provider => [provider.id, provider])) });
      const result = await api.testAiProvider(button.dataset.testProvider);
      await loadAiPanelSettings();
      showToast(`API tersambung. Tes memakai ${result.usage.inputTokens + result.usage.outputTokens} token total terhitung.`);
    } catch (error) { showToast(`Tes API gagal: ${error.message}`); }
  }));
}
async function loadAiPanelSettings() {
  try { renderAiProviderControls(await api.getAiSettings()); }
  catch (error) {
    renderAiProviderControls(fallbackAiSettings());
    if ($('#aiUsage')) $('#aiUsage').textContent = `Hub API belum bisa membaca setelan: ${error.message}. Buka API Monitor untuk mengatur key/model.`;
  }
}
function showSkillEditor(path, title, content) {
  activeSkillPath = path;
  const editor = $('#skillEditor');
  if (!editor) return;
  editor.dataset.path = path;
  editor.innerHTML = `<div class="skill-editor-head"><b>${escapeHtml(title)}</b><small>${escapeHtml(path)}</small></div><label class="prop-label">Instruksi skill untuk proyek ini</label><textarea id="skillInstructionInput" class="prop-input skill-editor-input" rows="12" spellcheck="false"></textarea><button id="saveSkillInstruction" class="button primary" style="width:100%">Simpan instruksi ke proyek</button><button id="useSkillInChat" class="button ghost" style="width:100%;margin-top:7px">Pilih skill ini di AI Chat</button><div class="prop-note">Perubahan ini disimpan khusus di proyek ini. File skill sumber tidak diubah.</div>`;
  $('#skillInstructionInput').value = String(content || '');
  $('#skillInstructionInput').addEventListener('input',()=>{project.skillNotes={...(project.skillNotes||{}),[path]:$('#skillInstructionInput').value};clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(()=>saveQuietly().catch(()=>{}),450);});
  $('#saveSkillInstruction').addEventListener('click', async () => {
    project.skillNotes = { ...(project.skillNotes || {}), [path]: $('#skillInstructionInput').value };
    await saveQuietly();
    showToast('Instruksi skill tersimpan di proyek.');
  });
  $('#useSkillInChat').addEventListener('click', () => { queuedChatSkillPath = path; choosePanel('chat'); });
}
async function applyLocalProposal(index) {
  const action = Number.isInteger(index) ? localChatMessages[index] : null;
  const proposal = action?.proposal || pendingProposal;
  if (!proposal) return;
  project.preset = proposal.preset;
  project.instruction = proposal.command;
  $('#renderStatus').textContent = 'Menyiapkan revisi…';
  $('#renderEta').textContent = '';
  const stop = api.onExportProgress(({ frame, total, remaining }) => {
    const pc = total ? Math.min(100, Math.round(frame / total * 100)) : 0;
    $('#renderProgress i').style.width = pc + '%';
    $('#renderStatus').textContent = `Render revisi ${pc}%`;
    $('#renderEta').textContent = Number.isFinite(remaining) ? `${fmt(remaining)} tersisa` : '';
  });
  pendingProposal = null;
  if (action) localChatMessages.splice(index, 1);
  else localChatMessages = localChatMessages.filter(message => !message.action);
  project.chatHistory = localChatMessages;
  renderChatMessages();
  try {
    const result = await api.applyRevision(project, proposal.summary);
    project = result.project;
    $('#projectName').value = project.name;
    $('#renderProgress i').style.width = result.rendered ? '100%' : '0%';
    $('#renderStatus').textContent = result.rendered ? `Revisi ${project.revisionNumber} selesai` : `Revisi ${project.revisionNumber} tersimpan`;
    $('#renderEta').textContent = '';
    localChatMessages.push({ role: 'ai', text: result.rendered ? `Revisi ${project.revisionNumber} selesai dan disimpan: ${result.output}` : `Revisi ${project.revisionNumber} sudah disimpan. ${result.reason}` });
    project.chatHistory = localChatMessages;
    await saveQuietly();
    renderAll();
    showToast(result.rendered ? `Revisi ${project.revisionNumber} selesai dirender.` : 'Revisi tersimpan; tambahkan foto untuk render otomatis.');
  } catch (error) {
    $('#renderStatus').textContent = 'Revisi gagal dirender';
    $('#renderEta').textContent = '';
    localChatMessages.push({ role: 'ai', text: `Revisi gagal: ${error.message}` });
    project.chatHistory = localChatMessages;
    await saveQuietly();
    showToast(`Revisi gagal: ${error.message}`);
  } finally { stop(); renderChatMessages(); }
}
function choosePanel(name) {
  if (activePanel === 'compose') {if($('#creativePrompt'))panelDrafts.creativePrompt=$('#creativePrompt').value;if($('#effectInstructionInput'))panelDrafts.effectInstruction=$('#effectInstructionInput').value;if($('#captionInput')){panelDrafts.caption=$('#captionInput').value;panelDrafts.captionAnimation=$('#captionAnimation')?.value||'static';}}
  if (activePanel === 'effects' && $('#effectInstructionInput')) panelDrafts.effectInstruction = $('#effectInstructionInput').value;
  if (activePanel === 'text' && $('#captionInput')) {panelDrafts.caption = $('#captionInput').value;panelDrafts.captionAnimation=$('#captionAnimation')?.value||'static';}
  if (activePanel === 'chat' && $('#localCommand')) panelDrafts.chat = $('#localCommand').value;
  if (activePanel === 'api-monitor') $$('[data-provider-form]').forEach(card=>{const id=card.dataset.providerForm;apiFormDraft[id]={model:$(`#model-${id}`)?.value||'',apiKey:$(`#key-${id}`)?.value||'',clearKey:$(`#clear-${id}`)?.checked||false};});
  if (activePanel === 'chat' && $('#aiMode')) {panelDrafts.aiMode=$('#aiMode').value;panelDrafts.aiProvider=$('#aiActiveProvider')?.value||'';}
  activePanel = name;
  $$('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
  $('#panelTitle').textContent = panelName(name);
  $('#mediaTabs').style.display = ['media','audio'].includes(name) ? 'flex' : 'none';
  $('#importButton').style.display = ['media','audio'].includes(name) ? 'grid' : 'none';
  if (name === 'audio') activeKind = 'audio';
  if (name === 'media') activeKind = 'photo';
  return renderPanel();
}
async function renderPanel() {
  const host = $('#panelContent');
  host.classList.toggle('chat-panel-content', activePanel === 'chat');
  if (activePanel === 'media' || activePanel === 'audio') {
    $$('#mediaTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.kind === activeKind));
    const list = assets(activeKind);
    if (!list.length) {
      host.innerHTML = `<div class="media-empty"><strong>${activeKind === 'photo' ? 'Belum ada foto' : activeKind === 'audio' ? 'Belum ada lagu' : 'Belum ada video referensi'}</strong>Pilih tombol + untuk mengambil file dari Windows.</div>`;
    } else if (activeKind === 'photo' || activeKind === 'video') {
      host.innerHTML = `<div class="media-summary">${list.length} ${activeKind === 'photo' ? 'foto' : 'referensi'} di proyek</div><div class="media-grid">${list.map(a => `<div class="media-card ${a.id === selectedAssetId ? 'selected' : ''}" data-id="${a.id}">${a.kind === 'video' ? `<video src="${fileUrl(a.path)}" preload="metadata"></video>` : `<img src="${fileUrl(a.path)}" alt="" onerror=\"this.alt='Gambar gagal dimuat'\">`}<div class="asset-name">${escapeHtml(a.name)}</div></div>`).join('')}</div>`;
      $$('.media-card').forEach(card => card.addEventListener('click', () => { selectedAssetId = card.dataset.id; renderProperties(); renderPanel(); }));
      if(activeKind==='photo') enablePhotoDrag($$('.media-card'),card=>card.dataset.id);
    } else {
      host.innerHTML = `<div class="media-summary">${list.length} lagu di proyek</div>` + list.map(a => `<div class="list-row"><span>♫</span><span class="row-name">${escapeHtml(a.name)}</span><button class="small-button" data-play="${a.id}">▶</button></div>`).join('');
      $$('[data-play]').forEach(b => b.addEventListener('click', () => previewAudio(list.find(a => a.id === b.dataset.play))));
    }
    return;
  }
  if (activePanel === 'effects') {
    host.innerHTML = `<label class="prop-label">Instruksi efek untuk proyek ini</label><textarea id="effectInstructionInput" class="prop-input" rows="4" placeholder="Contoh: transisi fade lembut, jangan geser ke samping">${escapeHtml(panelDrafts.effectInstruction ?? project.effectInstruction ?? '')}</textarea><button id="saveEffectInstruction" class="button primary" style="width:100%;margin:0 0 7px">Simpan instruksi efek</button><button id="sendEffectToChat" class="button ghost" style="width:100%;margin-bottom:12px">Kirim instruksi ke AI Chat</button><div class="beat-sync-card"><label class="ai-clear-key"><input id="syncToMusic" type="checkbox" ${project.export?.syncToMusic?'checked':''}> Ikat durasi foto ke beat lagu</label><label class="prop-label">Beat per foto</label><select id="beatsPerPhoto" class="prop-select"><option value="1">1 beat</option><option value="2">2 beat</option><option value="4">4 beat</option></select><button id="analyzeBeats" class="button ghost" style="width:100%">Analisis tempo lagu</button><div id="beatResult" class="prop-note">${project.audioAnalysis?`Terakhir: ${Math.round(project.audioAnalysis.bpm)} BPM · ${Number(project.export?.secondsPerPhoto||0).toFixed(2)} detik/foto`: 'Impor lagu, lalu analisis tempo.'}</div></div><div class="prop-note">Instruksi tersimpan bersama proyek dan bisa dikirim ke AI. Render lokal menjalankan preset yang tersedia di bawah.</div><div class="skill-catalog-heading"><b>Preset render lokal</b></div><button class="preset-button ${project.preset==='lyric-collage'?'active':''}" data-preset="lyric-collage"><b>Lyric Collage</b><span>Foto, caption sederhana, fade</span></button><button class="preset-button ${project.preset==='zoom-fade'?'active':''}" data-preset="zoom-fade"><b>Zoom + Fade</b><span>Zoom tengah, perpindahan fade</span></button><button class="preset-button ${project.preset==='no-sideways'?'active':''}" data-preset="no-sideways"><b>No Sideways</b><span>Tidak ada gerak kamera ke samping</span></button>`;
    $('#effectInstructionInput').addEventListener('input',()=>{project.effectInstruction=$('#effectInstructionInput').value;panelDrafts.effectInstruction=project.effectInstruction;clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(()=>saveQuietly().catch(()=>{}),450);});
    $('#saveEffectInstruction').addEventListener('click', async () => { project.effectInstruction = $('#effectInstructionInput').value; await saveQuietly(); showToast('Instruksi efek tersimpan di proyek.'); });
    $('#sendEffectToChat').addEventListener('click', () => { queuedChatPrompt = $('#effectInstructionInput').value.trim(); project.effectInstruction = queuedChatPrompt; saveQuietly(); choosePanel('chat'); });
    $('#beatsPerPhoto').value = String(project.export?.beatsPerPhoto || 2);
    $('#syncToMusic').addEventListener('change', async event => { project.export.syncToMusic = event.target.checked; if (event.target.checked && project.audioAnalysis) applyBeatDuration(); await saveQuietly(); });
    $('#beatsPerPhoto').addEventListener('change', async () => { if ($('#syncToMusic').checked && project.audioAnalysis) applyBeatDuration(); await saveQuietly(); });
    $('#analyzeBeats').addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true; button.textContent = 'Menganalisis audio…';
      try {
        project.audioAnalysis = await api.analyzeAudioBeats(project.id);
        project.export.beatsPerPhoto = Number($('#beatsPerPhoto').value) || 2;
        $('#syncToMusic').checked = true; project.export.syncToMusic = true;
        applyBeatDuration(); await saveQuietly();
        $('#beatResult').textContent = `${Math.round(project.audioAnalysis.bpm)} BPM · ${project.export.secondsPerPhoto.toFixed(2)} detik/foto (${project.export.beatsPerPhoto} beat)`;
        showToast('Durasi foto disinkronkan ke tempo lagu.');
      } catch (error) { showToast(`Analisis beat gagal: ${error.message}`); }
      finally { button.disabled = false; button.textContent = 'Analisis tempo lagu'; }
    });
    $$('[data-preset]').forEach(button => button.addEventListener('click', async () => { project.preset = button.dataset.preset; await saveQuietly(); renderAll(); showToast('Preset lokal diterapkan.'); }));
    return;
  }
  if (activePanel === 'compose' || activePanel === 'skills') {
    host.innerHTML = `<label class="prop-label">Arahan video & efek</label><textarea id="creativePrompt" class="prop-input" rows="3" placeholder="Ceritakan video yang kamu mau: suasana, transisi, timing, dan aturan lainnya">${escapeHtml(panelDrafts.creativePrompt ?? project.instruction ?? project.effectInstruction ?? '')}</textarea><label class="prop-label">Teks/caption yang tampil</label><textarea id="captionInput" class="prop-input" rows="2" placeholder="Ketik teks atau lirik yang ingin ditampilkan">${escapeHtml(panelDrafts.caption ?? project.caption ?? '')}</textarea><label class="prop-label">Animasi teks</label><select id="captionAnimation" class="prop-select"><option value="static">Diam</option><option value="fade-up">Fade masuk dari bawah</option></select><div class="prop-note">Skill terpilih dan arahan di atas menjadi konteks untuk AI Chat. Preset menentukan gerakan yang bisa dirender lokal.</div><div class="skill-catalog-heading"><b>Preset efek</b></div><button class="preset-button ${project.preset==='lyric-collage'?'active':''}" data-preset="lyric-collage"><b>Lyric Collage</b><span>Foto, teks sederhana, fade</span></button><button class="preset-button ${project.preset==='zoom-fade'?'active':''}" data-preset="zoom-fade"><b>Zoom + Fade</b><span>Zoom tengah, perpindahan fade</span></button><button class="preset-button ${project.preset==='no-sideways'?'active':''}" data-preset="no-sideways"><b>No Sideways</b><span>Tidak ada gerak kamera ke samping</span></button><button id="sendCreativeToChat" class="button primary" style="width:100%;margin:4px 0 10px">Kirim arahan ke AI Chat</button><div id="skillSavedTop" class="skill-saved-top"></div><div class="skill-search-row"><input id="skillSearch" class="prop-input" placeholder="Cari skill · ketik /nama-skill"><button id="refreshSkills" class="small-button" title="Pindai ulang">↻</button></div><div id="skillCatalog" class="skill-catalog"></div><div class="skill-actions"><span id="skillSelectedCount">0 dipilih</span><button id="saveSelectedSkills" class="small-button">Simpan pilihan</button><button id="importSkill" class="small-button">＋ Impor SKILL.md</button></div><div id="skillEditor" class="skill-editor"><div class="prop-note">Pilih skill untuk konteks dan buka instruksinya.</div></div>`;
    $('#captionAnimation').value=panelDrafts.captionAnimation||project.captionAnimation||'static';
    $('#creativePrompt').addEventListener('input',()=>{project.instruction=$('#creativePrompt').value;project.effectInstruction=project.instruction;panelDrafts.creativePrompt=project.instruction;panelDrafts.effectInstruction=project.effectInstruction;clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(()=>saveQuietly().catch(()=>{}),450);});
    $('#captionInput').addEventListener('input',()=>{project.caption=$('#captionInput').value;panelDrafts.caption=project.caption;renderPreview();clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(()=>saveQuietly().catch(()=>{}),450);});
    $('#captionAnimation').addEventListener('change',()=>{project.captionAnimation=$('#captionAnimation').value;panelDrafts.captionAnimation=project.captionAnimation;saveQuietly().catch(()=>{});});
    $('#sendCreativeToChat').addEventListener('click',()=>{queuedChatPrompt=[project.instruction||project.effectInstruction,project.caption?`Teks yang tampil: ${project.caption}`:'',`Preset: ${project.preset}`].filter(Boolean).join('\n');choosePanel('chat');});
    $$('[data-preset]').forEach(button=>button.addEventListener('click',async()=>{project.preset=button.dataset.preset;await saveQuietly();renderPanel();renderPreview();showToast('Preset efek diterapkan.');}));
    const loadSkillCatalog = async () => {
      const list = $('#skillCatalog'); if (!list) return;
      list.innerHTML = '<div class="prop-note">Memindai folder skill…</div>';
      try {
        const skills = await api.listSkills();
        if (!$('#skillCatalog')) return;
        selectedSkillPaths = new Set(project.selectedSkillPaths || []);
        const draw = () => {
          const query = ($('#skillSearch')?.value || '').trim().replace(/^\//, '').toLowerCase();
          const visible = skills.map((skill,index)=>({skill,index})).filter(({skill})=>!query || `${skill.name} ${skill.relativePath} ${skill.description}`.toLowerCase().includes(query));
          list.innerHTML = visible.length
          ? visible.map(({skill,index}) => `<div class="skill-result ${selectedSkillPaths.has(skill.relativePath)?'selected':''}"><input type="checkbox" data-select-skill="${index}" ${selectedSkillPaths.has(skill.relativePath)?'checked':''} aria-label="Pilih ${escapeHtml(skill.name)}"><button class="skill-result-open" data-read-skill="${index}"><b>${escapeHtml(skill.name)}</b><span>${escapeHtml(skill.relativePath)}</span></button><small class="skill-choice-label">${selectedSkillPaths.has(skill.relativePath)?'Dipilih':'Klik untuk pilih'}</small></div>`).join('')
          : '<div class="media-empty">Belum ada SKILL.md. Tambahkan ke skills/nama-skill/SKILL.md.</div>';
          $('#skillSelectedCount').textContent = `${selectedSkillPaths.size} dipilih`;
          $('#skillSavedTop').innerHTML = `<div class="skill-saved-heading">Tersimpan di proyek <small>${selectedSkillPaths.size}</small></div><div class="skill-chip-list">${[...selectedSkillPaths].map(path=>`<button class="skill-chip" data-open-selected="${escapeHtml(path)}">/${escapeHtml(skills.find(skill=>skill.relativePath===path)?.name || project.skills?.find(skill=>skill.relativePath===path)?.name || path.split('/')[0])}</button>`).join('') || '<span class="prop-note">Belum ada skill dipilih.</span>'}</div>`;
          const updateSkillSelection=async(skill,checked)=>{if(checked)selectedSkillPaths.add(skill.relativePath);else selectedSkillPaths.delete(skill.relativePath);project.selectedSkillPaths=[...selectedSkillPaths];await saveQuietly();draw();};
          $$('[data-select-skill]').forEach(input=>input.addEventListener('change',()=>updateSkillSelection(skills[Number(input.dataset.selectSkill)],input.checked)));
          $$('[data-read-skill]').forEach(button=>button.addEventListener('click',async()=>{
          const skill=skills[Number(button.dataset.readSkill)];
          if(!selectedSkillPaths.has(skill.relativePath)) await updateSkillSelection(skill,true);
          try { const text=await api.readSkill(skill.relativePath); showSkillEditor(skill.relativePath,skill.name,project.skillNotes?.[skill.relativePath] ?? text); }
          catch(error) { showToast(`Skill gagal dibaca: ${error.message}`); }
        }));
          $$('[data-open-selected]').forEach(button=>button.addEventListener('click',async()=>{const path=button.dataset.openSelected;const skill=skills.find(item=>item.relativePath===path)||project.skills?.find(item=>item.relativePath===path);if(skill){const text=skill.content||await api.readSkill(path);showSkillEditor(path,skill.name,project.skillNotes?.[path]??text);}}));
        };
        draw(); $('#skillSearch').addEventListener('input',draw);
        if(activeSkillPath&&$('#skillEditor')?.dataset.path!==activeSkillPath){const current=skills.find(skill=>skill.relativePath===activeSkillPath)||project.skills?.find(skill=>skill.relativePath===activeSkillPath);if(current){const content=project.skillNotes?.[activeSkillPath]??current.content??await api.readSkill(activeSkillPath).catch(()=> '');showSkillEditor(activeSkillPath,current.name,content);}}
      } catch (error) { if ($('#skillCatalog')) list.innerHTML = `<div class="media-empty">Katalog skill gagal dibaca: ${escapeHtml(error.message)}</div>`; }
    };
    $('#refreshSkills').addEventListener('click', loadSkillCatalog);
    loadSkillCatalog();
    $('#saveSelectedSkills').addEventListener('click',async()=>{project.selectedSkillPaths=[...selectedSkillPaths];await saveQuietly();showToast(`${selectedSkillPaths.size} skill disimpan untuk proyek.`);});
    $('#importSkill').addEventListener('click', async () => {
      const skill = await api.importSkill();
      if (!skill) return;
      project.skills = [...(project.skills || []), skill];
      selectedSkillPaths.add(skill.relativePath);
      project.selectedSkillPaths=[...selectedSkillPaths];
      await saveQuietly(); renderPanel(); showToast(`${skill.name} masuk daftar impor proyek.`);
    });
    if (project.skills?.length) {
      $('#skillList').innerHTML = `<div class="prop-label" style="margin-top:14px">Skill tersimpan di proyek</div>` + project.skills.map((skill,index) => `<button class="saved-skill-button" data-project-skill="${index}">◇  ${escapeHtml(skill.name)} <small>· buka editor</small></button>`).join('');
      $$('[data-project-skill]').forEach(button => button.addEventListener('click', () => {
        const skill = project.skills[Number(button.dataset.projectSkill)];
        const key = skill.relativePath || skill.id || `project-skill-${button.dataset.projectSkill}`;
        showSkillEditor(key, skill.name, project.skillNotes?.[key] ?? skill.content ?? 'Instruksi skill belum tersedia. Ketik instruksi lokal untuk skill ini.');
      }));
    }
    return;
  }
  if (activePanel === 'text') {
    host.innerHTML = `<label class="prop-label">Teks pada video</label><textarea id="captionInput" class="prop-input" rows="4" placeholder="Ketik teks yang ingin tampil di video">${escapeHtml(panelDrafts.caption ?? project.caption ?? '')}</textarea><label class="prop-label">Animasi caption</label><select id="captionAnimation" class="prop-select"><option value="static">Diam</option><option value="fade-up">Fade masuk dari bawah</option></select><div class="prop-note">Fade-up diterapkan di preview dan render MP4. Animasi lirik per kata belum tersedia.</div><button id="saveCaption" class="button primary" style="margin-top:12px">Terapkan teks & animasi</button>`;
    $('#captionInput').addEventListener('input',()=>{panelDrafts.caption=$('#captionInput').value;project.caption=panelDrafts.caption;renderPreview();clearTimeout(draftSaveTimer);draftSaveTimer=setTimeout(()=>saveQuietly().catch(()=>{}),450);});
    $('#captionAnimation').value = panelDrafts.captionAnimation || project.captionAnimation || 'static';
    $('#captionAnimation').addEventListener('change',()=>{panelDrafts.captionAnimation=$('#captionAnimation').value;});
    $('#saveCaption').addEventListener('click', async () => { project.caption = $('#captionInput').value; project.captionAnimation = $('#captionAnimation').value; panelDrafts.captionAnimation=project.captionAnimation; await saveQuietly(); renderAll(); showToast('Teks dan animasi diterapkan.'); });
    return;
  }
  if (activePanel === 'api-monitor') {
    host.innerHTML = `<div class="api-monitor-banner"><b>API Monitor</b><span>Catatan request dan token yang digunakan Motion Studio. Sisa kuota resmi lihat dashboard penyedia.</span></div><div id="apiProviderStatus" class="api-provider-status"></div><button id="openApiForms" class="button primary" style="width:100%;margin:10px 0">Butuh API yang tersedia · tambah / atur API</button><div id="apiSettings" class="api-settings hidden"><div class="prop-note">Pilih penyedia, masukkan model ID dan API key dari dashboard-nya. Key disimpan terenkripsi di Windows.</div><label class="prop-label">Provider yang sedang diatur</label><select id="aiActiveProvider" class="prop-select" aria-label="Provider API"></select><div id="aiProviderForms"></div><button id="saveAiSettings" class="button primary" style="width:100%;margin-top:8px">Simpan setelan API</button><div id="aiUsage" class="prop-note" style="margin-top:8px"></div></div><h3 class="api-history-title">Riwayat penggunaan</h3><div id="apiUsageHistory" class="api-usage-history"></div>`;
    try {
      const settings=await api.getAiSettings(); renderAiProviderControls(settings);
      const configured=settings.providers.filter(provider=>provider.configured).length;
      $('#apiProviderStatus').innerHTML=settings.providers.map(provider=>`<button class="api-status-card" data-config-provider="${provider.id}"><b>${escapeHtml(provider.label.replace(' / ChatGPT API',' API').replace(' API API',' API'))}</b><span class="api-status-pill ${provider.configured?'connected':''}">${provider.configured?'Key tersimpan':'Belum tersambung'}</span><small>${provider.configured?`Model: ${escapeHtml(provider.model||'belum diisi')}`:'Klik untuk memasukkan model ID dan API key.'}</small></button>`).join('');
      $('#apiUsageHistory').innerHTML=settings.providers.map(provider=>`<div class="api-usage-row"><b>${escapeHtml(provider.label)}</b><span>${provider.usage?.requests||0} request</span><span>${(provider.usage?.inputTokens||0)+(provider.usage?.outputTokens||0)} token terhitung</span><small>${provider.usage?.lastAt?`Terakhir ${new Date(provider.usage.lastAt).toLocaleString()}`:'Belum ada pemakaian'}</small></div>`).join('')+`<div class="prop-note">${configured?'Usage berasal dari respons API yang diterima aplikasi.':'Belum ada API tersambung. Klik tombol di atas untuk membuka form.'} Limit/masa reset tidak disediakan konsisten oleh API; cek dashboard masing-masing.</div>`;
      $('#openApiForms').addEventListener('click',()=>$('#apiSettings').classList.toggle('hidden'));
      $$('[data-config-provider]').forEach(card=>card.addEventListener('click',()=>{const provider=card.dataset.configProvider;$('#apiSettings').classList.remove('hidden');$('#aiActiveProvider').value=provider;document.querySelector(`#model-${provider}`)?.scrollIntoView({block:'center',behavior:'smooth'});document.querySelector(`#key-${provider}`)?.focus({preventScroll:true});}));
      $('#saveAiSettings').addEventListener('click',async()=>{const providers={};for(const provider of aiSettingsCache.providers)providers[provider.id]={model:$(`#model-${provider.id}`)?.value||'',apiKey:$(`#key-${provider.id}`)?.value||'',clearKey:$(`#clear-${provider.id}`)?.checked||false};try{await api.saveAiSettings({activeProvider:$('#aiActiveProvider').value,providers});apiFormDraft={};showToast('Setelan API tersimpan terenkripsi.');renderPanel();}catch(error){showToast(`Setelan API gagal: ${error.message}`);}});
    } catch(error) { host.innerHTML += `<div class="media-empty">Monitor API gagal dibaca: ${escapeHtml(error.message)}</div>`; }
    return;
  }
  if (activePanel === 'chat') {
    host.innerHTML = `<div class="ai-toolbar"><select id="aiMode" class="prop-select" aria-label="Mode chat"><option value="local">Lokal / manual · tanpa API</option><option value="api">AI cloud · pakai token</option></select><select id="aiActiveProvider" class="prop-select" aria-label="Pilih OpenAI, Claude, atau Gemini"></select></div><div class="skill-pick"><label class="prop-label">Skill untuk konteks chat ini (opsional, maks 3)</label><select id="aiSkillSelect" class="prop-select" multiple size="3"></select></div><div class="chat-bubble local">AI Chat khusus untuk percakapan dan permintaan revisi. Atur koneksi dan pantau token di menu API Monitor.</div><div id="chatLog" class="chat-thread"></div><div class="chat-compose"><input id="localCommand" class="prop-input" placeholder="Ketik instruksi untuk AI atau preset lokal"><button id="sendLocal" class="button primary">Kirim</button></div>`;
    renderChatMessages();
    renderAiProviderControls(fallbackAiSettings());
    $('#aiMode').value=panelDrafts.aiMode||'local';
    loadAiPanelSettings().then(()=>{if(panelDrafts.aiProvider&&$('#aiActiveProvider'))$('#aiActiveProvider').value=panelDrafts.aiProvider;});
    $('#localCommand').value=panelDrafts.chat||'';
    $('#localCommand').addEventListener('input',()=>{panelDrafts.chat=$('#localCommand').value;});
    api.listSkills().then(skills=>{const picker=$('#aiSkillSelect');if(picker){const combined=[...skills,...(project.skills||[])];picker.innerHTML=combined.map((skill,index)=>{const path=skill.relativePath||skill.id||`project-skill-${index}`;return `<option value="${escapeHtml(path)}">${escapeHtml(skill.name)} — ${escapeHtml(path)}</option>`;}).join('');for(const option of picker.options)option.selected=(project.selectedSkillPaths||[]).includes(option.value);if(queuedChatSkillPath){const option=[...picker.options].find(item=>item.value===queuedChatSkillPath);if(option)option.selected=true;queuedChatSkillPath='';}}}).catch(error=>showToast(`Skill untuk chat gagal dimuat: ${error.message}`));
    if(queuedChatPrompt){$('#localCommand').value=queuedChatPrompt;queuedChatPrompt='';$('#localCommand').focus();}
    const sendLocal = async () => {
      const input = $('#localCommand'); const command = input.value.trim(); if (!command) return;
      const history=[...localChatMessages.filter(message=>!message.action)];
      localChatMessages.push({ role: 'local', text: command });
      const proposal = localPresetProposal(command);
      const mode=$('#aiMode').value;
      if(mode==='api'&&!aiSettingsCache.providers.find(provider=>provider.id===$('#aiActiveProvider').value)?.configured){const providerId=$('#aiActiveProvider').value;panelDrafts.chat=command;await saveQuietly();showToast('API belum tersambung. Isi model dan key di API Monitor.');await choosePanel('api-monitor');document.querySelector(`[data-config-provider="${providerId}"]`)?.click();return;}
      if (proposal && mode==='local') {
        pendingProposal = { ...proposal, command };
        localChatMessages.push({ role: 'ai', text: `Rencana revisi: ${proposal.summary}. Menekan Terapkan akan menyimpan revisi baru dan langsung merender MP4 lokal jika foto sudah tersedia.` });
        localChatMessages.push({ action: true, proposal: { ...proposal, command }, providerLabel: 'preset lokal' });
      } else {
        pendingProposal = null;
        if(mode==='local'){
          localChatMessages.push({role:'ai',text:'Instruksi ini belum punya preset lokal. Ganti mode ke AI cloud untuk meminta bantuan model, atau pilih Lyric Collage, Zoom + Fade, atau No Sideways.'});
          project.chatHistory=localChatMessages.filter(message=>!message.action);await saveQuietly();input.value='';renderChatMessages();return;
        }
        localChatMessages.push({ role: 'ai', text: 'Belum ada preset lokal yang cocok. Saya minta saran dari API terpilih…' });
        renderChatMessages(); input.value=''; project.chatHistory=localChatMessages.filter(message=>!message.action); await saveQuietly();
        try {
          const providerIds=[$('#aiActiveProvider').value];
          const response=await api.aiChat({providerId:$('#aiActiveProvider').value,providerIds,prompt:command,history,project:{name:project.name,preset:project.preset,status:project.status,instruction:project.instruction,caption:project.caption,captionAnimation:project.captionAnimation,effectInstruction:project.effectInstruction,assets:project.assets,skills:project.skills},skillNotes:project.skillNotes||{},skillPaths:[...new Set([...(project.selectedSkillPaths||[]),...[...$('#aiSkillSelect').selectedOptions].map(option=>option.value)])]});
          localChatMessages.pop();
          for (const item of response.responses || []) {
            const provider=aiSettingsCache.providers.find(entry=>entry.id===item.providerId);
            if(item.error){localChatMessages.push({role:'ai',text:`${provider?.label||item.providerId}: ${item.error}`});continue;}
            localChatMessages.push({role:'ai',text:`${provider?.label||item.providerId}: ${item.reply}`});
            if(item.proposal)localChatMessages.push({action:true,proposal:{...item.proposal,command},providerLabel:provider?.label||item.providerId});
            if(item.usage)showToast(`${provider?.label||item.providerId}: ${item.usage.inputTokens+item.usage.outputTokens} token terhitung.`);
          }
          project.chatHistory=localChatMessages.filter(message=>!message.action); await saveQuietly();
          renderChatMessages();
        } catch(error) {
          localChatMessages.pop();
          localChatMessages.push({role:'ai',text:`API gagal: ${error.message}`});
          project.chatHistory=localChatMessages.filter(message=>!message.action); await saveQuietly(); renderChatMessages();
        }
        return;
      }
      project.chatHistory = localChatMessages.filter(message => !message.action);
      await saveQuietly();
      input.value = ''; renderChatMessages();
    };
    $('#sendLocal').addEventListener('click', sendLocal);
    $('#localCommand').addEventListener('keydown', event => { if (event.key === 'Enter') sendLocal(); });
    return;
  }
  if (activePanel === 'projects') {
    host.innerHTML = `<div class="project-filters">${[['all','Semua'],['Draft','Draft'],['Revisi','Revisi'],['Final','Final']].map(([value,label])=>`<button class="tab ${projectStatusFilter===value?'active':''}" data-status="${value}">${label}</button>`).join('')}</div><div id="projectCards"></div><button id="deleteProjects" class="button ghost" style="width:100%;margin-top:8px">Pindahkan terpilih ke Recycle Bin</button>`;
    const loadProjects = async () => {
      const items = await api.listProjects();
      const root = $('#projectCards'); if (!root) return;
      const filtered = projectStatusFilter === 'all' ? items : items.filter(p => (p.status || 'Draft') === projectStatusFilter);
      root.innerHTML = filtered.map(p => `<div class="project-card" data-id="${escapeHtml(p.id)}"><div class="project-card-main"><input type="checkbox" aria-label="Pilih ${escapeHtml(p.name)}" style="accent-color:#5ee0cc;margin-right:7px"><b>${escapeHtml(p.name)}</b><span>${escapeHtml(p.status || 'Draft')} · ${p.assets?.length || 0} aset · ${p.revisions?.length || 0} revisi</span></div><select class="project-status-select" data-project-status aria-label="Status ${escapeHtml(p.name)}"><option ${(!p.status||p.status==='Draft')?'selected':''}>Draft</option><option ${p.status==='Revisi'?'selected':''}>Revisi</option><option ${p.status==='Final'?'selected':''}>Final</option></select>${p.latestExport?`<small class="project-output">MP4 terakhir: ${escapeHtml(p.latestExport.split(/[\\/]/).pop())}</small>`:''}</div>`).join('') || `<div class="media-empty">${items.length?'Belum ada karya untuk status ini.':'Belum ada proyek tersimpan.'}</div>`;
      $$('.project-card').forEach(card => card.addEventListener('click', async event => {
        if (event.target?.closest('input,select,button')) return;
        const opened = await api.openProjectById(card.dataset.id); if (opened) { setProject(opened); choosePanel('media'); }
      }));
      $$('.project-card input').forEach(box => box.addEventListener('change', () => box.checked ? selectedProjectIds.add(box.closest('.project-card').dataset.id) : selectedProjectIds.delete(box.closest('.project-card').dataset.id)));
      $$('[data-project-status]').forEach(select => select.addEventListener('change', async () => {
        try { await api.setProjectStatus(select.closest('.project-card').dataset.id, select.value); await loadProjects(); }
        catch (error) { showToast(`Status gagal disimpan: ${error.message}`); }
      }));
    };
    $$('.project-filters .tab').forEach(button => button.addEventListener('click', () => { projectStatusFilter = button.dataset.status; $$('.project-filters .tab').forEach(tab=>tab.classList.toggle('active',tab===button)); loadProjects(); }));
    $('#deleteProjects').addEventListener('click', async () => {
      const result = await api.deleteSelected([...selectedProjectIds]);
      selectedProjectIds.clear(); showToast(result.moved ? `${result.moved} proyek dipindahkan.` : 'Tidak ada karya yang dipindahkan.'); loadProjects();
    });
    loadProjects();
  }
}
function applyBeatDuration() {
  if (!project?.audioAnalysis) return;
  const beats = Number($('#beatsPerPhoto')?.value || project.export?.beatsPerPhoto || 2);
  project.export.beatsPerPhoto = beats;
  project.export.secondsPerPhoto = Number((project.audioAnalysis.beatInterval * beats).toFixed(2));
  project.export.syncToMusic = true;
  renderTimeline(); renderPreview(); renderProperties();
}
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
async function saveQuietly() { if (project) { project = await api.saveProject(project); $('#projectName').value = project.name; } }
function formatGiB(bytes) { return Number.isFinite(Number(bytes)) ? `${(Number(bytes) / (1024 ** 3)).toFixed(1)} GB` : 'n/a'; }
function renderProperties() {
  const host = $('#propertiesContent');
  const selected = project?.assets?.find(a => a.id === selectedAssetId);
  $('#selectedBadge').textContent = selected ? selected.kind : 'Project';
  if (selected) {
    host.innerHTML = `<label class="prop-label">Nama aset</label><input class="prop-input" value="${escapeHtml(selected.name)}" readonly><label class="prop-label">Jenis</label><div class="prop-input">${escapeHtml(selected.kind)}</div><label class="prop-label">Path proyek</label><div class="prop-note" style="overflow-wrap:anywhere">${escapeHtml(selected.path)}</div>`;
  } else {
    host.innerHTML = `<label class="prop-label">Preset aktif</label><select id="presetSelect" class="prop-select"><option value="lyric-collage">Lyric Collage</option><option value="zoom-fade">Zoom + Fade</option><option value="no-sideways">No Sideways</option></select><label class="prop-label">Detik per foto</label><input id="durationInput" class="prop-input" type="number" min="1" max="12" step="0.5" value="${Number(project?.export?.secondsPerPhoto)||3}"><label class="prop-label">Teks video</label><input id="captionProperty" class="prop-input" value="${escapeHtml(project?.caption||'')}" placeholder="Opsional"><div class="prop-note">Preset lokal mengatur efek yang didukung. Skill yang baru ditambahkan perlu pemetaan sebelum mengubah hasil render.</div>`;
    $('#presetSelect').value = project.preset || 'zoom-fade';
    $('#presetSelect').addEventListener('change', e => { project.preset = e.target.value; renderAll(); saveQuietly(); });
    $('#durationInput').addEventListener('change', e => { project.export.secondsPerPhoto = Math.max(1,Math.min(12,Number(e.target.value)||3)); renderTimeline(); renderPreview(); saveQuietly(); });
    $('#captionProperty').addEventListener('change', e => { project.caption = e.target.value; renderAll(); saveQuietly(); });
  }
}
function renderTimeline() {
  const photos = assets('photo'); const audio = assets('audio');
  const total = duration() || 15;
  const timelineWidth = `${Math.round(timelineZoom * 100)}%`;
  $('#tracks').style.width = timelineWidth;
  $('#tracks').style.minWidth = timelineWidth;
  $('#ruler').style.width = `calc(${timelineWidth} - 94px)`;
  $('#photoTrack').innerHTML = photos.map(a => `<div class="clip photo-clip" data-asset-id="${escapeHtml(a.id)}" title="Seret untuk mengubah urutan · ${escapeHtml(a.name)}" style="flex:1">${escapeHtml(a.name)}</div>`).join('');
  enablePhotoDrag($$('.photo-clip'),clip=>clip.dataset.assetId);
  $('#textTrack').innerHTML = project.caption ? `<div class="clip" style="flex:1">${escapeHtml(project.caption)}</div>` : '';
  $('#audioTrack').innerHTML = audio.map(a => `<div class="clip" style="flex:1"><div class="audio-wave"></div></div>`).join('');
  $('#clipCount').textContent = `${photos.length + audio.length + (project.caption ? 1 : 0)} clips`;
  $('#ruler').innerHTML = Array.from({length:6},(_,i)=>`<span>${fmt(total*i/5)}</span>`).join('');
  $('#previewTime').textContent = `00:00 / ${fmt(total)}`;
}
function renderPreview() {
  const photos = assets('photo');
  const asset = photos.find(a => a.id === selectedAssetId) || photos[0];
  const image = $('#previewImage');
  if (!asset) { image.classList.remove('visible','zooming'); $('#emptyPreview').classList.remove('hidden'); }
  else { image.src = fileUrl(asset.path); image.classList.add('visible'); image.classList.toggle('zooming', project.preset !== 'no-sideways'); $('#emptyPreview').classList.add('hidden'); }
  $('#previewCaption').textContent = project.caption || (asset ? 'PREVIEW VIDEO' : '');
  $('#previewCaption').style.display = project.caption || asset ? 'block' : 'none';
  $('#previewCaption').classList.toggle('motion-fade-up', Boolean(project.caption) && project.captionAnimation === 'fade-up');
}
function renderTick() {
  const total = duration(); if (!total) return;
  let t = elapsedAtStart;
  if (playing) t += (performance.now() - playStart) / 1000;
  if (t >= total) { playing = false; t = total; $('#playButton').textContent='▶'; }
  const progress = Math.min(1,t/total);
  $('#playhead').style.left = `${progress*100}%`;
  $('#seekBar').value = String(Math.round(progress*1000));
  $('#transportTime').textContent = fmt(t);
  const photos = assets('photo');
  if (photos.length) {
    const index = Math.min(photos.length-1,Math.floor(t/(Number(project.export.secondsPerPhoto)||3)));
    const desired = photos[index];
    if ($('#previewImage').dataset.asset !== desired.id) { $('#previewImage').dataset.asset = desired.id; $('#previewImage').src=fileUrl(desired.path); }
  }
  requestAnimationFrame(renderTick);
}
function previewAudio(asset) {
  let audio = $('#audioPlayer'); if (!audio) { audio=document.createElement('audio'); audio.id='audioPlayer'; document.body.appendChild(audio); }
  audio.src=fileUrl(asset.path); audio.play().catch(()=>showToast('Audio preview tidak dapat diputar.'));
}
$('#newProject').addEventListener('click', async () => setProject(await api.createProject()));
$('#openProject').addEventListener('click', async () => { try { const p=await api.openProject(); if(p) { setProject(p); showToast('Proyek dibuka.'); } } catch(error) { showToast(`Proyek gagal dibuka: ${error.message}`); } });
$('#saveProject').addEventListener('click', async () => { try { project.name=$('#projectName').value.trim()||'Proyek baru'; await saveQuietly(); showToast('Proyek tersimpan.'); } catch(error) { showToast(`Proyek gagal disimpan: ${error.message}`); } });
$('#projectName').addEventListener('change', async e => { project.name=e.target.value.trim()||'Proyek baru'; await saveQuietly(); });
$('#importButton').addEventListener('click', async () => {
  const kind = activeKind === 'audio' ? 'audio' : activeKind;
  try {
    const added = await api.importMedia(kind);
    if (added.length) {
      const existing = new Set((project.assets || []).map(asset => asset.id));
      project.assets = [...(project.assets || []), ...added.filter(asset => !existing.has(asset.id))];
      activeKind = kind; activePanel = 'media';
      $$('.nav-button').forEach(nav => nav.classList.toggle('active', nav.dataset.panel === 'media'));
      $('#panelTitle').textContent = 'Media'; $('#mediaTabs').style.display = 'flex';
      $$('#mediaTabs .tab').forEach(tab => tab.classList.toggle('active', tab.dataset.kind === kind));
      selectedAssetId = added[0].id;
      await saveQuietly(); renderAll();
      showToast(`${added.length} file ditambahkan dan ditampilkan di ${kind === 'photo' ? 'Foto' : kind === 'audio' ? 'Lagu' : 'Referensi'}.`);
    }
  } catch(error) { showToast(`Pemilih file gagal dibuka: ${error.message}`); }
});
$$('.nav-button').forEach(button => button.addEventListener('click', () => choosePanel(button.dataset.panel)));
$$('#mediaTabs .tab').forEach(button => button.addEventListener('click', () => { activeKind=button.dataset.kind; activePanel='media'; $$('.nav-button').forEach(nav=>nav.classList.toggle('active',nav.dataset.panel==='media')); $('#panelTitle').textContent='Media'; renderPanel(); }));
$('#exportButton').addEventListener('click', async () => {
  try {
    project.name=$('#projectName').value.trim()||'Proyek baru'; await saveQuietly();
    $('#renderStatus').textContent='Merender MP4...'; $('#renderEta').textContent=''; $('#renderProgress i').style.width='0%';
    const stop=api.onExportProgress(({frame,total,remaining})=>{ const pc=total?Math.min(100,Math.round(frame/total*100)):0; $('#renderProgress i').style.width=pc+'%'; $('#renderStatus').textContent=`Render ${pc}%`; $('#renderEta').textContent=Number.isFinite(remaining)?`${fmt(remaining)} tersisa`:''; });
    const result=await api.exportMp4(project); stop();
    if(result.canceled){$('#renderStatus').textContent='Ekspor dibatalkan';return;}
    project.latestExport=result.output; await saveQuietly(); $('#renderProgress i').style.width='100%'; $('#renderStatus').textContent='Ekspor selesai'; $('#renderEta').textContent=''; showToast('MP4 berhasil diekspor.');
  } catch(error) { $('#renderStatus').textContent='Render gagal'; $('#renderEta').textContent=''; showToast(`Gagal ekspor: ${error.message}`); }
});
$('#playButton').addEventListener('click',()=>{if(!duration())return; if(playing){elapsedAtStart += (performance.now()-playStart)/1000;playing=false;$('#playButton').textContent='▶';}else{if(elapsedAtStart>=duration())elapsedAtStart=0;playStart=performance.now();playing=true;$('#playButton').textContent='Ⅱ';}});
$('#seekBar').addEventListener('input',e=>{elapsedAtStart=duration()*Number(e.target.value)/1000;playStart=performance.now();playing=false;$('#playButton').textContent='▶';});
$('#fitPreview').addEventListener('click',()=>showToast('Preview mengikuti rasio kotak 1:1.'));
async function checkForAppUpdate(manual = false) {
  const button = $('#checkUpdates');
  if (button) button.disabled = true;
  try {
    const result = await api.checkUpdates();
    if (result.available) {
      $('#updateDialogText').textContent = `${result.releaseName} tersedia. Build terpasang ${String(result.currentCommit || '').slice(0, 7)} · build terbaru ${String(result.latestCommit || '').slice(0, 7)}.`;
      if (!$('#updateDialog').open) $('#updateDialog').showModal();
    } else if (manual) showToast(result.status === 'no-release' ? 'Belum ada Release terbaru yang bisa dicek.' : 'Versi terpasang sudah terbaru.');
  } catch (error) {
    if (manual) showToast(`Cek update gagal: ${error.message}`);
  } finally { if (button) button.disabled = false; }
}
$('#checkUpdates').addEventListener('click',()=>checkForAppUpdate(true));
$('#laterUpdate').addEventListener('click',()=>$('#updateDialog').close());
$('#downloadUpdate').addEventListener('click',async()=>{try{await api.downloadUpdate();$('#updateDialog').close();showToast('Installer terbaru dibuka di browser. Tutup aplikasi sebelum memasang.');}catch(error){showToast(`Installer gagal dibuka: ${error.message}`);}});
$('#zoomIn').addEventListener('click',()=>{timelineZoom=Math.min(4,timelineZoom*1.25);renderTimeline();});
$('#zoomOut').addEventListener('click',()=>{timelineZoom=Math.max(.5,timelineZoom/1.25);renderTimeline();});
$('#toggleDetails').addEventListener('click',()=>showToast('RAM dan ruang disk diperbarui otomatis. GPU/VRAM ditampilkan jika Windows menyediakan datanya.'));
async function updateSystem(){
  try {
    const stats=await api.getSystemStats();
    $('#ramValue').textContent=`${formatGiB(stats.memory?.free)} / ${formatGiB(stats.memory?.total)}`;
    $('#diskValue').textContent=stats.disk?`${formatGiB(stats.disk.free)} bebas`:'n/a';
    const gpu=stats.gpu;
    $('#gpuValue').textContent=gpu?.name||'Tidak ditemukan';
    const total=Number(gpu?.dedicatedTotal); const used=Number(gpu?.dedicatedUsed);
    $('#vramValue').textContent=total>0&&Number.isFinite(used)?`${formatGiB(used)} / ${formatGiB(total)}`:total>0?`${formatGiB(total)} total · pemakaian n/a`:'Pemakaian n/a';
  } catch { $('#ramValue').textContent='n/a'; $('#diskValue').textContent='n/a'; $('#gpuValue').textContent='n/a'; $('#vramValue').textContent='n/a'; }
  setTimeout(updateSystem,10000);
}
(async()=>{project=await api.createProject();await updateSystem();renderAll();requestAnimationFrame(renderTick);setTimeout(()=>checkForAppUpdate(false),2500);})();
