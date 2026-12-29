const { app, BrowserWindow, dialog, ipcMain, shell, safeStorage } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const os = require('node:os');
const { sanitizePlan, parseCommand, parseSkillBlock, buildRender, referenceSettings, TRANSITIONS, MOTIONS, ANIMATIONS, POSITIONS, FILTERS, COLORS } = require('./plan');

const { renderCollage } = require('./collage');

const APP_DIR = 'MotionStudio';
const UPDATES_URL = 'https://github.com/damarstr01/MotionStudio/releases/tag/latest';
const UPDATES_API_URL = 'https://api.github.com/repos/damarstr01/MotionStudio/releases/tags/latest';
const projectsDir = () => path.join(app.getPath('userData'), APP_DIR, 'Projects');
const skillRoots = () => [path.join(__dirname, '..', 'skills'), path.join(__dirname, '..', 'skill')];
const aiSettingsFile = () => path.join(app.getPath('userData'), APP_DIR, 'ai-settings.json');
const AI_PROVIDERS = [
  { id: 'openai', label: 'OpenAI / ChatGPT API', endpoint: 'https://api.openai.com/v1/responses', dashboard: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', label: 'Anthropic / Claude API', endpoint: 'https://api.anthropic.com/v1/messages', dashboard: 'https://console.anthropic.com/settings/keys' },
  { id: 'gemini', label: 'Google Gemini API', endpoint: 'https://generativelanguage.googleapis.com/v1beta/interactions', dashboard: 'https://aistudio.google.com/app/apikey' }
];
let mainWindow;
let currentProject = null;
let renderProcess = null;

function ffmpegPath() {
  const bundled = require('ffmpeg-static');
  if (!app.isPackaged) return bundled;
  return bundled.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
}

function safeName(value) {
  return String(value || 'untitled').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 80) || 'untitled';
}

function freshProject() {
  const id = `project-${Date.now()}`;
  return {
    schemaVersion: 1,
    id,
    name: 'Proyek baru',
    status: 'Draft',
    revisionNumber: 0,
    revisions: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    assets: [],
    preset: 'zoom-fade',
    instruction: '',
    export: { width: 1080, height: 1080, fps: 30, secondsPerPhoto: 3 }
  };
}

async function ensureProjectFolder(project) {
  const folder = path.join(projectsDir(), safeName(project.name) + '-' + project.id.slice(-6));
  await fs.mkdir(path.join(folder, 'assets'), { recursive: true });
  project.folder = folder;
  return folder;
}

async function saveProject(project) {
  project.updatedAt = new Date().toISOString();
  const folder = project.folder || await ensureProjectFolder(project);
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'project.json'), JSON.stringify(project, null, 2), 'utf8');
  return project;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0d111b',
    title: 'Motion Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(async () => {
  await fs.mkdir(projectsDir(), { recursive: true });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('updates:open', async () => {
  await shell.openExternal(UPDATES_URL);
  return true;
});

async function readBuildInfo() {
  try { return JSON.parse(await fs.readFile(path.join(app.getAppPath(), 'build-info.json'), 'utf8')); }
  catch { return { version: app.getVersion(), commit: 'development' }; }
}

