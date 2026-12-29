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
let effective = { plan: {}, applied: [], guideOnly: [] };
let aiSettingsCache = { providers: [] };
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
  const count = assets('photo').length;
  if (!count) return 0;
  const plan = effective.plan;
  if (assets('audio').length && plan.songEnd > (plan.songStart || 0)) return plan.songEnd - (plan.songStart || 0);
  const sec = plan.secondsPerPhoto || Number(project?.export?.secondsPerPhoto) || 3;
  const fade = plan.transition === 'cut' ? 0 : Math.min(plan.transitionSeconds || 0.45, sec / 2);
  return count * sec - (count - 1) * fade;
}
async function refreshPlan() { effective = await api.resolvePlan(project); }
function setProject(value) {
  project = value;
  localChatMessages = Array.isArray(value.chatHistory) ? [...value.chatHistory] : [];
  $('#projectName').value = project.name || 'Proyek baru';
  refreshPlan().then(renderAll).catch(error => showToast(error.message));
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
  return ({media:'Media',audio:'Audio',compose:'Arahan','api-monitor':'API Monitor',projects:'Koleksi karya'})[panel] || 'Media';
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
  forms.innerHTML = providers.map(provider => {const draft=apiFormDraft[provider.id]||{};return `<div class="ai-provider-card" data-provider-form="${provider.id}"><b>${escapeHtml(provider.label)}</b><label class="prop-label">Model ID</label><input id="model-${provider.id}" class="prop-input" value="${escapeHtml(draft.model ?? provider.model ?? '')}" list="models-${provider.id}" placeholder="pilih setelah ambil daftar model"><datalist id="models-${provider.id}"></datalist><button class="small-button" data-models="${provider.id}">Simpan &amp; ambil model</button><label class="prop-label">API key <small>(kosongkan untuk mempertahankan key tersimpan)</small></label><input id="key-${provider.id}" class="prop-input" type="password" autocomplete="new-password" value="${escapeHtml(draft.apiKey||'')}" placeholder="${provider.configured ? 'Sudah tersimpan' : 'tempel API key'}"><label class="ai-clear-key"><input id="clear-${provider.id}" type="checkbox" ${draft.clearKey?'checked':''}> Hapus key tersimpan</label><div class="ai-usage-line">${provider.usage?.requests || 0} request · ${provider.usage?.inputTokens || 0} masuk / ${provider.usage?.outputTokens || 0} keluar · kuota tersisa cek dashboard</div><button class="small-button" data-test-provider="${provider.id}">Tes API (pakai token)</button> <button class="small-button" data-dashboard="${provider.id}">Buka dashboard key</button></div>`;}).join('');
  providers.forEach(provider=>{const id=provider.id;const update=()=>apiFormDraft[id]={model:$(`#model-${id}`)?.value||'',apiKey:$(`#key-${id}`)?.value||'',clearKey:$(`#clear-${id}`)?.checked||false};$(`#model-${id}`)?.addEventListener('input',update);$(`#key-${id}`)?.addEventListener('input',update);$(`#clear-${id}`)?.addEventListener('change',update);});
  if ($('#aiUsage')) $('#aiUsage').textContent = 'Token dihitung dari respons API. Sisa kuota dan tanggal reset dicek di dashboard penyedia.';
  $$('[data-models]').forEach(button => button.addEventListener('click', async () => {
    const id = button.dataset.models;
    try {
      button.disabled = true;
      await api.saveAiSettings({ activeProvider: id, providers: Object.fromEntries(providers.map(provider => [provider.id, { model: $(`#model-${provider.id}`)?.value || '', apiKey: $(`#key-${provider.id}`)?.value || '', clearKey: $(`#clear-${provider.id}`)?.checked || false }])) });
      const models = await api.listAiModels(id);
      $(`#models-${id}`).innerHTML = models.map(model => `<option value="${escapeHtml(model)}"></option>`).join('');
      $(`#model-${id}`).focus();
      showToast(`Key valid. ${models.length} model tersedia, pilih di kolom Model ID lalu Tes API.`);
    } catch (error) { showToast(`Gagal: ${error.message}`); }
    finally { button.disabled = false; }
  }));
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
function choosePanel(name) {
  if (activePanel === 'api-monitor') $$('[data-provider-form]').forEach(card=>{const id=card.dataset.providerForm;apiFormDraft[id]={model:$(`#model-${id}`)?.value||'',apiKey:$(`#key-${id}`)?.value||'',clearKey:$(`#clear-${id}`)?.checked||false};});
  activePanel = name;
  $$('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
  $('#panelTitle').textContent = panelName(name);
  $('#mediaTabs').style.display = ['media','audio'].includes(name) ? 'flex' : 'none';
  $('#importButton').style.display = ['media','audio'].includes(name) ? 'grid' : 'none';
  $('#libraryButton').style.display = ['media','audio'].includes(name) ? 'block' : 'none';
  if (name === 'audio') activeKind = 'audio';
  if (name === 'media') activeKind = 'photo';
  $('.workspace').classList.toggle('composing', name === 'compose');
  return renderPanel();
}
async function renderPanel() {
  const host = $('#panelContent');
  host.classList.toggle('chat-panel-content', activePanel === 'compose');
  if (activePanel === 'media' || activePanel === 'audio') {
    $$('#mediaTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.kind === activeKind));
    const list = assets(activeKind);
    if (!list.length) {
      host.innerHTML = `<div class="media-empty"><strong>${activeKind === 'photo' ? 'Belum ada foto' : activeKind === 'audio' ? 'Belum ada lagu' : 'Belum ada video referensi'}</strong>Pilih tombol + untuk mengambil file dari Windows.</div>`;
    } else if (activeKind === 'photo' || activeKind === 'video') {
      const referenceId = project.referenceAssetId || list.find(asset => asset.kind === 'video')?.id;
      host.innerHTML = `<div class="media-summary">${list.length} ${activeKind === 'photo' ? 'foto' : 'referensi'} di proyek${activeKind === 'video' ? ' · pilih satu untuk analisis gaya' : ''}</div><div class="media-grid">${list.map(a => {
        const isReference = activeKind === 'video' && a.id === referenceId;
        const selected = activeKind === 'video' ? isReference : a.id === selectedAssetId;
        return `<div class="media-card ${selected ? 'selected' : ''} ${isReference ? 'reference-selected' : ''}" data-id="${a.id}">${a.kind === 'video' ? `<div class="reference-thumb"><video src="${fileUrl(a.path)}" preload="metadata" muted></video><button class="reference-play" data-preview-video="${a.id}" aria-label="Preview ${escapeHtml(a.name)}" title="Preview video">▶</button></div>` : `<img src="${fileUrl(a.path)}" alt="" onerror=\"this.alt='Gambar gagal dimuat'\">`}<div class="asset-name">${escapeHtml(a.name)}${isReference ? '<small> · dipakai sebagai referensi</small>' : ''}</div></div>`;
      }).join('')}</div>`;
      $$('.media-card').forEach(card => card.addEventListener('click', async () => {
        selectedAssetId = card.dataset.id;
        if (activeKind === 'video') project.referenceAssetId = card.dataset.id;
        renderProperties(); renderPanel();
        if (activeKind === 'video') {
          try { await saveQuietly(); renderAll(); }
          catch (error) { showToast(`Referensi video gagal disimpan: ${error.message}`); }
        }
      }));
      $$('[data-preview-video]').forEach(button => button.addEventListener('click', () => {
        const asset = list.find(item => item.id === button.dataset.previewVideo);
        if (asset) showVideo(asset.path);
      }));
      if(activeKind==='photo') enablePhotoDrag($$('.media-card'),card=>card.dataset.id);
    } else {
      host.innerHTML = `<div class="media-summary">${list.length} lagu di proyek</div>` + list.map(a => `<div class="list-row audio-row ${a.id === selectedAssetId ? 'selected' : ''}"><button class="audio-select" data-audio-select="${a.id}" aria-pressed="${a.id === selectedAssetId}" title="Pilih lagu"><span>♫</span><span class="row-name">${escapeHtml(a.name)}</span></button><button class="small-button" data-play="${a.id}" aria-label="Putar ${escapeHtml(a.name)}" title="Putar lagu">▶</button></div>`).join('');
      const selectAudio = id => {
        selectedAssetId = id;
        const player = $('#audioPlayer');
        if (player && !player.paused) player.pause();
        $$('[data-audio-select]').forEach(item => {
          const selected = item.dataset.audioSelect === selectedAssetId;
          item.classList.toggle('selected', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
      };
      $$('[data-audio-select]').forEach(button => button.addEventListener('click', () => selectAudio(button.dataset.audioSelect)));
      $$('[data-play]').forEach(button => button.addEventListener('click', event => {
        event.stopPropagation();
        const asset = list.find(item => item.id === button.dataset.play);
        if (asset) { selectAudio(asset.id); previewAudio(asset); }
      }));
    }
    return;
  }
  if (activePanel === 'compose') { await renderComposer(host); return; }
  if (activePanel === 'api-monitor') {
    host.innerHTML = `<div class="api-monitor-banner"><b>API Monitor</b><span>Catatan request dan token yang digunakan Motion Studio. Sisa kuota resmi lihat dashboard penyedia.</span></div><div id="apiProviderStatus" class="api-provider-status"></div><button id="openApiForms" class="button primary" style="width:100%;margin:10px 0">Butuh API yang tersedia · tambah / atur API</button><div id="apiSettings" class="api-settings hidden"><div class="prop-note"><b>Syarat supaya tersambung:</b><br>1. API key dari dashboard penyedia (login ChatGPT/Claude/Google biasa bukan API key).<br>2. Saldo atau kuota API aktif di akun itu.<br>3. Internet.<br>4. Model: tempel key, klik <b>Simpan &amp; ambil model</b>, lalu pilih dari daftar.<br>Key disimpan terenkripsi di Windows.</div><label class="prop-label">Provider yang sedang diatur</label><select id="aiActiveProvider" class="prop-select" aria-label="Provider API"></select><div id="aiProviderForms"></div><button id="saveAiSettings" class="button primary" style="width:100%;margin-top:8px">Simpan setelan API</button><div id="aiUsage" class="prop-note" style="margin-top:8px"></div></div><h3 class="api-history-title">Riwayat penggunaan</h3><div id="apiUsageHistory" class="api-usage-history"></div>`;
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
async function saveQuietly() { if (project) { project = await api.saveProject(project); $('#projectName').value = project.name; await refreshPlan(); } }
function formatGiB(bytes) { return Number.isFinite(Number(bytes)) ? `${(Number(bytes) / (1024 ** 3)).toFixed(1)} GB` : 'n/a'; }
function renderProperties() {
  const host = $('#propertiesContent');
  const selected = project?.assets?.find(a => a.id === selectedAssetId);
  $('#selectedBadge').textContent = selected ? selected.kind : 'Project';
  if (selected) {
    host.innerHTML = `<label class="prop-label">Nama aset</label><input class="prop-input" value="${escapeHtml(selected.name)}" readonly><label class="prop-label">Jenis</label><div class="prop-input">${escapeHtml(selected.kind)}</div><label class="prop-label">Path proyek</label><div class="prop-note" style="overflow-wrap:anywhere">${escapeHtml(selected.path)}</div>`;
  } else {
    host.innerHTML = `<label class="prop-label">Detik per foto</label><input id="durationInput" class="prop-input" type="number" min="0.3" max="60" step="0.1" value="${effective.plan.secondsPerPhoto||3}"><label class="prop-label">Teks video</label><input id="captionProperty" class="prop-input" value="${escapeHtml(project?.caption||'')}" placeholder="Opsional"><div class="prop-note">Transisi, gerak, skill, dan lainnya diatur lewat menu Arahan.</div>`;
    $('#durationInput').addEventListener('change', e => { project.export.secondsPerPhoto = Math.max(0.3,Math.min(60,Number(e.target.value)||3)); project.plan = { ...project.plan, secondsPerPhoto: project.export.secondsPerPhoto }; saveQuietly().then(renderAll); });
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
  else { image.src = fileUrl(asset.path); image.classList.add('visible'); image.classList.toggle('zooming', effective.plan.motion !== 'still'); $('#emptyPreview').classList.add('hidden'); }
  $('#previewCaption').textContent = project.caption || (asset ? 'PREVIEW VIDEO' : '');
  $('#previewCaption').style.display = project.caption || asset ? 'block' : 'none';
  $('#previewCaption').classList.toggle('motion-fade-up', Boolean(project.caption) && effective.plan.textAnimation === 'fade-up');
}
function renderTick() {
  const total = duration(); if (!total) { requestAnimationFrame(renderTick); return; }
  let t = elapsedAtStart;
  if (playing) t += (performance.now() - playStart) / 1000;
  if (t >= total) { playing = false; t = total; $('#playButton').textContent='▶'; }
  const progress = Math.min(1,t/total);
  $('#playhead').style.left = `${progress*100}%`;
  $('#seekBar').value = String(Math.round(progress*1000));
  $('#transportTime').textContent = fmt(t);
  const lyrics = effective.plan.lyrics || [];
  if (lyrics.length) { const line = lyrics.find(item => t >= item.start && t < item.end); $('#previewCaption').textContent = line?.text || ''; $('#previewCaption').style.display = line ? 'block' : 'none'; }
  const photos = assets('photo');
  if (photos.length) {
    const index = Math.min(photos.length-1,Math.floor(t/(total/photos.length)));
    const desired = photos[index];
    if ($('#previewImage').dataset.asset !== desired.id) { $('#previewImage').dataset.asset = desired.id; $('#previewImage').src=fileUrl(desired.path); }
  }
  requestAnimationFrame(renderTick);
}
function previewAudio(asset) {
  let audio = $('#audioPlayer'); if (!audio) { audio=document.createElement('audio'); audio.id='audioPlayer'; document.body.appendChild(audio); }
  if (audio.src !== fileUrl(asset.path)) audio.src=fileUrl(asset.path);
  audio.play().catch(()=>showToast('Audio preview tidak dapat diputar.'));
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
      if (kind === 'video') project.referenceAssetId = added[0].id;
      await saveQuietly(); renderAll();
      showToast(`${added.length} file ditambahkan dan ditampilkan di ${kind === 'photo' ? 'Foto' : kind === 'audio' ? 'Lagu' : 'Referensi'}.`);
    }
  } catch(error) { showToast(`Pemilih file gagal dibuka: ${error.message}`); }
});
$('#libraryButton').addEventListener('click', async () => {
  try {
    const added = await api.importLibrary(activeKind);
    project.assets = [...(project.assets || []), ...added.filter(a => !(project.assets || []).some(b => b.id === a.id))];
    await saveQuietly(); renderAll();
    showToast(added.length ? `${added.length} file dari koleksi ditambahkan.` : 'Tidak ada file baru di koleksi.');
  } catch (error) { showToast(`Koleksi gagal dimuat: ${error.message}`); }
});
function showVideo(file) { $('#videoResult').src = fileUrl(file); $('#videoDialog').showModal(); $('#videoResult').play().catch(() => {}); }
$('#closeVideo').addEventListener('click', () => { $('#videoResult').pause(); $('#videoDialog').close(); });
$('#previewButton').addEventListener('click', async () => {
  const button = $('#previewButton'); button.disabled = true;
  try { await saveQuietly(); $('#renderStatus').textContent = 'Membuat preview...'; const result = await api.previewMp4(project); $('#renderStatus').textContent = 'Preview siap'; showVideo(result.output); }
  catch (error) { $('#renderStatus').textContent = 'Preview gagal'; showToast(`Preview gagal: ${error.message}`); }
  finally { button.disabled = false; }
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
    project.latestExport=result.output; await saveQuietly(); $('#renderProgress i').style.width='100%'; $('#renderStatus').textContent='Ekspor selesai'; $('#renderEta').textContent=''; showToast('MP4 berhasil diekspor.'); showVideo(result.output);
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
(async()=>{project=await api.createProject();await refreshPlan();await updateSystem();renderAll();requestAnimationFrame(renderTick);setTimeout(()=>checkForAppUpdate(false),2500);})();
