const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('motionStudio', {
  createProject: () => ipcRenderer.invoke('project:new'),
  saveProject: project => ipcRenderer.invoke('project:save', project),
  openProject: () => ipcRenderer.invoke('project:open'),
  openProjectById: id => ipcRenderer.invoke('project:open-id', id),
  listProjects: () => ipcRenderer.invoke('projects:list'),
  setProjectStatus: (id, status) => ipcRenderer.invoke('project:set-status', id, status),
  applyRevision: (project, summary) => ipcRenderer.invoke('project:apply-revision', project, summary),
  importLibrary: kind => ipcRenderer.invoke('media:library', kind),
  previewMp4: project => ipcRenderer.invoke('export:preview', project),
  importMedia: kind => ipcRenderer.invoke('media:import', kind),
  analyzeAudioBeats: projectId => ipcRenderer.invoke('audio:analyze-beats', projectId),
  exportMp4: project => ipcRenderer.invoke('export:mp4', project),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  importSkill: () => ipcRenderer.invoke('skill:import'),
  listSkills: () => ipcRenderer.invoke('skills:list'),
  readSkill: relativePath => ipcRenderer.invoke('skills:read', relativePath),
  getSystemStats: () => ipcRenderer.invoke('system:stats'),
  getAiSettings: () => ipcRenderer.invoke('ai:settings:get'),
  saveAiSettings: settings => ipcRenderer.invoke('ai:settings:save', settings),
  openAiDashboard: providerId => ipcRenderer.invoke('ai:dashboard', providerId),
  resolvePlan: project => ipcRenderer.invoke('plan:resolve', project),
  parseCommand: text => ipcRenderer.invoke('plan:parse', text),
  listAiModels: providerId => ipcRenderer.invoke('ai:models', providerId),
  aiChat: input => ipcRenderer.invoke('ai:chat', input),
  testAiProvider: providerId => ipcRenderer.invoke('ai:test', providerId),
  openUpdates: () => ipcRenderer.invoke('updates:open'),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  deleteSelected: ids => ipcRenderer.invoke('project:delete-selected', ids),
  fileUrl: file => {
    // Electron 45 sandboxed preloads cannot require Node's url module.
    const normalized = String(file).replace(/\\/g, '/').replace(/^\/+/, '');
    return new URL(`file:///${normalized}`).href;
  },
  onExportProgress: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('export:progress', listener);
    return () => ipcRenderer.removeListener('export:progress', listener);
  }
});
