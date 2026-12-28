const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const APP_DIR = 'MotionStudio';
const projectsDir = () => path.join(app.getPath('userData'), APP_DIR, 'Projects');
const skillRoots = () => [path.join(__dirname, '..', 'skills'), path.join(__dirname, '..', 'skill')];
let mainWindow;
let currentProject = null;
let renderProcess = null;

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
    properties: ['openFile', ...(kind === 'photo' ? ['multiSelections'] : [])],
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
  return { name: name.trim(), description: description.trim(), sourcePath: source, supported: false };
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
      result.push({ name, description, relativePath: `${path.basename(root)}/${file.relative.replace(/\\/g, '/')}`, supported: false });
    }
  }
  const unique = new Map();
  for (const skill of result) unique.set(skill.relativePath.toLowerCase(), skill);
  return [...unique.values()].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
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

ipcMain.handle('export:mp4', async (_event, project) => {
  if (renderProcess) throw new Error('Render sedang berjalan.');
  const photos = (project.assets || []).filter(a => a.kind === 'photo' && a.path);
  const audio = (project.assets || []).find(a => a.kind === 'audio' && a.path);
  if (!photos.length) throw new Error('Tambahkan setidaknya satu foto terlebih dahulu.');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Ekspor video',
    defaultPath: path.join(app.getPath('videos'), safeName(project.name) + '.mp4'),
    filters: [{ name: 'MP4 video', extensions: ['mp4'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const output = result.filePath.toLowerCase().endsWith('.mp4') ? result.filePath : result.filePath + '.mp4';
  const fps = 30;
  const w = 1080;
  const h = 1080;
  const seconds = Math.max(2, Number(project.export?.secondsPerPhoto) || 3);
  const frames = Math.round(seconds * fps);
  const fade = 0.45;
  const args = [];
  for (const photo of photos) args.push('-loop', '1', '-t', String(seconds), '-i', photo.path);
  if (audio) args.push('-i', audio.path);
  const filters = [];
  for (let i = 0; i < photos.length; i++) {
    filters.push(`[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},zoompan=z='min(zoom+0.00035,1.08)':d=${frames}:s=${w}x${h}:fps=${fps},setsar=1,format=yuv420p[v${i}]`);
  }
  let current = 'v0';
  let total = seconds;
  for (let i = 1; i < photos.length; i++) {
    const next = `mix${i}`;
    const offset = Math.max(0, total - fade);
    filters.push(`[${current}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset}[${next}]`);
    current = next;
    total += seconds - fade;
  }
  if (project.caption) {
    const captionFile = path.join(project.folder, 'export-caption.txt');
    await fs.writeFile(captionFile, project.caption, 'utf8');
    const captionPath = captionFile.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
    filters.push(`[${current}]drawtext=textfile='${captionPath}':font='Segoe UI':fontcolor=white:fontsize=54:shadowcolor=black@0.7:shadowx=2:shadowy=2:x=(w-text_w)/2:y=h*0.76[vfinal]`);
    current = 'vfinal';
  }
  if (audio) {
    const audioIndex = photos.length;
    filters.push(`[${audioIndex}:a]atrim=duration=${total},asetpts=PTS-STARTPTS[aout]`);
  }
  args.push('-filter_complex', filters.join(';'), '-map', `[${current}]`);
  if (audio) args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '192k');
  else args.push('-an');
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', '-y', output);

  return await new Promise((resolve, reject) => {
    renderProcess = spawn(require('ffmpeg-static'), args, { windowsHide: true });
    let stderr = '';
    renderProcess.stderr.on('data', chunk => {
      const text = chunk.toString(); stderr += text;
      const match = text.match(/frame=\s*(\d+)/);
      if (match) mainWindow.webContents.send('export:progress', { frame: Number(match[1]), total: Math.round(total * fps) });
    });
    renderProcess.on('error', err => { renderProcess = null; reject(err); });
    renderProcess.on('close', code => {
      renderProcess = null;
      if (code === 0) resolve({ canceled: false, output, duration: total });
      else reject(new Error(stderr.slice(-1800) || `FFmpeg berhenti dengan kode ${code}.`));
    });
  });
});

ipcMain.handle('export:cancel', async () => {
  if (renderProcess) renderProcess.kill('SIGTERM');
  return true;
});