ipcMain.handle('updates:check', async () => {
  const response = await fetch(UPDATES_API_URL, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Motion-Studio-Desktop' },
    signal: AbortSignal.timeout(12000)
  });
  if (response.status === 404) return { available: false, status: 'no-release' };
  if (!response.ok) throw new Error(`GitHub mengembalikan HTTP ${response.status}.`);
  const release = await response.json();
  const releaseCommit = release.body?.match(/Source commit:\s*`?([a-f0-9]{7,40})`?/i)?.[1] || '';
  const current = await readBuildInfo();
  const asset = (release.assets || []).find(item => item.name === 'MotionStudio-Setup.exe');
  if (!releaseCommit) return { available: false, status: 'release-version-missing', releaseUrl: release.html_url };
  let isNewer = !current.commit || current.commit === 'development';
  if (!isNewer && current.commit !== releaseCommit) {
    const comparisonResponse = await fetch(`https://api.github.com/repos/damarstr01/MotionStudio/compare/${current.commit}...${releaseCommit}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Motion-Studio-Desktop' },
      signal: AbortSignal.timeout(12000)
    });
    if (!comparisonResponse.ok) throw new Error(`Pemeriksaan versi gagal (HTTP ${comparisonResponse.status}).`);
    const comparison = await comparisonResponse.json();
    isNewer = comparison.status === 'ahead';
  }
  return {
    available: Boolean(asset) && isNewer,
    status: 'ok',
    currentVersion: current.version || app.getVersion(),
    currentCommit: current.commit,
    latestCommit: releaseCommit,
    releaseName: release.name || 'Motion Studio update',
    releaseUrl: release.html_url || UPDATES_URL,
    assetAvailable: Boolean(asset)
  };
});

ipcMain.handle('updates:download', async () => {
  const response = await fetch(UPDATES_API_URL, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Motion-Studio-Desktop' },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`Release terbaru tidak bisa dibuka (HTTP ${response.status}).`);
  const release = await response.json();
  const asset = (release.assets || []).find(item => item.name === 'MotionStudio-Setup.exe');
  if (!asset?.browser_download_url) throw new Error('Installer belum tersedia di Release latest.');
  await shell.openExternal(asset.browser_download_url);
  return true;
});

ipcMain.handle('audio:analyze-beats', async (_event, projectId) => {
  const audio = currentProject?.id === projectId ? currentProject.assets?.find(asset => asset.kind === 'audio' && asset.path) : null;
  if (!audio) throw new Error('Pilih lagu di panel Audio sebelum analisis beat.');
  const pcm = await new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath(), ['-v', 'error', '-i', audio.path, '-vn', '-ac', '1', '-ar', '11025', '-f', 's16le', 'pipe:1'], { windowsHide: true });
    const chunks = [];
    let size = 0;
    let errorText = '';
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > 64 * 1024 * 1024) { child.kill(); reject(new Error('Lagu terlalu panjang untuk dianalisis.')); return; }
      chunks.push(chunk);
    });
    child.stderr.on('data', chunk => { errorText = (errorText + chunk.toString()).slice(-1000); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(errorText || 'FFmpeg gagal membaca lagu.')));
  });
  const sampleRate = 11025;
  const windowSamples = 551;
  const count = Math.floor(pcm.length / 2 / windowSamples);
  if (count < 120) throw new Error('Lagu terlalu pendek untuk analisis beat.');
  const energy = new Float64Array(count);
  for (let window = 0; window < count; window++) {
    let sum = 0;
    const start = window * windowSamples;
    for (let i = 0; i < windowSamples; i++) {
      const value = pcm.readInt16LE((start + i) * 2) / 32768;
      sum += value * value;
    }
    energy[window] = Math.sqrt(sum / windowSamples);
  }
  const onset = new Float64Array(count);
  for (let i = 1; i < count; i++) onset[i] = Math.max(0, energy[i] - energy[i - 1]);
  const secondsPerWindow = windowSamples / sampleRate;
  const minLag = Math.max(1, Math.round(60 / 180 / secondsPerWindow));
  const maxLag = Math.min(Math.round(60 / 60 / secondsPerWindow), Math.floor(count / 3));
  let bestLag = minLag;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    let normA = 0;
    let normB = 0;
    for (let i = lag; i < count; i++) {
      const a = onset[i];
      const b = onset[i - lag];
      score += a * b;
      normA += a * a;
      normB += b * b;
    }
    const normalized = score / Math.sqrt((normA * normB) || 1);
    if (normalized > bestScore) { bestScore = normalized; bestLag = lag; }
  }
  const beatInterval = bestLag * secondsPerWindow;
  return { bpm: Math.round(60 / beatInterval), beatInterval, confidence: Math.max(0, Math.min(1, bestScore)), duration: count * secondsPerWindow };
});

ipcMain.handle('project:new', async () => {
  currentProject = await saveProject(freshProject());
  return currentProject;
});

ipcMain.handle('project:save', async (_event, project) => {
  currentProject = await saveProject(project);
  return currentProject;
});

ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Buka proyek Motion Studio',
    defaultPath: projectsDir(),
    properties: ['openFile'],
    filters: [{ name: 'Motion Studio project', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const loaded = JSON.parse(await fs.readFile(result.filePaths[0], 'utf8'));
  loaded.folder = path.dirname(result.filePaths[0]);
  currentProject = loaded;
  return currentProject;
});

ipcMain.handle('media:import', async (_event, kind) => {
  const filters = kind === 'audio'
    ? [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac'] }]
    : kind === 'video'
      ? [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm'] }]
      : [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }];
  const result = await dialog.showOpenDialog(mainWindow, {
    title: kind === 'audio' ? 'Pilih lagu' : kind === 'video' ? 'Pilih video referensi' : 'Pilih foto',
    properties: ['openFile', 'multiSelections'],
    filters
  });
  if (result.canceled) return [];
  if (!currentProject) currentProject = await saveProject(freshProject());
  const folder = await ensureProjectFolder(currentProject);
  const assetsDir = path.join(folder, 'assets');
  const imported = [];
  for (const source of result.filePaths) {
    const ext = path.extname(source).toLowerCase();
    const asset = {
      id: `asset-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      kind,
      name: path.basename(source),
      path: path.join(assetsDir, safeName(path.basename(source, ext)) + '-' + Date.now() + '-' + imported.length + ext),
      sourcePath: source
    };
    await fs.copyFile(source, asset.path);
    currentProject.assets.push(asset);
    imported.push(asset);
  }
  await saveProject(currentProject);
  return imported;
});

