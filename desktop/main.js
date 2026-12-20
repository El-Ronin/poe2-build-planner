"use strict";

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { DesktopStorage } = require("./storage");
const { SyncService } = require("./updater/sync-service");
const { AppUpdater, assertAllowedRepoUrl } = require("./updater/app-updater");

const isSmokeTest = process.argv.includes("--smoke-test");
const isDevMode = process.argv.includes("--dev");

let mainWindow = null;
let storage = null;
let syncService = null;
let appUpdater = null;

function initBackend() {
  const userDataDir = path.join(app.getPath("userData"), "poe2-planner-data");
  storage = new DesktopStorage(userDataDir);
  syncService = new SyncService(storage);
  appUpdater = new AppUpdater(storage, path.join(__dirname, ".."), {
    isPackaged: app.isPackaged,
    openPath: (p) => shell.openPath(p),
    tempDir: app.getPath("temp"),
  });
}

function registerIpcHandlers() {
  ipcMain.handle("poe2:loadState", async () => {
    const state = storage.loadAllState();
    const treeOverride = storage.readJson("tree-override.json", null);
    return Object.assign({}, state, { treeOverride });
  });

  ipcMain.handle("poe2:saveLibrary", async (_ev, library) => {
    storage.saveLibrary(library);
    return { ok: true };
  });

  ipcMain.handle("poe2:saveSession", async (_ev, session) => {
    storage.saveSession(session);
    return { ok: true };
  });

  ipcMain.handle("poe2:getPatchCache", async () => {
    return storage.loadPatchCache();
  });

  ipcMain.handle("poe2:checkPatchUpdates", async (_ev, _opts) => {
    return await syncService.syncFromOfficialGgg();
  });

  const sendAppUpdateProgress = (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("poe2:appUpdateProgress", payload);
    }
  };

  ipcMain.handle("poe2:getAppUpdateInfo", async () => {
    return appUpdater.getLocalInfo();
  });

  ipcMain.handle("poe2:checkAppUpdate", async (_ev, _opts) => {
    return await appUpdater.checkForUpdates(sendAppUpdateProgress);
  });

  ipcMain.handle("poe2:applyAppUpdate", async (_ev, opts) => {
    return await appUpdater.applyUpdate(opts || {}, sendAppUpdateProgress);
  });

  ipcMain.handle("poe2:openExternalRepoRelease", async (_ev, url) => {
    const safeUrl = assertAllowedRepoUrl(url);
    await shell.openExternal(safeUrl);
    return { ok: true, url: safeUrl };
  });

  ipcMain.handle("poe2:exportFileDialog", async (_ev, opts) => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: opts.title || "Exportar archivo",
      defaultPath: opts.defaultName || "poe2-build.json",
      filters: opts.filters || [{ name: "All Files", extensions: ["*"] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, String(opts.content || ""), "utf8");
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle("poe2:importFileDialog", async (_ev, opts) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: opts.title || "Importar archivo",
      properties: ["openFile"],
      filters: opts.filters || [
        { name: "Build / JSON / Text", extensions: ["json", "txt", "md", "poe2"] },
        { name: "All Files", extensions: ["*"] },
      ],
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
    const content = fs.readFileSync(res.filePaths[0], "utf8");
    return { ok: true, filePath: res.filePaths[0], content };
  });

  ipcMain.handle("poe2:exportLibraryBackup", async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: "Exportar Biblioteca Completa de Builds",
      defaultPath: `poe2-builds-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: "JSON Backup", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    storage.exportLibraryBackup(res.filePath);
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle("poe2:importLibraryBackup", async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: "Restaurar Biblioteca de Builds",
      properties: ["openFile"],
      filters: [{ name: "JSON Backup", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return { ok: false, canceled: true };
    const library = storage.importLibraryBackup(res.filePaths[0]);
    return { ok: true, library };
  });

  ipcMain.on("poe2:toggleDevTools", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.toggleDevTools();
    }
  });

  ipcMain.on("poe2:reloadApp", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.reloadIgnoringCache();
    }
  });

  ipcMain.handle("poe2:runSelfAudit", async () => {
    const scriptPath = path.join(__dirname, "..", "scripts", "verify_all.js");
    return await new Promise((resolve) => {
      const child = spawn(process.execPath, [scriptPath], {
        cwd: path.join(__dirname, ".."),
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: "1" }),
      });
      let out = "";
      child.stdout.on("data", (d) => {
        out += d.toString();
      });
      child.stderr.on("data", (d) => {
        out += d.toString();
      });
      child.on("close", (code) => {
        resolve({ ok: code === 0, exitCode: code, output: out.trim() });
      });
      child.on("error", (err) => {
        resolve({ ok: false, exitCode: 1, output: err.message });
      });
    });
  });
}

function createWindow() {
  const session = storage.loadSession();
  const bounds = session.windowBounds || { width: 1520, height: 920 };

  mainWindow = new BrowserWindow({
    width: Math.max(1024, bounds.width || 1520),
    height: Math.max(700, bounds.height || 920),
    backgroundColor: "#07080b",
    icon: path.join(__dirname, "icon.ico"),
    show: !isSmokeTest,
    autoHideMenuBar: true,
    title: isDevMode
      ? "[DEV / DEBUG — SIN COMPILAR] Path of Exile 2 — Full Build Planner"
      : "Path of Exile 2 — Full Build Planner",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      additionalArguments: [
        ...(isDevMode ? ["--dev"] : []),
        ...(isSmokeTest ? ["--smoke-test"] : []),
      ],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F12" || ((input.control || input.meta) && input.shift && input.key.toLowerCase() === "i")) {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    } else if ((isDevMode || !app.isPackaged) && (input.key === "F5" || ((input.control || input.meta) && input.key.toLowerCase() === "r"))) {
      event.preventDefault();
      mainWindow.webContents.reloadIgnoringCache();
    }
  });

  const webErrors = [];
  mainWindow.webContents.on("console-message", (_ev, level, message) => {
    if (level >= 3) webErrors.push(message);
  });
  mainWindow.webContents.on("render-process-gone", (_ev, details) => {
    webErrors.push(`Renderer crashed: ${details.reason}`);
  });

  mainWindow.on("close", () => {
    try {
      const b = mainWindow.getBounds();
      storage.saveSession({ windowBounds: { width: b.width, height: b.height } });
    } catch (_) {}
  });

  if (isSmokeTest) {
    ipcMain.once("poe2:smokeReady", (_ev, info) => {
      console.log("[SMOKE TEST] Renderer ready:", JSON.stringify(info));
      const failures = [];
      if (webErrors.length > 0) failures.push(`Console errors: ${webErrors.join(" | ")}`);
      if (info && Array.isArray(info.errors) && info.errors.length > 0) {
        failures.push(`Page errors: ${info.errors.join(" | ")}`);
      }
      if (!info || (info.classOptionsCount || 0) < 6) {
        failures.push(`classOptionsCount too low: ${info && info.classOptionsCount}`);
      }
      if (!info || (info.canvasWidth || 0) < 300 || (info.canvasHeight || 0) < 200) {
        failures.push(`Invalid canvas size: ${info && info.canvasWidth}x${info && info.canvasHeight}`);
      }
      if (!info || (info.gemCardsCount || 0) < 1) {
        failures.push(`gemCardsCount too low: ${info && info.gemCardsCount}`);
      }
      if (!info || (info.itemSlotsCount || 0) < 10) {
        failures.push(`itemSlotsCount too low: ${info && info.itemSlotsCount}`);
      }
      if (!info || (info.overviewTablesCount || 0) < 1) {
        failures.push(`overviewTablesCount too low: ${info && info.overviewTablesCount}`);
      }
      if (failures.length > 0) {
        console.error("[SMOKE TEST] FAILED:", failures.join("; "));
        app.exit(1);
        return;
      }
      app.exit(0);
    });
    setTimeout(() => {
      console.error("[SMOKE TEST] Timeout waiting for renderer readiness. Errors:", webErrors);
      app.exit(1);
    }, 20000);
  }

  mainWindow.loadFile(path.join(__dirname, "..", "web", "index.html"));
}

app.whenReady().then(() => {
  initBackend();
  registerIpcHandlers();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
