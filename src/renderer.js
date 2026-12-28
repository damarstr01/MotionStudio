const api = window.motionStudio;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let project = null;
let activePanel = 'media';
let activeKind = 'photo';
let selectedAssetId = null;
let selectedProjectIds = new Set();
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
          ? skills.map(s => `<div class="skill-card"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(s.relativePath)}</span><small>${escapeHtml(s.description)}</small><em>Perlu pemetaan preset untuk memengaruhi render</em></div>`).join('')
          : '<div class="media-empty">Belum ada SKILL.md. Tambahkan ke skills/nama-skill/SKILL.md.</div>';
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
    host.innerHTML = `<div class="chat-bubble local">AI Cloud belum dihubungkan. Perintah preset lokal di bawah bisa diterapkan tanpa token.</div><div class="chat-bubble local">Contoh: <b>no sideways</b>, <b>zoom fade</b>, atau <b>lyric collage</b>.</div><label class="prop-label" style="margin-top:16px">Perintah lokal</label><input id="localCommand" class="prop-input" placeholder="no sideways"><button id="applyLocal" class="button primary" style="width:100%">Terapkan lokal</button><div id="chatLog"></div>`;
    $('#applyLocal').addEventListener('click', () => {
      const command = $('#localCommand').value.toLowerCase();
      const known = command.includes('no sideways') || command.includes('jangan') || command.includes('samping') || command.includes('zoom') || command.includes('fade') || command.includes('lyric');
      if (!known) { showToast('Perintah ini belum ada di preset lokal.'); return; }
      project.preset = command.includes('lyric') ? 'lyric-collage' : command.includes('zoom') || command.includes('fade') ? 'zoom-fade' : 'no-sideways';
      renderAll(); saveQuietly(); showToast('Perintah lokal diterapkan tanpa API.');
    });
    return;
  }
  if (activePanel === 'projects') {
    host.innerHTML = `<div style="display:flex;gap:5px;margin-bottom:10px">${['Semua','Draft','Revisi','Final'].map(s=>`<button class="tab" data-status="${s}">${s}</button>`).join('')}</div><div id="projectCards"></div><button id="deleteProjects" class="button ghost" style="width:100%;margin-top:8px">Pindahkan terpilih ke Recycle Bin</button>`;
    api.listProjects().then(items => {
      const root = $('#projectCards'); if (!root) return;
      root.innerHTML = items.map(p => `<div class="project-card" data-id="${p.id}"><input type="checkbox" aria-label="Pilih ${escapeHtml(p.name)}" style="accent-color:#5ee0cc;margin-right:7px"><b>${escapeHtml(p.name)}</b><span>${escapeHtml(p.status || 'Draft')} · ${p.assets?.length || 0} aset</span></div>`).join('') || '<div class="media-empty">Belum ada proyek tersimpan.</div>';
      $$('.project-card').forEach(card => card.addEventListener('click', async event => {
        if (event.target?.tagName === 'INPUT') return;
        const opened = await api.openProjectById(card.dataset.id); if (opened) { setProject(opened); choosePanel('media'); }
      }));
      $$('.project-card input').forEach(box => box.addEventListener('change', () => box.checked ? selectedProjectIds.add(box.closest('.project-card').dataset.id) : selectedProjectIds.delete(box.closest('.project-card').dataset.id)));
      $('#deleteProjects').addEventListener('click', async () => {
        const result = await api.deleteSelected([...selectedProjectIds]);
        selectedProjectIds.clear(); showToast(result.moved ? `${result.moved} proyek dipindahkan.` : 'Tidak ada karya yang dipindahkan.'); renderPanel();
      });
    });
  }
}
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
async function saveQuietly() { if (project) { project = await api.saveProject(project); $('#projectName').value = project.name; } }
function renderProperties() {
  const host = $('#propertiesContent');
  const selected = project?.assets?.find(a => a.id === selectedAssetId);
  $('#selectedBadge').textContent = selected ? selected.kind : 'Project';
  if (selected) {
    host.innerHTML = `<label class="prop-label">Nama aset</label><input class="prop-input" value="${escapeHtml(selected.name)}" readonly><label class="prop-label">Jenis</label><div class="prop-input">${escapeHtml(selected.kind)}</div><label class="prop-label">Path proyek</label><div class="prop-note" style="overflow-wrap:anywhere">${escapeHtml(selected.path)}</div>`;
  } else {
    host.innerHTML = `<label class="prop-label">Preset aktif</label><select id="presetSelect" class="prop-select"><option value="lyric-collage">Lyric Collage</option><option value="zoom-fade">Zoom + Fade</option><option value="no-sideways">No Sideways</option></select><label class="prop-label">Detik per foto</label><input id="durationInput" class="prop-input" type="number" min="1" max="12" step="0.5" value="${Number(project?.export?.secondsPerPhoto)||3}"><label class="prop-label">Teks video</label><input id="captionProperty" class="prop-input" value="${escapeHtml(project?.caption||'')}" placeholder="Opsional"><div class="prop-note">Animasi dan ekspor berjalan lokal. Penggunaan API AI belum diaktifkan pada build ini.</div>`;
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
    const stop=api.onExportProgress(({frame,total})=>{ const pc=total?Math.min(100,Math.round(frame/total*100)):0; $('#renderProgress i').style.width=pc+'%'; $('#renderStatus').textContent=`Render ${pc}%`; });
    const result=await api.exportMp4(project); stop();
    if(result.canceled){$('#renderStatus').textContent='Ekspor dibatalkan';return;}
    $('#renderProgress i').style.width='100%'; $('#renderStatus').textContent='Ekspor selesai'; showToast('MP4 berhasil diekspor.');
  } catch(error) { $('#renderStatus').textContent='Render gagal'; showToast(`Gagal ekspor: ${error.message}`); }
});
$('#playButton').addEventListener('click',()=>{if(!duration())return; if(playing){elapsedAtStart += (performance.now()-playStart)/1000;playing=false;$('#playButton').textContent='▶';}else{if(elapsedAtStart>=duration())elapsedAtStart=0;playStart=performance.now();playing=true;$('#playButton').textContent='Ⅱ';}});
$('#seekBar').addEventListener('input',e=>{elapsedAtStart=duration()*Number(e.target.value)/1000;playStart=performance.now();playing=false;$('#playButton').textContent='▶';});
$('#fitPreview').addEventListener('click',()=>showToast('Preview mengikuti rasio kotak 1:1.'));
$('#zoomIn').addEventListener('click',()=>showToast('Timeline siap untuk fitur zoom lanjutan.'));
$('#zoomOut').addEventListener('click',()=>showToast('Timeline siap untuk fitur zoom lanjutan.'));
$('#toggleDetails').addEventListener('click',()=>showToast('Metrik CPU/GPU detail memerlukan akses Windows tambahan.'));
async function updateSystem(){
  if(navigator.deviceMemory) $('#ramValue').textContent=`${navigator.deviceMemory} GB est.`;
  else $('#ramValue').textContent='Lokal';
  $('#diskValue').textContent='Lokal';
}
(async()=>{project=await api.createProject();await updateSystem();renderAll();requestAnimationFrame(renderTick);})();
