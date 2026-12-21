"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile, execFileSync } = require("child_process");
const { URL } = require("url");

const REPO_OWNER = "El-Ronin";
const REPO_NAME = "poe2-build-planner";
const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
const CACHE_FILE = "app-update-cache.json";

const OWNER_LOWER = REPO_OWNER.toLowerCase();
const REPO_LOWER = REPO_NAME.toLowerCase();
const ALLOWED_ASSET_HOSTS = new Set([
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);

function assertAllowedRepoUrl(rawUrl, allowAssetCdn = false) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ""));
  } catch (_) {
    throw new Error(`Blocked non-repository URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`Blocked non-repository URL: ${rawUrl}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`Blocked non-repository URL: ${rawUrl}`);
  }
  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();

  const apiBase = `/repos/${OWNER_LOWER}/${REPO_LOWER}`;
  if (host === "api.github.com" && (pathname === apiBase || pathname.startsWith(`${apiBase}/`))) {
    return parsed.toString();
  }

  const rawPrefix = `/${OWNER_LOWER}/${REPO_LOWER}/`;
  if (host === "raw.githubusercontent.com" && pathname.startsWith(rawPrefix)) {
    return parsed.toString();
  }

  const webBase = `/${OWNER_LOWER}/${REPO_LOWER}`;
  if (host === "github.com" && (pathname === webBase || pathname.startsWith(`${webBase}/`))) {
    return parsed.toString();
  }

  if (allowAssetCdn === true && ALLOWED_ASSET_HOSTS.has(host)) {
    return parsed.toString();
  }

  throw new Error(`Blocked non-repository URL: ${rawUrl}`);
}

function parseSemver(input) {
  const match = String(input || "").trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!match) return null;
  return [
    Number(match[1]) || 0,
    Number(match[2]) || 0,
    Number(match[3]) || 0,
  ];
}

