'use strict';
const { app, BrowserWindow, dialog, ipcMain, protocol } = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const crypto = require('node:crypto');

protocol.registerSchemesAsPrivileged([{ scheme: 'markernote', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);
const videos = new Map();
const outputDir = () => path.join(app.getPath('documents'), 'MarkerNote', 'output');
const safeFolder = name => typeof name === 'string' && name !== '.' && name !== '..' && !/[\\/\x00-\x1f]/.test(name) && name.length <= 120;
const projectPath = folder => {
  if (!safeFolder(folder)) throw new Error('Invalid project folder');
  return path.join(outputDir(), folder);
};
const readProject = async folder => JSON.parse(await fsp.readFile(path.join(projectPath(folder), 'project.json'), 'utf8'));
async function videoInfo(filePath) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return null;
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return null;
    await fsp.access(filePath, fs.constants.R_OK);
    const token = crypto.randomUUID();
    videos.set(token, filePath);
    return { name: path.basename(filePath), size: stat.size, lastModified: Math.trunc(stat.mtimeMs), path: filePath, src: `markernote://video/${token}` };
  } catch { return null; }
}
const mimeTypes = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.mxf': 'application/mxf' };
async function videoResponse(request) {
  const url = new URL(request.url);
  const file = url.hostname === 'video' ? videos.get(url.pathname.slice(1)) : null;
  if (!file) return new Response(null, { status: 404 });
  try {
    const stat = await fsp.stat(file);
    const size = stat.size;
    const range = request.headers.get('range');
    let start = 0, end = size - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2]) || !size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else start = Number(match[1]);
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(Math.max(0, end - start + 1)) };
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    const body = request.method === 'HEAD' || !size ? null : Readable.toWeb(fs.createReadStream(file, { start, end }));
    return new Response(body, { status: range ? 206 : 200, headers });
  } catch { return new Response(null, { status: 404 }); }
}

app.whenReady().then(async () => {
  protocol.handle('markernote', videoResponse);
  ipcMain.handle('video:pick', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'mxf', 'avi'] }, { name: 'All files', extensions: ['*'] }] });
    return result.canceled ? null : videoInfo(result.filePaths[0]);
  });
  ipcMain.handle('video:open', (_event, filePath) => videoInfo(filePath));
  ipcMain.handle('projects:list', async () => {
    await fsp.mkdir(outputDir(), { recursive: true });
    const entries = await fsp.readdir(outputDir(), { withFileTypes: true });
    const projects = [];
    for (const entry of entries) if (entry.isDirectory() && safeFolder(entry.name)) {
      try { const project = await readProject(entry.name); if (project.id) projects.push({ ...project, folder: entry.name }); } catch { /* skip unrelated folders */ }
    }
    return projects;
  });
  ipcMain.handle('projects:save', async (_event, project, tsv) => {
    if (!project || typeof project.id !== 'string' || !safeFolder(project.folder)) throw new Error('Invalid project');
    const folder = projectPath(project.folder);
    await fsp.mkdir(folder, { recursive: true });
    // Never overwrite an unrelated project or folder.
    const json = path.join(folder, 'project.json');
    try { const existing = await readProject(project.folder); if (existing.id !== project.id) throw new Error('Folder belongs to another project'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    const tmp = json + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(project, null, 2), 'utf8');
    await fsp.rename(tmp, json);
    await fsp.writeFile(path.join(folder, 'markers.tsv'), String(tsv || ''), 'utf8');
    await fsp.writeFile(path.join(folder, 'video.txt'), `Video file: ${project.videoName || ''}\nPath: ${project.videoPath || ''}\nSize: ${project.videoSize || 0} bytes\nLast modified: ${project.videoModified || 0}\n`, 'utf8');
    return project;
  });
  ipcMain.handle('projects:delete', async (_event, project) => {
    if (!project || !safeFolder(project.folder)) throw new Error('Invalid project');
    const existing = await readProject(project.folder);
    if (existing.id !== project.id) throw new Error('Project mismatch');
    await fsp.rm(projectPath(project.folder), { recursive: true });
  });
  const createWindow = () => {
    const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 760, minHeight: 600, backgroundColor: '#0e1014', icon: path.join(__dirname, '..', 'assets', 'app-icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.loadFile(path.join(__dirname, '..', 'index.html'));
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
  };
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