// Copies the bundled references/ collection (including subfolders) into the current project.
ipcMain.handle('media:library', async (_event, kind) => {
  const sub = { photo: 'images', audio: 'audio', video: 'videos' }[kind];
  const types = { photo: /\.(jpe?g|png|webp|bmp)$/i, audio: /\.(mp3|wav|m4a|aac|flac)$/i, video: /\.(mp4|mov|mkv|webm)$/i }[kind];
  if (!sub) return [];
  const walk = async dir => {
    const out = [];
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...await walk(full));
      else if (types.test(entry.name)) out.push(full);
    }
    return out;
  };
  const files = (await walk(path.join(app.getAppPath(), 'references', sub))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!files.length) return [];
  if (!currentProject) currentProject = await saveProject(freshProject());
  const assetsDir = path.join(await ensureProjectFolder(currentProject), 'assets');
  const added = [];
  for (const source of files) {
    const name = path.basename(source);
    if (currentProject.assets.some(a => a.kind === kind && a.name === name)) continue;
    const ext = path.extname(source).toLowerCase();
    const asset = { id: `asset-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`, kind, name, path: path.join(assetsDir, `${safeName(path.basename(source, ext))}-${Date.now()}-${added.length}${ext}`) };
    await fs.writeFile(asset.path, await fs.readFile(source));
    currentProject.assets.push(asset);
    added.push(asset);
  }
  await saveProject(currentProject);
  return added;
});

// Renders only the first 5 seconds into the project folder.
ipcMain.handle('export:preview', async (_event, project) => {
  const folder = project.folder || await ensureProjectFolder(project);
  const { plan } = await resolvePlan(project);
  const output = path.join(folder, 'exports', `preview-${Date.now()}.mp4`);
  return renderProject({ ...project, folder, plan: { ...project.plan, videoSeconds: Math.min(5, plan.videoSeconds || 5) } }, output);
});