function compareSemver(a, b) {
  const pa = parseSemver(a) || [0, 0, 0];
  const pb = parseSemver(b) || [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function sanitizeExeFileName(name) {
  const base = path.basename(String(name || "")).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  if (!base || !/\.exe$/i.test(base)) {
    return null;
  }
  return base;
}

function selectWindowsAsset(assets) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const exeAssets = assets.filter((a) => {
    if (!a || !a.browser_download_url || !a.name) return false;
    if (!/\.exe$/i.test(String(a.name))) return false;
    try {
      assertAllowedRepoUrl(a.browser_download_url, true);
      return true;
    } catch (_) {
      return false;
    }
  });
  if (exeAssets.length === 0) return null;
  const chosen =
    exeAssets.find((a) => /setup|installer/i.test(String(a.name))) ||
    exeAssets.find((a) => /portable/i.test(String(a.name))) ||
    exeAssets[0];
  return {
    name: String(chosen.name),
    url: String(chosen.browser_download_url),
    size: Number(chosen.size) || 0,
  };
}

class AppUpdater {
  constructor(storage, appRootDir, opts = {}) {
    this.storage = storage || null;
    this.appRootDir = appRootDir || path.join(__dirname, "..", "..");
    this.opts = opts || {};
    this.isPackaged = Boolean(this.opts.isPackaged);
    this.fetchImpl = typeof this.opts.fetch === "function" ? this.opts.fetch : global.fetch;
    this.openPath = typeof this.opts.openPath === "function" ? this.opts.openPath : null;
    this.tempDir = this.opts.tempDir || os.tmpdir();
    this.timeoutMs = Number(this.opts.timeoutMs) > 0 ? Number(this.opts.timeoutMs) : 10000;
    this.downloadTimeoutMs =
      Number(this.opts.downloadTimeoutMs) > 0 ? Number(this.opts.downloadTimeoutMs) : 300000;
    this.repoUrl = REPO_URL;
    this.installMode =
      !this.isPackaged && fs.existsSync(path.join(this.appRootDir, ".git")) ? "git" : "packaged";
    this._lastCheckResult = null;
    this.currentVersion = this._readLocalVersion();
  }

  _readLocalVersion() {
    try {
      const pkgPath = path.join(this.appRootDir, "package.json");
      const raw = fs.readFileSync(pkgPath, "utf8");
      const pkg = JSON.parse(raw);
      return pkg && pkg.version ? String(pkg.version) : "0.0.0";
    } catch (_) {
      return "0.0.0";
    }
  }

  _readCachedCheck() {
    if (this.storage && typeof this.storage.readJson === "function") {
      try {
        const cached = this.storage.readJson(CACHE_FILE, null);
        if (cached) return cached;
      } catch (_) {}
    }
    return this._lastCheckResult;
  }

  _saveCachedCheck(result) {
    this._lastCheckResult = result;
    if (this.storage && typeof this.storage.writeJsonAtomic === "function") {
      try {
        this.storage.writeJsonAtomic(CACHE_FILE, result);
      } catch (_) {}
    }
  }

  _runGitSync(args) {
    try {
      const stdout = execFileSync("git", args, {
        cwd: this.appRootDir,
        encoding: "utf8",
        windowsHide: true,
        timeout: 8000,
        stdio: ["ignore", "pipe", "pipe"],
      });
      return { ok: true, stdout: String(stdout || "").trim(), stderr: "" };
    } catch (err) {
      return {
        ok: false,
        stdout: err && err.stdout ? String(err.stdout).trim() : "",
        stderr: err && err.stderr ? String(err.stderr).trim() : (err && err.message ? err.message : String(err)),
      };
    }
  }

  _runGitAsync(args, timeoutMs = 60000) {
    return new Promise((resolve) => {
      execFile(
        "git",
        args,
        {
          cwd: this.appRootDir,
          encoding: "utf8",
          windowsHide: true,
          timeout: timeoutMs,
          maxBuffer: 10 * 1024 * 1024,
        },
        (err, stdout, stderr) => {
          if (err) {
            resolve({
              ok: false,
              stdout: String(stdout || "").trim(),
              stderr: String(stderr || err.message || err).trim(),
            });
            return;
          }
          resolve({
            ok: true,
            stdout: String(stdout || "").trim(),
            stderr: String(stderr || "").trim(),
          });
        }
      );
    });
  }

  _runNpmInstallAsync(timeoutMs = 180000) {
    return new Promise((resolve) => {
      const isWin = process.platform === "win32";
      const cmd = isWin ? (process.env.ComSpec || "cmd.exe") : "npm";
      const args = isWin
        ? ["/d", "/s", "/c", "npm install --no-audit --no-fund"]
        : ["install", "--no-audit", "--no-fund"];

      execFile(
        cmd,
        args,
        {
          cwd: this.appRootDir,
          encoding: "utf8",
          windowsHide: true,
          timeout: timeoutMs,
          maxBuffer: 10 * 1024 * 1024,
        },
        (err, stdout, stderr) => {
          if (err) {
            resolve({
              ok: false,
              stdout: String(stdout || "").trim(),
              stderr: String(stderr || err.message || err).trim(),
            });
            return;
          }
          resolve({
            ok: true,
            stdout: String(stdout || "").trim(),
            stderr: String(stderr || "").trim(),
          });
        }
      );
    });
  }

  _emit(onProgress, stage, percent, message, extra) {
    if (typeof onProgress !== "function") return;
    try {
      onProgress(Object.assign({ stage, percent, message }, extra || {}));
    } catch (_) {}
  }

  async _fetchRepoJson(rawUrl, allowAssetCdn = false) {
    if (typeof this.fetchImpl !== "function") {
      return { ok: false, status: 0, error: "fetch no está disponible en este entorno." };
    }
    let safeUrl;
    try {
      safeUrl = assertAllowedRepoUrl(rawUrl, allowAssetCdn);
    } catch (err) {
      return { ok: false, status: 0, error: err.message };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(safeUrl, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "PoE2DesktopBuildPlanner/2.0 (App-Updater)",
          Accept: "application/vnd.github+json,application/json;q=0.9,*/*;q=0.8",
        },
      });
      if (res && res.url) {
        assertAllowedRepoUrl(res.url, allowAssetCdn);
      }
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          error: `HTTP ${res.status} (${res.statusText || "Error"})`,
        };
      }
      const text = await res.text();
      const data = JSON.parse(text);
      return { ok: true, status: res.status, data };
    } catch (err) {
      const msg =
        err && err.name === "AbortError"
          ? `Tiempo de espera agotado (${Math.round(this.timeoutMs / 1000)}s)`
          : err && err.message
          ? err.message
          : String(err);
      return { ok: false, status: 0, error: msg };
    } finally {
      clearTimeout(timer);
    }
  }

  getLocalInfo() {
    this.currentVersion = this._readLocalVersion();
    let currentBranch = null;
    let currentCommit = null;
    let dirtyWorkingTree = false;

    if (this.installMode === "git") {
      const br = this._runGitSync(["rev-parse", "--abbrev-ref", "HEAD"]);
      if (br.ok && br.stdout) currentBranch = br.stdout;

      const sha = this._runGitSync(["rev-parse", "--short", "HEAD"]);
      if (sha.ok && sha.stdout) currentCommit = sha.stdout;

      const st = this._runGitSync(["status", "--porcelain"]);
      if (st.ok) dirtyWorkingTree = st.stdout.length > 0;
    }

    return {
      currentVersion: this.currentVersion,
      repoUrl: this.repoUrl,
      installMode: this.installMode,
      currentBranch,
      currentCommit,
      dirtyWorkingTree,
      cachedCheck: this._readCachedCheck(),
    };
  }

  async checkForUpdates(onProgress) {
    this._emit(onProgress, "init", 5, "Comprobando versión local y modo de instalación...");
    const local = this.getLocalInfo();

    let anyNetworkOk = false;
    let gitFetchOk = false;
    const errors = [];

    let releaseVersion = null;
    let rawRemoteVersion = null;
    let releaseTitle = null;
    let releaseNotes = "";
    let releaseUrl = `${this.repoUrl}/releases`;
    let downloadAsset = null;
    let remoteCommit = null;
    let apiChangelog = [];
    let gitChangelog = [];
    let behindCount = 0;
    let aheadCount = 0;

    // 1. Latest GitHub release
    this._emit(onProgress, "release", 20, "Consultando última release en GitHub...");
    const releaseRes = await this._fetchRepoJson(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`
    );
    if (releaseRes.ok && releaseRes.data && typeof releaseRes.data === "object") {
      anyNetworkOk = true;
      const rel = releaseRes.data;
      if (rel.tag_name && parseSemver(rel.tag_name)) {
        releaseVersion = String(rel.tag_name).replace(/^v/i, "");
      }
      releaseTitle = rel.name || rel.tag_name || null;
      releaseNotes = typeof rel.body === "string" ? rel.body : "";
      if (rel.html_url) {
        try {
          releaseUrl = assertAllowedRepoUrl(rel.html_url);
        } catch (_) {}
      }
      downloadAsset = selectWindowsAsset(rel.assets);
    } else if (releaseRes.status !== 404) {
      errors.push(`releases: ${releaseRes.error}`);
    }

    // 2. Recent commits on main
    this._emit(onProgress, "commits", 45, "Consultando commits recientes en main...");
    const commitsRes = await this._fetchRepoJson(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/commits?sha=main&per_page=15`
    );
    if (commitsRes.ok && Array.isArray(commitsRes.data)) {
      anyNetworkOk = true;
      if (commitsRes.data[0] && commitsRes.data[0].sha) {
        remoteCommit = String(commitsRes.data[0].sha).slice(0, 7);
      }
      apiChangelog = commitsRes.data
        .filter((c) => c && c.sha)
        .map((c) => {
          const msg = (c.commit && c.commit.message ? String(c.commit.message) : "").split(/\r?\n/)[0];
          const date =
            c.commit && c.commit.author && c.commit.author.date
              ? String(c.commit.author.date).slice(0, 10)
              : "";
          const author =
            c.commit && c.commit.author && c.commit.author.name
              ? String(c.commit.author.name)
              : "";
          return {
            sha: String(c.sha).slice(0, 7),
            message: msg,
            date,
            author,
          };
        });
    } else {
      errors.push(`commits: ${commitsRes.error}`);
    }

    // 3. Raw package.json on main
    this._emit(onProgress, "version", 65, "Comprobando package.json remoto...");
    const pkgRes = await this._fetchRepoJson(
      `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/package.json`
    );
    if (pkgRes.ok && pkgRes.data && typeof pkgRes.data === "object") {
      anyNetworkOk = true;
      if (pkgRes.data.version && parseSemver(pkgRes.data.version)) {
        rawRemoteVersion = String(pkgRes.data.version).replace(/^v/i, "");
      }
    } else {
      errors.push(`package.json: ${pkgRes.error}`);
    }

    // 4. Git fetch & diff in git mode
    if (this.installMode === "git") {
      this._emit(onProgress, "git", 80, "Sincronizando referencias con origin/main...");
      const fetchRes = await this._runGitAsync(["fetch", "origin", "main", "--quiet"], this.timeoutMs + 5000);
      if (fetchRes.ok) {
        gitFetchOk = true;
        const countRes = await this._runGitAsync(["rev-list", "--left-right", "--count", "HEAD...origin/main"], 8000);
        if (countRes.ok && countRes.stdout) {
          const parts = countRes.stdout.split(/\s+/);
          aheadCount = parseInt(parts[0], 10) || 0;
          behindCount = parseInt(parts[1], 10) || 0;
        }
        if (!remoteCommit) {
          const remoteShaRes = await this._runGitAsync(["rev-parse", "--short", "origin/main"], 8000);
          if (remoteShaRes.ok && remoteShaRes.stdout) {
            remoteCommit = remoteShaRes.stdout;
          }
        }
        if (behindCount > 0) {
          const logRes = await this._runGitAsync(
            ["log", "HEAD..origin/main", "--pretty=format:%h|%s|%cs|%an"],
            8000
          );
          if (logRes.ok && logRes.stdout) {
            gitChangelog = logRes.stdout
              .split(/\r?\n/)
              .filter(Boolean)
              .map((line) => {
                const [sha, message, date, author] = line.split("|");
                return {
                  sha: sha || "",
                  message: message || "",
                  date: date || "",
                  author: author || "",
                };
              });
          }
        }
      } else {
        errors.push(`git fetch: ${fetchRes.stderr}`);
      }
    }

    // Determine best remote version
    let remoteVersion = local.currentVersion;
    if (releaseVersion && rawRemoteVersion) {
      remoteVersion = compareSemver(releaseVersion, rawRemoteVersion) >= 0 ? releaseVersion : rawRemoteVersion;
    } else if (releaseVersion) {
      remoteVersion = releaseVersion;
    } else if (rawRemoteVersion) {
      remoteVersion = rawRemoteVersion;
    }

    const changelog = gitChangelog.length > 0 ? gitChangelog : apiChangelog;
    const checkedAt = new Date().toISOString();

    let ok = true;
    let state = "up_to_date";
    let error = null;

    if (!anyNetworkOk && !gitFetchOk) {
      ok = false;
      state = "error";
      error =
        "No se pudo conectar con GitHub para comprobar actualizaciones. Verifica tu conexión a Internet e inténtalo de nuevo.";
      if (errors.length > 0) {
        error += ` (${errors[0]})`;
      }
    } else if (this.installMode === "git") {
      if (gitFetchOk) {
        state = behindCount > 0 ? "update_available" : "up_to_date";
      } else {
        const versionNewer = compareSemver(rawRemoteVersion || remoteVersion, local.currentVersion) > 0;
        const commitDiffers = Boolean(remoteCommit && local.currentCommit && remoteCommit !== local.currentCommit);
        state = versionNewer || commitDiffers ? "update_available" : "up_to_date";
      }
    } else {
      state = compareSemver(remoteVersion, local.currentVersion) > 0 ? "update_available" : "up_to_date";
    }

    const result = {
      ok,
      state,
      installMode: this.installMode,
      currentVersion: local.currentVersion,
      remoteVersion,
      currentCommit: local.currentCommit,
      remoteCommit,
      behindCount,
      aheadCount,
      dirtyWorkingTree: local.dirtyWorkingTree,
      changelog,
      releaseTitle,
      releaseNotes,
      releaseUrl,
      downloadAsset,
      checkedAt,
      error,
    };

    this._saveCachedCheck(result);

    if (state === "error") {
      this._emit(onProgress, "error", 100, error);
    } else if (state === "update_available") {
      this._emit(onProgress, "done", 100, "Nueva actualización disponible.");
    } else {
      this._emit(onProgress, "done", 100, "La aplicación ya está actualizada.");
    }

    return result;
  }

  async applyUpdate(opts = {}, onProgress) {
    if (this.installMode === "git") {
      return await this._applyGitUpdate(opts, onProgress);
    }
    return await this._applyPackagedUpdate(opts, onProgress);
  }

  async _applyGitUpdate(opts = {}, onProgress) {
    this._emit(onProgress, "check", 10, "Comprobando estado local de Git...");
    const prevShaRes = await this._runGitAsync(["rev-parse", "--short", "HEAD"], 8000);
    const previousCommit = prevShaRes.ok ? prevShaRes.stdout : null;

    const statusRes = await this._runGitAsync(["status", "--porcelain"], 8000);
    const isDirty = statusRes.ok && statusRes.stdout.length > 0;
    let stashCreated = false;

    if (isDirty) {
      if (opts.autoStash === false) {
        return {
          ok: false,
          mode: "git",
          previousCommit,
          updatedToCommit: previousCommit,
          stashCreated: false,
          error:
            "El repositorio tiene cambios locales sin guardar. Activa el respaldo automático (stash) o guarda tus cambios antes de actualizar.",
        };
      }
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const stashMsg = `poe2-autoupdate-backup-${stamp}`;
      this._emit(onProgress, "stash", 25, "Respaldando cambios locales en git stash...");
      const stashRes = await this._runGitAsync(["stash", "push", "-u", "-m", stashMsg], 30000);
      if (!stashRes.ok) {
        return {
          ok: false,
          mode: "git",
          previousCommit,
          updatedToCommit: previousCommit,
          stashCreated: false,
          error: `No se pudieron respaldar los cambios locales: ${stashRes.stderr || "error desconocido"}`,
        };
      }
      stashCreated = !/no local changes to save/i.test(stashRes.stdout);
    }

    this._emit(onProgress, "pull", 50, "Aplicando cambios con git pull --ff-only origin main...");
    const pullRes = await this._runGitAsync(["pull", "--ff-only", "origin", "main"], 90000);
    if (!pullRes.ok) {
      return {
        ok: false,
        mode: "git",
        previousCommit,
        updatedToCommit: previousCommit,
        stashCreated,
        error: `No se pudo completar git pull --ff-only origin main: ${pullRes.stderr || pullRes.stdout || "error desconocido"}`,
      };
    }

    const afterShaRes = await this._runGitAsync(["rev-parse", "--short", "HEAD"], 8000);
    const updatedToCommit = afterShaRes.ok ? afterShaRes.stdout : previousCommit;

    let depsUpdated = false;
    if (previousCommit && updatedToCommit && previousCommit !== updatedToCommit) {
      this._emit(onProgress, "deps_check", 72, "Verificando cambios en package.json...");
      const diffRes = await this._runGitAsync(
        ["diff", "--name-only", previousCommit, updatedToCommit],
        8000
      );
      const changedFiles = diffRes.ok ? diffRes.stdout.split(/\r?\n/).map((f) => f.trim()) : [];
      if (changedFiles.includes("package.json") || changedFiles.includes("package-lock.json")) {
        this._emit(onProgress, "npm_install", 82, "Actualizando dependencias (npm install)...");
        const npmRes = await this._runNpmInstallAsync(180000);
        if (!npmRes.ok) {
          return {
            ok: false,
            mode: "git",
            previousCommit,
            updatedToCommit,
            stashCreated,
            error: `El repositorio se actualizó, pero falló npm install: ${npmRes.stderr || npmRes.stdout}`,
          };
        }
        depsUpdated = true;
      }
    }

    this.currentVersion = this._readLocalVersion();
    const message = stashCreated
      ? `Actualizado de ${previousCommit || "?"} a ${updatedToCommit || "?"} (cambios locales respaldados en git stash)${depsUpdated ? " con dependencias actualizadas" : ""}.`
      : `Actualizado de ${previousCommit || "?"} a ${updatedToCommit || "?"}${depsUpdated ? " con dependencias actualizadas" : ""}.`;

    this._emit(onProgress, "done", 100, message);
    return {
      ok: true,
      mode: "git",
      previousCommit,
      updatedToCommit,
      stashCreated,
      needsReload: true,
      message,
    };
  }

  async _applyPackagedUpdate(opts = {}, onProgress) {
    const cached = this._readCachedCheck();
    const asset = opts.downloadAsset || (cached && cached.downloadAsset) || null;
    if (!asset || !asset.url) {
      return {
        ok: false,
        mode: "packaged",
        error: "No se encontró ningún instalador (.exe) en la última release de GitHub.",
      };
    }

    let safeUrl;
    try {
      safeUrl = assertAllowedRepoUrl(asset.url, true);
    } catch (err) {
      return { ok: false, mode: "packaged", error: err.message };
    }

    const fallbackName = path.basename(new URL(safeUrl).pathname || "");
    const safeFileName = sanitizeExeFileName(asset.name || fallbackName);
    if (!safeFileName) {
      return {
        ok: false,
        mode: "packaged",
        error: "El asset seleccionado no es un archivo instalador .exe válido.",
      };
    }

    const targetDir = opts.tempDir || this.tempDir || os.tmpdir();
    try {
      fs.mkdirSync(targetDir, { recursive: true });
    } catch (err) {
      return {
        ok: false,
        mode: "packaged",
        error: `No se pudo preparar la carpeta temporal: ${err.message}`,
      };
    }

    const filePath = path.join(targetDir, safeFileName);
    if (typeof this.fetchImpl !== "function") {
      return { ok: false, mode: "packaged", error: "fetch no está disponible para descargar el instalador." };
    }

    this._emit(onProgress, "download_start", 5, `Descargando ${safeFileName}...`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.downloadTimeoutMs);

    try {
      const res = await this.fetchImpl(safeUrl, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "PoE2DesktopBuildPlanner/2.0 (App-Updater)",
        },
      });
      if (res && res.url) {
        assertAllowedRepoUrl(res.url, true);
      }
      if (!res.ok) {
        return {
          ok: false,
          mode: "packaged",
          error: `Error HTTP ${res.status} al descargar el instalador.`,
        };
      }

      const totalBytes = Number(res.headers && res.headers.get ? res.headers.get("content-length") : 0) || Number(asset.size) || 0;
      let receivedBytes = 0;

      await new Promise((resolve, reject) => {
        const out = fs.createWriteStream(filePath);
        out.on("error", reject);

        const finishWrite = () => {
          out.end(() => resolve());
        };

        if (res.body && typeof res.body.getReader === "function") {
          const reader = res.body.getReader();
          const pump = () => {
            reader
              .read()
              .then(({ done, value }) => {
                if (done) {
                  finishWrite();
                  return;
                }
                const buf = Buffer.from(value);
                receivedBytes += buf.length;
                const percent =
                  totalBytes > 0
                    ? Math.min(92, Math.max(5, Math.round((receivedBytes / totalBytes) * 88) + 4))
                    : 50;
                this._emit(
                  onProgress,
                  "downloading",
                  percent,
                  `Descargando ${safeFileName}... (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB)`,
                  { receivedBytes, totalBytes }
                );
                if (!out.write(buf)) {
                  out.once("drain", pump);
                } else {
                  pump();
                }
              })
              .catch((err) => {
                out.destroy();
                reject(err);
              });
          };
          pump();
        } else {
          res
            .arrayBuffer()
            .then((ab) => {
              const buf = Buffer.from(ab);
              receivedBytes = buf.length;
              out.write(buf);
              finishWrite();
            })
            .catch((err) => {
              out.destroy();
              reject(err);
            });
        }
      });

      const stats = fs.statSync(filePath);
      if (!stats || stats.size <= 0) {
        try {
          fs.unlinkSync(filePath);
        } catch (_) {}
        return {
          ok: false,
          mode: "packaged",
          error: "El instalador descargado está vacío (0 bytes).",
        };
      }

      this._emit(onProgress, "launch", 95, "Ejecutando instalador...");
      const opener = typeof opts.openPath === "function" ? opts.openPath : this.openPath;
      if (opener) {
        const openErr = await opener(filePath);
        if (openErr && typeof openErr === "string" && openErr.trim().length > 0) {
          return {
            ok: false,
            mode: "packaged",
            filePath,
            error: `No se pudo abrir el instalador: ${openErr}`,
          };
        }
      }

      const message = `Instalador descargado y abierto correctamente: ${filePath}`;
      this._emit(onProgress, "done", 100, message);
      return {
        ok: true,
        mode: "packaged",
        filePath,
        message,
      };
    } catch (err) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (_) {}
      const msg =
        err && err.name === "AbortError"
          ? "La descarga del instalador superó el tiempo máximo de espera."
          : err && err.message
          ? err.message
          : String(err);
      return { ok: false, mode: "packaged", error: msg };
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = {
  AppUpdater,
  assertAllowedRepoUrl,
  compareSemver,
  REPO_OWNER,
  REPO_NAME,
};
