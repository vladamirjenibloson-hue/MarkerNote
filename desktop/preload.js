'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('markerNoteDesktop', Object.freeze({
  pickVideo: () => ipcRenderer.invoke('video:pick'),
  openVideo: path => ipcRenderer.invoke('video:open', path),
  listProjects: () => ipcRenderer.invoke('projects:list'),
  saveProject: (project, tsv) => ipcRenderer.invoke('projects:save', project, tsv),
  deleteProject: project => ipcRenderer.invoke('projects:delete', project)
}));
