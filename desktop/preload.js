"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("poe2Desktop", {
  isDesktop: true,
  isDevMode: process.argv.includes("--dev"),
  isSmokeTest: process.argv.includes("--smoke-test"),
  loadState: () => ipcRenderer.invoke("poe2:loadState"),
  saveLibrary: (library) => ipcRenderer.invoke("poe2:saveLibrary", library),
  saveSession: (session) => ipcRenderer.invoke("poe2:saveSession", session),
  getPatchCache: () => ipcRenderer.invoke("poe2:getPatchCache"),
  checkForPatchUpdates: (opts) => ipcRenderer.invoke("poe2:checkPatchUpdates", opts || {}),
  getAppUpdateInfo: () => ipcRenderer.invoke("poe2:getAppUpdateInfo"),
  checkAppUpdate: (opts) => ipcRenderer.invoke("poe2:checkAppUpdate", opts || {}),
  applyAppUpdate: (opts) => ipcRenderer.invoke("poe2:applyAppUpdate", opts || {}),
  openExternalRepoUrl: (url) => ipcRenderer.invoke("poe2:openExternalRepoRelease", url),
  onAppUpdateProgress: (cb) => {
    const fn = (_ev, data) => cb(data);
    ipcRenderer.on("poe2:appUpdateProgress", fn);
    return () => ipcRenderer.removeListener("poe2:appUpdateProgress", fn);
  },
  exportFileDialog: (opts) => ipcRenderer.invoke("poe2:exportFileDialog", opts || {}),
  importFileDialog: (opts) => ipcRenderer.invoke("poe2:importFileDialog", opts || {}),
  exportLibraryBackup: () => ipcRenderer.invoke("poe2:exportLibraryBackup"),
  importLibraryBackup: () => ipcRenderer.invoke("poe2:importLibraryBackup"),
  toggleDevTools: () => ipcRenderer.send("poe2:toggleDevTools"),
  reloadApp: () => ipcRenderer.send("poe2:reloadApp"),
  runSelfAudit: () => ipcRenderer.invoke("poe2:runSelfAudit"),
  reportSmokeReady: (info) => ipcRenderer.send("poe2:smokeReady", info),
});
