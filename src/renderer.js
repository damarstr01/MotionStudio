const api = window.motionStudio;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let project = null;
let activePanel = 'media';
let activeKind = 'photo';
let selectedAssetId = null;
let selectedProjectIds = new Set();
let projectStatusFilter = 'all';
let localChatMessages = [];
let pendingProposal = null;
let aiSettingsCache = { providers: [] };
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
function renderAll() {
  if (!project) return;
  renderPanel(); renderProperties(); renderTimeline(); renderPreview();
}
function panelName(panel) {
  return ({media:'Media',audio:'Audio',text:'Teks',effects:'Efek',skills:'Skill & preset',chat:'AI Chat',projects:'Koleksi karya'})[panel] || 'Media';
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
  activePanel = name;
  $$('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
  $('#panelTitle').textContent = panelName(name);
  $('#mediaTabs').style.display = ['media','audio'].includes(name) ? 'flex' : 'none';
  $('#importButton').style.display = ['media','audio'].includes(name) ? 'grid' : 'none';
  if (name === 'audio') activeKind = 'audio';
  if (name === 'media') activeKind = 'photo';
  renderPanel();
}
function renderPanel() {
  const host = $('#panelContent');
  if (activePanel === 'media' || activePanel === 'audio') {
    $$('#mediaTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.kind === activeKind));
    const list = assets(activeKind);
    if (!list.length) {
      host.innerHTML = `<div class="media-empty"><strong>${activeKind === 'photo' ? 'Belum ada foto' : activeKind === 'audio' ? 'Belum ada lagu' : 'Belum ada video referensi'}</strong>Pilih tombol + untuk mengambil file dari Windows.</div>`;
    } else if (activeKind === 'photo' || activeKind === 'video') {
      host.innerHTML = `<div class="media-grid">${list.map(a => `<div class="media-card ${a.id === selectedAssetId ? 'selected' : ''}" data-id="${a.id}">${a.kind === 'video' ? `<video src="${fileUrl(a.path)}"></video>` : `<img src="${fileUrl(a.path)}" alt="">`}<div class="asset-name">${escapeHtml(a.name)}</div></div>`).join('')}</div>`;
      $$('.media-card').forEach(card => card.addEventListener('click', () => { selectedAssetId = card.dataset.id; renderProperties(); renderPanel(); }));
    } else {
      host.innerHTML = list.map(a => `<div class="list-row"><span>♫</span><span class="row-name">${escapeHtml(a.name)}</span><button class="small-button" data-play="${a.id}">▶</button></div>`).join('');
      $$('[data-play]').forEach(b => b.addEventListener('click', () => previewAudio(list.find(a => a.id === b.dataset.play))));
    }
    return;
  }
  if (activePanel === 'skills' || activePanel === 'effects') {
    host.innerHTML = `<div class="prop-note">Preset lokal berjalan tanpa API. Skill dibaca dari folder <b>skills/**/SKILL.md</b>, seperti katalog skill Claude.</div><button class="preset-button ${project.preset==='lyric-collage'?'active':''}" data-preset="lyric-collage"><b>Lyric Collage</b><span>Kolase foto dan teks dari skill Internlab</span></button><button class="preset-button ${project.preset==='zoom-fade'?'active':''}" data-preset="zoom-fade"><b>Zoom + Fade</b><span>Zoom pelan, perpindahan fade dari tengah</span></button><button class="preset-button ${project.preset==='no-sideways'?'active':''}" data-preset="no-sideways"><b>No Sideways</b><span>Tidak memakai gerakan ke samping</span></button><div class="skill-catalog-heading"><b>Skill terdeteksi</b><button id="refreshSkills" class="small-button" title="Pindai ulang">↻</button></div><div id="skillCatalog" class="skill-catalog"></div><button id="importSkill" class="button ghost" style="width:100%;margin-top:10px">＋ Impor SKILL.md dari lokasi lain</button><div id="skillList"></div>`;
    $$('[data-preset]').forEach(b => b.addEventListener('click', () => { project.preset = b.dataset.preset; renderAll(); saveQuietly(); showToast('Preset lokal diterapkan.'); }));
    const loadSkillCatalog = async () => {
      const list = $('#skillCatalog'); if (!list) return;
      list.innerHTML = '<div class="prop-note">Memindai folder skill…</div>';
      try {
        const skills = await api.listSkills();
        if (!$('#skillCatalog')) return;
        list.innerHTML = skills.length
          ? skills.map((s,index) => `<button class="skill-card" data-read-skill="${index}"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(s.relativePath)}</span><small>${escapeHtml(s.description)}</small><em>Perlu pemetaan preset untuk memengaruhi render · klik untuk baca</em></button>`).join('')
          : '<div class="media-empty">Belum ada SKILL.md. Tambahkan ke skills/nama-skill/SKILL.md.</div>';
        $$('[data-read-skill]').forEach(button=>button.addEventListener('click',async()=>{
          const skill=skills[Number(button.dataset.readSkill)];
          try { const text=await api.readSkill(skill.relativePath); alert(`${skill.name}\n\n${text.slice(0,12000)}`); }
          catch(error) { showToast(`Skill gagal dibaca: ${error.message}`); }
        }));
      } catch (error) { if ($('#skillCatalog')) list.innerHTML = `<div class="media-empty">Katalog skill gagal dibaca: ${escapeHtml(error.message)}</div>`; }
    };
    $('#refreshSkills').addEventListener('click', loadSkillCatalog);
    loadSkillCatalog();
    $('#importSkill').addEventListener('click', async () => {
      const skill = await api.importSkill();
      if (!skill) return;
      project.skills = [...(project.skills || []), skill];
      await saveQuietly(); renderPanel(); showToast(`${skill.name} masuk daftar impor proyek.`);
    });
    if (project.skills?.length) $('#skillList').innerHTML = `<div class="prop-label" style="margin-top:14px">Impor manual proyek</div>` + project.skills.map(s => `<div class="list-row"><span>◇</span><span class="row-name">${escapeHtml(s.name)} · perlu pemetaan preset</span></div>`).join('');
    return;
  }
  if (activePanel === 'text') {
    host.innerHTML = `<label class="prop-label">Teks pada video</label><textarea id="captionInput" class="prop-input" rows="4" placeholder="Ketik teks yang ingin tampil di video">${escapeHtml(project.caption || '')}</textarea><div class="prop-note">Teks ini tampil di bagian bawah video selama durasi klip. Penempatan lirik per kata dan animasi per karakter belum tersedia pada versi awal.</div><button id="saveCaption" class="button primary" style="margin-top:12px">Terapkan teks</button>`;
    $('#saveCaption').addEventListener('click', () => { project.caption = $('#captionInput').value; renderAll(); saveQuietly(); showToast('Teks diperbarui.'); });
    return;
  }
  if (activePanel === 'chat') {
    host.innerHTML = `<div class="ai-toolbar"><select id="aiMode" class="prop-select" aria-label="Mode chat"><option value="local">Lokal / manual · tanpa API</option><option value="api">AI cloud · pakai token</option></select><select id="aiActiveProvider" class="prop-select" aria-label="Penyedia AI"></select><button id="toggleAiSettings" class="small-button">API / Setelan</button></div><label class="ai-broadcast"><input id="aiBroadcast" type="checkbox"> Kirim ke semua API yang sudah disetel sekaligus</label><div id="aiSettings" class="ai-settings hidden"><div class="prop-note">AI cloud mengirim instruksi teks, ringkasan proyek, dan skill yang kamu pilih ke penyedia terpilih. Foto, lagu, dan video tidak dikirim. API key disimpan terenkripsi di Windows. Akun ChatGPT/Claude/Gemini biasa tidak otomatis menjadi API key.</div><div id="aiProviderForms"></div><button id="saveAiSettings" class="button primary" style="width:100%;margin-top:8px">Simpan setelan API</button><div id="aiUsage" class="prop-note" style="margin-top:8px"></div></div><div class="skill-pick"><label class="prop-label">Pakai skill untuk permintaan ini (opsional, maks 3)</label><select id="aiSkillSelect" class="prop-select" multiple size="3"></select></div><div class="chat-bubble local">Mode lokal tidak memakai token. Mode AI cloud mengirim teks permintaan ke penyedia API terpilih dan menghitung token dari respons. Kuota sisa dicek di dashboard penyedia.</div><div id="chatLog" class="chat-thread"></div><div class="chat-compose"><input id="localCommand" class="prop-input" placeholder="contoh: lirik masuk lembut, jangan geser ke samping"><button id="sendLocal" class="button primary">Kirim</button></div>`;
    renderChatMessages();
    const loadAiPanel = async () => {
      const select=$('#aiActiveProvider'); if(!select)return;
      try {
        const settings=await api.getAiSettings(); aiSettingsCache=settings;
        if(!$('#aiActiveProvider'))return;
        select.innerHTML=settings.providers.map(p=>`<option value="${p.id}">${escapeHtml(p.label)}${p.configured?' · siap':' · belum disetel'}</option>`).join('');
        select.value=settings.activeProvider;
        $('#aiProviderForms').innerHTML=settings.providers.map(p=>`<div class="ai-provider-card"><b>${escapeHtml(p.label)}</b><label class="prop-label">Model ID</label><input id="model-${p.id}" class="prop-input" value="${escapeHtml(p.model)}" placeholder="isi ID model dari dashboard"><label class="prop-label">API key <small>(kosongkan untuk mempertahankan key tersimpan)</small></label><input id="key-${p.id}" class="prop-input" type="password" autocomplete="new-password" placeholder="${p.configured?'Sudah tersimpan':'tempel API key'}"><label class="ai-clear-key"><input id="clear-${p.id}" type="checkbox"> Hapus key tersimpan</label><div class="ai-usage-line">${p.usage.requests||0} request · ${p.usage.inputTokens||0} masuk / ${p.usage.outputTokens||0} keluar · kuota tersisa ditampilkan oleh penyedia</div><button class="small-button" data-test-provider="${p.id}">Tes API (pakai token)</button> <button class="small-button" data-dashboard="${p.id}">Buka dashboard key</button></div>`).join('');
        $('#aiUsage').textContent='Token terpakai dihitung dari respons yang diterima Motion Studio. Batas dan tanggal reset resmi tidak disediakan semua API; cek dashboard tiap penyedia.';
        $$('[data-dashboard]').forEach(button=>button.addEventListener('click',()=>api.openAiDashboard(button.dataset.dashboard)));
        $$('[data-test-provider]').forEach(button=>button.addEventListener('click',async()=>{
          try { const result=await api.testAiProvider(button.dataset.testProvider); await loadAiPanel(); showToast(`API tersambung. Tes memakai ${result.usage.inputTokens+result.usage.outputTokens} token total terhitung.`); }
          catch(error) { showToast(`Tes API gagal: ${error.message}`); }
        }));
      } catch(error) { showToast(`Setelan AI gagal dimuat: ${error.message}`); }
    };
    $('#toggleAiSettings').addEventListener('click',()=>$('#aiSettings').classList.toggle('hidden'));
    $('#saveAiSettings').addEventListener('click',async()=>{
      const providers={};
      for(const id of ['openai','anthropic','gemini'])providers[id]={model:$(`#model-${id}`).value,apiKey:$(`#key-${id}`).value,clearKey:$(`#clear-${id}`).checked};
      try { await api.saveAiSettings({activeProvider:$('#aiActiveProvider').value,providers}); await loadAiPanel(); showToast('Setelan API disimpan terenkripsi.'); }
      catch(error){showToast(`Setelan API gagal: ${error.message}`);}
    });
    api.listSkills().then(skills=>{const picker=$('#aiSkillSelect');if(picker)picker.innerHTML=skills.map(s=>`<option value="${escapeHtml(s.relativePath)}">${escapeHtml(s.name)} — ${escapeHtml(s.relativePath)}</option>`).join('');});
    loadAiPanel();
    const sendLocal = async () => {
      const input = $('#localCommand'); const command = input.value.trim(); if (!command) return;
      const history=[...localChatMessages.filter(message=>!message.action)];
      localChatMessages.push({ role: 'local', text: command });
      const proposal = localPresetProposal(command);
      const mode=$('#aiMode').value;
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
          const providerIds=$('#aiBroadcast').checked?aiSettingsCache.providers.filter(provider=>provider.configured).map(provider=>provider.id):[$('#aiActiveProvider').value];
          const response=await api.aiChat({providerId:$('#aiActiveProvider').value,providerIds,prompt:command,history,project:{name:project.name,preset:project.preset,status:project.status,assets:project.assets},skillPaths:[...$('#aiSkillSelect').selectedOptions].map(option=>option.value)});
          localChatMessages.pop();
          for (const item of response.responses || []) {
            const provider=aiSettingsCache.providers.find(entry=>entry.id===item.providerId);
            if(item.error){localChatMessages.push({role:'ai',text:`${provider?.label||item.providerId}: ${item.error}`});continue;}
            localChatMessages.push({role:'ai',text:`${provider?.label||item.providerId}: ${item.reply}`});
            if(item.proposal)localChatMessages.push({action:true,proposal:{...item.proposal,command},providerLabel:provider?.label||item.providerId});
            if(item.usage)$('#aiUsage').textContent=`${provider?.label||item.providerId}: ${item.usage.requests} request · ${item.usage.inputTokens} token masuk / ${item.usage.outputTokens} token keluar. Kuota/reset cek dashboard.`;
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
  $('#photoTrack').innerHTML = photos.map(a => `<div class="clip" title="${escapeHtml(a.name)}" style="flex:1">${escapeHtml(a.name)}</div>`).join('');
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
$('#openProject').addEventListener('click', async () => { const p=await api.openProject(); if(p) setProject(p); });
$('#saveProject').addEventListener('click', async () => { project.name=$('#projectName').value.trim()||'Proyek baru'; await saveQuietly(); showToast('Proyek tersimpan.'); });
$('#projectName').addEventListener('change', async e => { project.name=e.target.value.trim()||'Proyek baru'; await saveQuietly(); });
$('#importButton').addEventListener('click', async () => {
  const kind = activePanel === 'audio' ? 'audio' : activeKind;
  const added = await api.importMedia(kind);
  if (added.length) { selectedAssetId = added[0].id; renderAll(); showToast(`${added.length} file ditambahkan ke proyek.`); }
});
$$('.nav-button').forEach(button => button.addEventListener('click', () => choosePanel(button.dataset.panel)));
$$('#mediaTabs .tab').forEach(button => button.addEventListener('click', () => { activeKind=button.dataset.kind; if(activeKind==='audio') activePanel='media'; renderPanel(); }));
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
$('#checkUpdates').addEventListener('click',async()=>{try{await api.openUpdates();showToast('GitHub Actions terbuka. Cek run terbaru dan unduh MotionStudio-Windows jika selesai.');}catch(error){showToast(`GitHub Actions gagal dibuka: ${error.message}`);}});
$('#zoomIn').addEventListener('click',()=>showToast('Timeline siap untuk fitur zoom lanjutan.'));
$('#zoomOut').addEventListener('click',()=>showToast('Timeline siap untuk fitur zoom lanjutan.'));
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
(async()=>{project=await api.createProject();await updateSystem();renderAll();requestAnimationFrame(renderTick);})();