ipcMain.handle('skill:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Pilih berkas SKILL.md',
    properties: ['openFile'],
    filters: [{ name: 'Skill instructions', extensions: ['md'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const source = result.filePaths[0];
  const body = await fs.readFile(source, 'utf8');
  const name = body.match(/^name:\s*["']?(.+?)["']?\s*$/m)?.[1] || path.basename(path.dirname(source));
  const description = body.match(/^description:\s*["']?(.+?)["']?\s*$/m)?.[1] || 'Skill lokal diimpor';
  const id = `project-skill-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`;
  return { id, relativePath: `project:${id}`, name: name.trim(), description: description.trim(), sourcePath: source, content: body.slice(0, 12000), supported: false };
});

async function findSkillFiles(folder, relative = '') {
  let entries;
  try { entries = await fs.readdir(folder, { withFileTypes: true }); } catch { return []; }
  const found = [];
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const childRelative = relative ? path.join(relative, entry.name) : entry.name;
    const childPath = path.join(folder, entry.name);
    if (entry.isDirectory()) found.push(...await findSkillFiles(childPath, childRelative));
    else if (entry.isFile() && entry.name.toLowerCase() === 'skill.md') found.push({ path: childPath, relative: childRelative });
  }
  return found;
}

function frontmatterValue(frontmatter, key) {
  const line = frontmatter.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'))?.[1]?.trim();
  if (!line || line === '>' || line === '|') return '';
  return line.replace(/^(?:>|\|)?\s*/, '').replace(/^['"]|['"]$/g, '').trim();
}

ipcMain.handle('skills:list', async () => {
  const result = [];
  for (const root of skillRoots()) {
    const files = await findSkillFiles(root);
    for (const file of files) {
      let body;
      try { body = await fs.readFile(file.path, 'utf8'); } catch { continue; }
      const frontmatter = body.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/m)?.[1] || '';
      const pieces = file.relative.split(/[\\/]/);
      const folderName = pieces.length > 1 ? pieces[pieces.length - 2] : path.basename(root);
      const name = frontmatterValue(frontmatter, 'name') || folderName;
      const description = frontmatterValue(frontmatter, 'description') || 'Panduan skill lokal.';
      result.push({ name, description, relativePath: `${path.basename(root)}/${file.relative.replace(/\\/g, '/')}`, supported: Object.keys(parseSkillBlock(body)).length > 0 });
    }
  }
  const unique = new Map();
  for (const skill of result) unique.set(skill.relativePath.toLowerCase(), skill);
  return [...unique.values()].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
});

ipcMain.handle('skills:read', async (_event, relativePath) => {
  const content = await getSkillText(relativePath);
  if (!content) throw new Error('Skill tidak ditemukan atau tidak bisa dibaca.');
  return content;
});

function readGpuStats() {
  if (process.platform !== 'win32') return Promise.resolve(null);
  return new Promise(resolve => {
    const command = "$ErrorActionPreference='SilentlyContinue'; $g=Get-CimInstance Win32_VideoController | Select-Object -First 1 Name,AdapterRAM; $d=$null; $s=$null; try { $c=Get-Counter '\\GPU Adapter Memory(*)\\Dedicated Usage','\\GPU Adapter Memory(*)\\Shared Usage' -ErrorAction Stop; $d=($c.CounterSamples | Where-Object {$_.Path -match 'Dedicated Usage'} | Measure-Object -Property CookedValue -Sum).Sum; $s=($c.CounterSamples | Where-Object {$_.Path -match 'Shared Usage'} | Measure-Object -Property CookedValue -Sum).Sum } catch {}; [pscustomobject]@{name=$g.Name; dedicatedTotal=$g.AdapterRAM; dedicatedUsed=$d; sharedUsed=$s} | ConvertTo-Json -Compress";
    let output = '';
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true });
    const timeout = setTimeout(() => child.kill(), 5000);
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.on('error', () => { clearTimeout(timeout); resolve(null); });
    child.on('close', () => {
      clearTimeout(timeout);
      try { resolve(JSON.parse(output.trim())); } catch { resolve(null); }
    });
  });
}

ipcMain.handle('system:stats', async () => {
  let disk = null;
  try {
    const stats = await fs.statfs(projectsDir());
    disk = { free: Number(stats.bavail) * Number(stats.bsize), total: Number(stats.blocks) * Number(stats.bsize) };
  } catch {}
  return { memory: { free: os.freemem(), total: os.totalmem() }, disk, gpu: await readGpuStats() };
});

async function readAiStore() {
  try { return JSON.parse(await fs.readFile(aiSettingsFile(), 'utf8')); }
  catch { return { activeProvider: 'gemini', providers: {} }; }
}

ipcMain.handle('ai:settings:get', async () => {
  const store = await readAiStore();
  return {
    activeProvider: AI_PROVIDERS.some(item => item.id === store.activeProvider) ? store.activeProvider : 'gemini',
    providers: AI_PROVIDERS.map(item => {
      const saved = store.providers?.[item.id] || {};
      return { id: item.id, label: item.label, dashboard: item.dashboard, model: saved.model || '', configured: Boolean(saved.encryptedKey), usage: saved.usage || { requests: 0, inputTokens: 0, outputTokens: 0, lastAt: null } };
    })
  };
});

ipcMain.handle('ai:dashboard', async (_event, providerId) => {
  const provider = AI_PROVIDERS.find(item => item.id === providerId);
  if (!provider) throw new Error('Penyedia AI tidak dikenal.');
  await shell.openExternal(provider.dashboard);
  return true;
});

ipcMain.handle('ai:settings:save', async (_event, input) => {
  const store = await readAiStore();
  if (!store.providers) store.providers = {};
  const activeProvider = String(input?.activeProvider || '');
  if (!AI_PROVIDERS.some(item => item.id === activeProvider)) throw new Error('Penyedia AI tidak dikenal.');
  for (const item of AI_PROVIDERS) {
    const incoming = input?.providers?.[item.id] || {};
    const saved = store.providers[item.id] || {};
    saved.model = String(incoming.model || '').trim().slice(0, 160);
    if (incoming.clearKey) saved.encryptedKey = null;
    else if (String(incoming.apiKey || '').trim()) {
      if (!await safeStorage.isAsyncEncryptionAvailable()) throw new Error('Penyimpanan terenkripsi Windows belum tersedia. API key tidak disimpan.');
      const encrypted = await safeStorage.encryptStringAsync(String(incoming.apiKey).trim());
      saved.encryptedKey = Buffer.from(encrypted).toString('base64');
    }
    store.providers[item.id] = saved;
  }
  store.activeProvider = activeProvider;
  await fs.mkdir(path.dirname(aiSettingsFile()), { recursive: true });
  await fs.writeFile(aiSettingsFile(), JSON.stringify(store, null, 2), 'utf8');
  return { activeProvider, providers: AI_PROVIDERS.map(item => ({ id: item.id, label: item.label, dashboard: item.dashboard, model: store.providers[item.id]?.model || '', configured: Boolean(store.providers[item.id]?.encryptedKey), usage: store.providers[item.id]?.usage || { requests: 0, inputTokens: 0, outputTokens: 0, lastAt: null } })) };
});

async function getSkillText(relativePath) {
  const normalized = String(relativePath || '').replace(/\\/g, '/');
  for (const root of skillRoots()) {
    const label = path.basename(root);
    if (!normalized.toLowerCase().startsWith(`${label.toLowerCase()}/`)) continue;
    const candidate = path.resolve(root, ...normalized.slice(label.length + 1).split('/'));
    if (!candidate.toLowerCase().endsWith(`${path.sep}skill.md`.toLowerCase())) continue;
    if (!candidate.startsWith(path.resolve(root) + path.sep)) continue;
    try { return (await fs.readFile(candidate, 'utf8')).slice(0, 12000); } catch { return ''; }
  }
  return '';
}

async function callAiProvider(providerId, key, model, conversation, instructions) {
  const provider = AI_PROVIDERS.find(item => item.id === providerId);
  if (!provider) throw new Error('Penyedia AI tidak dikenal.');
  const headers = { 'Content-Type': 'application/json' };
  let body;
  if (providerId === 'openai') {
    headers.Authorization = `Bearer ${key}`;
    body = { model, instructions, input: conversation, store: false, max_output_tokens: 4000 };
  } else if (providerId === 'anthropic') {
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
    body = { model, max_tokens: 4000, system: instructions, messages: [{ role: 'user', content: conversation }] };
  } else {
    headers['x-goog-api-key'] = key;
    body = { model, input: conversation, system_instruction: instructions, store: false, generation_config: { max_output_tokens: 4000 } };
  }
  const response = await fetch(provider.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.message || data.error?.type || data.message || `HTTP ${response.status}`;
    const hint = /input_mode|not supported|not found|does not exist|unsupported/i.test(String(message)) ? ` Model "${model}" sepertinya bukan model teks; pilih model lain di API Monitor.` : '';
    throw new Error(`API ${provider.label}: ${String(message).slice(0, 400)}${hint}`);
  }
  let text = '';
  let usage = { inputTokens: 0, outputTokens: 0 };
  if (providerId === 'openai') {
    text = data.output_text || (data.output || []).flatMap(item => item.content || []).filter(item => item.type === 'output_text').map(item => item.text).join('\n');
    usage = { inputTokens: Number(data.usage?.input_tokens) || 0, outputTokens: Number(data.usage?.output_tokens) || 0 };
  } else if (providerId === 'anthropic') {
    text = (data.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n');
    usage = { inputTokens: Number(data.usage?.input_tokens) || 0, outputTokens: Number(data.usage?.output_tokens) || 0 };
  } else {
    text = data.output_text || (data.steps || []).filter(step => step.type === 'model_output').flatMap(step => step.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n');
    usage = { inputTokens: Number(data.usage?.total_input_tokens) || 0, outputTokens: Number(data.usage?.total_output_tokens) || 0 };
  }
  if (!text) throw new Error('Respons API tidak berisi teks. Periksa model dan jenis API yang dipilih.');
  return { text, usage };
}

ipcMain.handle('ai:chat', async (_event, input) => {
  const store = await readAiStore();
  if (!store.providers) store.providers = {};
  const fallbackId = AI_PROVIDERS.some(item => item.id === input?.providerId) ? input.providerId : store.activeProvider;
  const requestedIds = [...new Set(Array.isArray(input?.providerIds) ? input.providerIds.filter(id => AI_PROVIDERS.some(item => item.id === id)) : [fallbackId])].slice(0, 3);
  if (!requestedIds.length) throw new Error('Pilih setidaknya satu penyedia API.');
  const prompt = String(input?.prompt || '').trim().slice(0, 12000);
  if (!prompt) throw new Error('Tulis instruksi terlebih dahulu.');
  const history = (Array.isArray(input?.history) ? input.history : []).filter(item => ['local', 'ai'].includes(item.role) && item.text).slice(-12);
  const historyText = history.map(item => `${item.role === 'ai' ? 'Assistant' : 'User'}: ${String(item.text).slice(0, 1500)}`).join('\n').slice(-5000);
  const project = input?.project || {};
  const projectText = `\nPROJECT: ${String(project.name || '').slice(0, 100)}; preset=${String(project.preset || '')}; status=${String(project.status || '')}; effect instruction=${String(project.effectInstruction || '').slice(0, 3000)}; assets=${(project.assets || []).slice(0, 40).map(asset => `${asset.kind}:${String(asset.name).slice(0, 100)}`).join(', ')}`;
  const selected = [...new Set(Array.isArray(input?.skillPaths) ? input.skillPaths : [])].slice(0, 30);
  // Every selected skill gets an equal share so the request itself is never cut off.
  const skillBudget = Math.min(12000, Math.floor(36000 / Math.max(1, selected.length)));
  const skillText = [];
  for (const skillPath of selected) {
    const customContent = input?.skillNotes && typeof input.skillNotes[skillPath] === 'string' ? input.skillNotes[skillPath] : '';
    const importedContent = (project.skills || []).find(skill => skill.relativePath === skillPath)?.content || '';
    const content = (customContent || importedContent || await getSkillText(skillPath)).slice(0, skillBudget);
    if (content) skillText.push(`\nSKILL REFERENCE (${skillPath}):\n${content}`);
  }
  const instructions = `You are Motion Studio, an assistant for a local photo+music video editor. Do not execute code or claim that you changed files. Follow the SKILL REFERENCES as far as the render settings below allow, and say briefly in reply which parts of them the app cannot do. Return only valid JSON: {"reply": short Indonesian explanation, "summary": short revision title, "plan": object}. Allowed plan keys (include only what should change): transition (${TRANSITIONS.join('|')}), transitionSeconds (0.1-2), motion (${MOTIONS.join('|')}), secondsPerPhoto (0.3-60), songStart and songEnd (seconds or "mm:ss"), aspect (1:1|9:16|16:9), filter (${FILTERS.join('|')}), caption (string), lyrics ([{start,end,text}], times relative to the video, only from text the user supplied), textAnimation (${ANIMATIONS.join('|')}), textPosition (${POSITIONS.join('|')}), textSize (24-140), textColor (${COLORS.join('|')}). Never invent lyrics or timestamps.`;
  const conversation = `${historyText}\n${projectText}\n${skillText.join('\n')}\nUSER REQUEST: ${prompt}`.slice(-48000);
  const results = await Promise.all(requestedIds.map(async providerId => {
    try {
      const saved = store.providers?.[providerId] || {};
      if (!saved.encryptedKey) throw new Error('API key belum disimpan.');
      if (!saved.model) throw new Error('Model ID belum diisi.');
      const decrypted = await safeStorage.decryptStringAsync(Buffer.from(saved.encryptedKey, 'base64'));
      const result = await callAiProvider(providerId, decrypted.result, saved.model, conversation, instructions);
      const usage = saved.usage || { requests: 0, inputTokens: 0, outputTokens: 0, lastAt: null };
      usage.requests = (Number(usage.requests) || 0) + 1;
      usage.inputTokens = (Number(usage.inputTokens) || 0) + result.usage.inputTokens;
      usage.outputTokens = (Number(usage.outputTokens) || 0) + result.usage.outputTokens;
      usage.lastAt = new Date().toISOString();
      store.providers[providerId] = { ...saved, usage };
      let parsed = null;
      try { const match = result.text.match(/\{[\s\S]*\}/); if (match) parsed = JSON.parse(match[0]); } catch {}
      return { providerId, reply: String(parsed?.reply || result.text).slice(0, 5000), plan: sanitizePlan(parsed?.plan), summary: String(parsed?.summary || '').slice(0, 300), usage: { requests: usage.requests, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, lastAt: usage.lastAt }, requestUsage: result.usage };
    } catch (error) { return { providerId, error: String(error.message || error).slice(0, 500) }; }
  }));
  await fs.writeFile(aiSettingsFile(), JSON.stringify(store, null, 2), 'utf8');
  if (results.every(result => result.error)) throw new Error(results.map(result => `${result.providerId}: ${result.error}`).join(' · '));
  return { responses: results };
});

ipcMain.handle('ai:models', async (_event, providerId) => {
  const provider = AI_PROVIDERS.find(item => item.id === providerId);
  if (!provider) throw new Error('Penyedia AI tidak dikenal.');
  const saved = (await readAiStore()).providers?.[providerId] || {};
  if (!saved.encryptedKey) throw new Error('Simpan API key terlebih dahulu.');
  const key = (await safeStorage.decryptStringAsync(Buffer.from(saved.encryptedKey, 'base64'))).result;
  const url = { openai: 'https://api.openai.com/v1/models', anthropic: 'https://api.anthropic.com/v1/models?limit=100', gemini: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200' }[providerId];
  const headers = providerId === 'openai' ? { Authorization: `Bearer ${key}` }
    : providerId === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
      : { 'x-goog-api-key': key };
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${provider.label}: ${String(data.error?.message || `HTTP ${response.status}`).slice(0, 300)}`);
  const list = providerId === 'gemini'
    ? (data.models || []).filter(model => !model.supportedGenerationMethods || model.supportedGenerationMethods.includes('generateContent')).map(model => String(model.name).replace(/^models\//, ''))
    : (data.data || []).map(model => model.id);
  // Voice, image, video and embedding models cannot answer the text requests this app sends.
  const nonText = /(live|duplex|realtime|audio|tts|transcribe|whisper|speech|image|imagen|veo|sora|dall-e|embed|moderation|aqa|lyria|robotics)/i;
  return list.filter(id => id && !nonText.test(id)).sort();
});

ipcMain.handle('ai:test', async (_event, providerId) => {
  const store = await readAiStore();
  const saved = store.providers?.[providerId] || {};
  if (!AI_PROVIDERS.some(item => item.id === providerId)) throw new Error('Penyedia AI tidak dikenal.');
  if (!saved.encryptedKey || !saved.model) throw new Error('Simpan API key dan model ID terlebih dahulu.');
  const decrypted = await safeStorage.decryptStringAsync(Buffer.from(saved.encryptedKey, 'base64'));
  const response = await callAiProvider(providerId, decrypted.result, saved.model, 'Balas hanya dengan: Motion Studio tersambung.', 'Balas singkat dengan frasa yang diminta.');
  const usage = saved.usage || { requests: 0, inputTokens: 0, outputTokens: 0, lastAt: null };
  usage.requests = (Number(usage.requests) || 0) + 1;
  usage.inputTokens = (Number(usage.inputTokens) || 0) + response.usage.inputTokens;
  usage.outputTokens = (Number(usage.outputTokens) || 0) + response.usage.outputTokens;
  usage.lastAt = new Date().toISOString();
  store.providers[providerId] = { ...saved, usage };
  await fs.writeFile(aiSettingsFile(), JSON.stringify(store, null, 2), 'utf8');
  return { success: true, text: response.text.slice(0, 160), usage };
});

ipcMain.handle('projects:list', async () => {
  const dirs = await fs.readdir(projectsDir(), { withFileTypes: true });
  const items = [];
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const file = path.join(projectsDir(), dir.name, 'project.json');
    try { items.push(JSON.parse(await fs.readFile(file, 'utf8'))); } catch {}
  }
  return items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
});

ipcMain.handle('project:set-status', async (_event, id, status) => {
  const allowed = new Set(['Draft', 'Revisi', 'Final']);
  if (!allowed.has(status)) throw new Error('Status karya tidak dikenal.');
  const dirs = await fs.readdir(projectsDir(), { withFileTypes: true });
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const file = path.join(projectsDir(), dir.name, 'project.json');
    try {
      const saved = JSON.parse(await fs.readFile(file, 'utf8'));
      if (saved.id === id) {
        saved.status = status;
        await fs.writeFile(file, JSON.stringify(saved, null, 2), 'utf8');
        if (currentProject?.id === id) currentProject.status = status;
        return saved;
      }
    } catch {}
  }
  throw new Error('Proyek tidak ditemukan.');
});

ipcMain.handle('project:open-id', async (_event, id) => {
  const projects = await fs.readdir(projectsDir(), { withFileTypes: true });
  for (const dir of projects) {
    if (!dir.isDirectory()) continue;
    const file = path.join(projectsDir(), dir.name, 'project.json');
    try {
      const p = JSON.parse(await fs.readFile(file, 'utf8'));
      if (p.id === id) { p.folder = path.dirname(file); currentProject = p; return p; }
    } catch {}
  }
  return null;
});

ipcMain.handle('project:delete-selected', async (_event, ids) => {
  const selected = new Set(Array.isArray(ids) ? ids : []);
  if (!selected.size) return { moved: 0 };
  const result = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: ['Batal', 'Pindahkan ke Recycle Bin'],
    defaultId: 0,
    cancelId: 0,
    title: 'Hapus karya',
    message: `Pindahkan ${selected.size} proyek ke Recycle Bin?`,
    detail: 'Foto dan lagu asli di lokasi asal tidak ikut dihapus.'
  });
  if (result.response !== 1) return { moved: 0 };
  let moved = 0;
  const dirs = await fs.readdir(projectsDir(), { withFileTypes: true });
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const folder = path.join(projectsDir(), dir.name);
    try {
      const p = JSON.parse(await fs.readFile(path.join(folder, 'project.json'), 'utf8'));
      if (selected.has(p.id)) { await shell.trashItem(folder); moved++; }
    } catch {}
  }
  return { moved };
});

const referenceCache = new Map();
// Reads only shape and editing tempo from the reference video.
function analyzeReference(file) {
  if (!referenceCache.has(file)) referenceCache.set(file, new Promise(resolve => {
    const child = spawn(ffmpegPath(), ['-hide_banner', '-t', '120', '-i', file, '-an', '-vf', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'], { windowsHide: true });
    let log = '';
    child.stderr.on('data', chunk => { log += chunk.toString(); });
    child.on('error', () => resolve({}));
    child.on('close', code => resolve(code === 0 ? referenceSettings(log) : {}));
  }));
  return referenceCache.get(file);
}

// Later entries win: saved duration, then selected skills, then the reference video, then the user's own instructions.
async function resolvePlan(project) {
  const plan = { secondsPerPhoto: Number(project.export?.secondsPerPhoto) || 3 };
  const applied = [];
  const guideOnly = [];
  for (const skillPath of project.selectedSkillPaths || []) {
    const imported = (project.skills || []).find(skill => skill.relativePath === skillPath);
    const text = project.skillNotes?.[skillPath] || imported?.content || await getSkillText(skillPath);
    const settings = parseSkillBlock(text);
    const name = imported?.name || skillPath.split('/').slice(-2, -1)[0] || skillPath;
    if (Object.keys(settings).length) { Object.assign(plan, settings); applied.push(name); }
    else guideOnly.push(name);
  }
  const references = (project.assets || []).filter(asset => asset.kind === 'video' && asset.path);
  const reference = references.find(asset => asset.id === project.referenceAssetId) || references[0];
  if (reference) {
    const settings = await analyzeReference(reference.path);
    if (Object.keys(settings).length) { Object.assign(plan, settings); applied.push('video referensi'); }
  }
  Object.assign(plan, sanitizePlan(project.plan));
  return { plan, applied, guideOnly };
}

ipcMain.handle('plan:resolve', (_event, project) => resolvePlan(project));
ipcMain.handle('plan:parse', (_event, text) => parseCommand(String(text || '').slice(0, 12000)));

async function renderProject(project, output) {
  if (renderProcess) throw new Error('Render sedang berjalan.');
  const photos = (project.assets || []).filter(a => a.kind === 'photo' && a.path);
  const audio = (project.assets || []).find(a => a.kind === 'audio' && a.path);
  await fs.mkdir(path.dirname(output), { recursive: true });
  const { plan } = await resolvePlan(project);
  if (['collage', 'kinetic', 'retro', 'film'].includes(plan.style)) {
    const startedAt = Date.now();
    try {
      return await renderCollage({
        plan, photos: photos.map(a => a.path), audio: audio?.path, caption: project.caption || '', output, ffmpeg: ffmpegPath(),
        onStart: child => { renderProcess = child; },
        onFrame: (frame, total) => {
          const elapsed = (Date.now() - startedAt) / 1000;
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('export:progress', { frame, total, elapsed, remaining: (total - frame) * elapsed / frame });
        }
      });
    } finally { renderProcess = null; }
  }
  const fontFile = process.platform === 'win32' ? `${(process.env.WINDIR || 'C:/Windows').replace(/\\/g, '/')}/Fonts/segoeui.ttf` : '';
  const { args, textFiles, total, fps } = buildRender({
    plan, photos: photos.map(a => a.path), audio: audio?.path, caption: project.caption || '',
    textDir: project.folder.replace(/\\/g, '/'), output, fontFile
  });
  for (const item of textFiles) await fs.writeFile(item.file, item.text, 'utf8');

  const startedAt = Date.now();
  return await new Promise((resolve, reject) => {
    renderProcess = spawn(ffmpegPath(), args, { windowsHide: true });
    let stderr = '';
    renderProcess.stderr.on('data', chunk => {
      const text = chunk.toString(); stderr += text;
      const match = text.match(/frame=\s*(\d+)/);
      if (match && mainWindow && !mainWindow.isDestroyed()) {
        const frame = Number(match[1]);
        const frameTotal = Math.round(total * fps);
        const elapsed = (Date.now() - startedAt) / 1000;
        const remaining = frame > 0 ? Math.max(0, (frameTotal - frame) * elapsed / frame) : null;
        mainWindow.webContents.send('export:progress', { frame, total: frameTotal, elapsed, remaining });
      }
    });
    renderProcess.on('error', err => { renderProcess = null; reject(err); });
    renderProcess.on('close', code => {
      renderProcess = null;
      if (code === 0) resolve({ canceled: false, output, duration: total });
      else reject(new Error(stderr.slice(-1800) || `FFmpeg berhenti dengan kode ${code}.`));
    });
  });
}

ipcMain.handle('project:apply-revision', async (_event, project, summary) => {
  const folder = project.folder || await ensureProjectFolder(project);
  const revisions = Array.isArray(project.revisions) ? project.revisions : [];
  const number = Math.max(Number(project.revisionNumber) || 0, revisions.length) + 1;
  const revision = {
    number,
    createdAt: new Date().toISOString(),
    summary: String(summary || `Revisi ${number}`).slice(0, 500),
    preset: project.preset,
    status: 'Revisi'
  };
  project.revisionNumber = number;
  project.revisions = [...revisions, revision];
  project.status = 'Revisi';
  project.latestExport = null;
  currentProject = await saveProject(project);

  const photos = (project.assets || []).filter(asset => asset.kind === 'photo' && asset.path);
  if (!photos.length) return { project: currentProject, rendered: false, reason: 'Tambahkan foto, lalu ekspor revisi.' };
  const output = path.join(folder, 'exports', `revision-${String(number).padStart(3, '0')}.mp4`);
  try {
    const rendered = await renderProject(project, output);
    revision.outputPath = rendered.output;
    revision.renderedAt = new Date().toISOString();
    project.latestExport = rendered.output;
    currentProject = await saveProject(project);
    return { project: currentProject, rendered: true, output: rendered.output, duration: rendered.duration };
  } catch (error) {
    currentProject = await saveProject(project);
    return { project: currentProject, rendered: false, reason: `Revisi tersimpan, tetapi render gagal: ${String(error.message || error).slice(0, 500)}` };
  }
});

ipcMain.handle('export:mp4', async (_event, project) => {
  if (renderProcess) throw new Error('Render sedang berjalan.');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Ekspor video',
    defaultPath: path.join(app.getPath('videos'), safeName(project.name) + '.mp4'),
    filters: [{ name: 'MP4 video', extensions: ['mp4'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const output = result.filePath.toLowerCase().endsWith('.mp4') ? result.filePath : result.filePath + '.mp4';
  const rendered = await renderProject(project, output);
  project.latestExport = rendered.output;
  currentProject = await saveProject(project);
  return rendered;
});

ipcMain.handle('export:cancel', async () => {
  if (renderProcess) renderProcess.kill('SIGTERM');
  return true;
});
