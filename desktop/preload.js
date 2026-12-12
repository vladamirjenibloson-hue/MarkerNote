'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
// Capture the native File in the isolated preload world. DOM File objects do not
// reliably cross contextBridge, and DataTransfer is only available during drop.
let droppedPath = '';
window.addEventListener('drop', event => {
  droppedPath = '';
  try {
    if (event.dataTransfer && event.dataTransfer.files.length === 1) {
      droppedPath = webUtils.getPathForFile(event.dataTransfer.files[0]);
    }
  } catch (_) { /* not a native File */ }
}, true);
contextBridge.exposeInMainWorld('markerNoteDesktop', Object.freeze({
  pickVideo: () => ipcRenderer.invoke('video:pick'),
  openVideo: path => ipcRenderer.invoke('video:open', path),
  // Consume once; paths are validated by the same main-process handler as Open.
  openDroppedVideo: () => {
    const filePath = droppedPath;
    droppedPath = '';
    return filePath ? ipcRenderer.invoke('video:open', filePath) : Promise.resolve(null);
  },
  listProjects: () => ipcRenderer.invoke('projects:list'),
  saveProject: (project, tsv) => ipcRenderer.invoke('projects:save', project, tsv),
  deleteProject: project => ipcRenderer.invoke('projects:delete', project)
}));
