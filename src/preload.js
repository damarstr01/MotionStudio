const { contextBridge, ipcRenderer } = require('electron');
const { pathToFileURL } = require('node:url');

contextBridge.exposeInMainWorld('motionStudio', {
  createProject: () => ipcRenderer.invoke('project:new'),
  saveProject: project => ipcRenderer.invoke('project:save', project),
  openProject: () => ipcRenderer.invoke('project:open'),
  openProjectById: id => ipcRenderer.invoke('project:open-id', id),
  listProjects: () => ipcRenderer.invoke('projects:list'),
  importMedia: kind => ipcRenderer.invoke('media:import', kind),
  exportMp4: project => ipcRenderer.invoke('export:mp4', project),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  importSkill: () => ipcRenderer.invoke('skill:import'),
  listSkills: () => ipcRenderer.invoke('skills:list'),
  deleteSelected: ids => ipcRenderer.invoke('project:delete-selected', ids),
  fileUrl: file => pathToFileURL(file).href,
  onExportProgress: callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('export:progress', listener);
    return () => ipcRenderer.removeListener('export:progress', listener);
  }
});
