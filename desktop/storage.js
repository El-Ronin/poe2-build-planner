"use strict";

const fs = require("fs");
const path = require("path");

class DesktopStorage {
  constructor(baseDir) {
    this.baseDir = baseDir;
    this.ensureDir();
  }

  ensureDir() {
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  getFilePath(name) {
    return path.join(this.baseDir, name);
  }

  readJson(name, fallback) {
    const filePath = this.getFilePath(name);
    if (!fs.existsSync(filePath)) return fallback;
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      return JSON.parse(raw);
    } catch (_) {
      const bakPath = filePath + ".bak";
      if (fs.existsSync(bakPath)) {
        try {
          return JSON.parse(fs.readFileSync(bakPath, "utf8"));
        } catch (_) {}
      }
      return fallback;
    }
  }

  writeJsonAtomic(name, data) {
    this.ensureDir();
    const filePath = this.getFilePath(name);
    const tmpPath = filePath + ".tmp";
    const bakPath = filePath + ".bak";
    const json = JSON.stringify(data, null, 2);
    if (fs.existsSync(filePath)) {
      try {
        fs.copyFileSync(filePath, bakPath);
      } catch (_) {}
    }
    fs.writeFileSync(tmpPath, json, "utf8");
    fs.renameSync(tmpPath, filePath);
    return true;
  }

  loadLibrary() {
    return this.readJson("library.json", {
      version: 2,
      activeBuildId: null,
      builds: [],
    });
  }

  saveLibrary(library) {
    const safe = {
      version: 2,
      activeBuildId: library && library.activeBuildId ? String(library.activeBuildId) : null,
      builds: Array.isArray(library && library.builds) ? library.builds : [],
      updatedAt: new Date().toISOString(),
    };
    return this.writeJsonAtomic("library.json", safe);
  }

  loadSession() {
    return this.readJson("session.json", {
      activeBuildId: null,
      activeTab: "tree",
      langMode: "dual",
      viewOnly: false,
      windowBounds: { width: 1520, height: 920 },
    });
  }

  saveSession(session) {
    const prev = this.loadSession();
    const merged = Object.assign({}, prev, session || {}, {
      updatedAt: new Date().toISOString(),
    });
    return this.writeJsonAtomic("session.json", merged);
  }

  loadPatchCache() {
    return this.readJson("patch-cache.json", {
      lastCheckedAt: null,
      patchVersion: "Seed 0.2.x (Base Local GGG)",
      patchTitle: "Base de datos local sincronizada con estructura oficial PoE 2",
      patchUrl: "https://www.pathofexile.com/forum/view-forum/patch-notes",
      patchDate: null,
      treeCommitSha: null,
      treeUpdatedAt: null,
      catalogOverlay: {
        itemsEn: 0,
        itemsEs: 0,
        statsEn: 0,
        statsEs: 0,
        extraSkills: [],
        extraSupports: [],
        extraBases: [],
        extraUniques: [],
        extraStats: [],
        deltas: {},
      },
      changelog: [],
      lastSyncLogs: [],
    });
  }

  savePatchCache(cache) {
    return this.writeJsonAtomic("patch-cache.json", cache || {});
  }

  loadAllState() {
    return {
      library: this.loadLibrary(),
      session: this.loadSession(),
      patchCache: this.loadPatchCache(),
    };
  }

  exportLibraryBackup(targetPath) {
    const payload = {
      exportedAt: new Date().toISOString(),
      format: "poe2-planner-library-backup-v2",
      library: this.loadLibrary(),
    };
    fs.writeFileSync(targetPath, JSON.stringify(payload, null, 2), "utf8");
    return payload;
  }

  importLibraryBackup(sourcePath) {
    const raw = fs.readFileSync(sourcePath, "utf8");
    const parsed = JSON.parse(raw);
    const lib = parsed && parsed.library ? parsed.library : parsed;
    if (!lib || !Array.isArray(lib.builds)) {
      throw new Error("El archivo no contiene una biblioteca válida de builds.");
    }
    const current = this.loadLibrary();
    const byId = new Map((current.builds || []).map((b) => [b.id, b]));
    for (const b of lib.builds) {
      if (b && b.id) byId.set(b.id, b);
    }
    const merged = {
      version: 2,
      activeBuildId: current.activeBuildId || lib.activeBuildId || (lib.builds[0] && lib.builds[0].id) || null,
      builds: Array.from(byId.values()),
    };
    this.saveLibrary(merged);
    return merged;
  }
}

module.exports = { DesktopStorage };
