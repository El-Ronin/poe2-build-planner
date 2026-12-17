"use strict";

const { GGG_ENDPOINTS, fetchOfficial } = require("./ggg-client");
const { extractPatchThreadsFromForumHtml, parsePatchNotesHtml } = require("./patch-parser");

function pairTradeItemsEnEs(enData, esData) {
  const extraSkills = [];
  const extraSupports = [];
  const extraBases = [];
  const extraUniques = [];

  const enResult = Array.isArray(enData && enData.result) ? enData.result : [];
  const esResult = Array.isArray(esData && esData.result) ? esData.result : [];

  const esGroupById = new Map(esResult.map((g) => [g.id, g]));

  for (const grp of enResult) {
    const esGrp = esGroupById.get(grp.id);
    const esEntries = Array.isArray(esGrp && esGrp.entries) ? esGrp.entries : [];
    const entries = Array.isArray(grp.entries) ? grp.entries : [];
    const grpId = String(grp.id || "").toLowerCase();

    const uncutSkillIdx =
      grpId === "gem"
        ? entries.findIndex((x) => String(x.type || x.name || "") === "Uncut Skill Gem")
        : -1;
    const uncutSupportIdx =
      grpId === "gem"
        ? entries.findIndex((x) => String(x.type || x.name || "") === "Uncut Support Gem")
        : -1;

    for (let i = 0; i < entries.length; i++) {
      const enEntry = entries[i];
      const esEntry = esEntries[i] || enEntry;
      const nameEn = enEntry.name || enEntry.type || enEntry.text || "";
      const nameEs = esEntry.name || esEntry.type || esEntry.text || nameEn;
      if (!nameEn) continue;
      if (/^Uncut\s+(Spirit|Skill|Support)\s+Gem/i.test(nameEn)) continue;

      const isUnique = Boolean(enEntry.flags && enEntry.flags.unique);
      const id = `ggg_${grpId}_${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;

      if (isUnique) {
        extraUniques.push({
          id,
          nameEn,
          nameEs,
          baseTypeEn: enEntry.type || "",
          baseTypeEs: esEntry.type || enEntry.type || "",
          category: grpId,
          source: "ggg-trade2",
        });
      } else if (grpId.includes("gem") || grpId === "gems") {
        const isSup =
          (uncutSkillIdx >= 0 && i > uncutSkillIdx) ||
          (uncutSupportIdx >= 0 && i > uncutSupportIdx) ||
          nameEn.toLowerCase().includes("support") ||
          (enEntry.disc || "").includes("support");
        if (isSup) {
          extraSupports.push({
            id,
            familyId: id,
            nameEn,
            nameEs,
            color: "green",
            source: "ggg-trade2",
          });
        } else {
          extraSkills.push({
            id,
            nameEn,
            nameEs,
            kind: uncutSkillIdx >= 0 && i < uncutSkillIdx && i < 151 ? "spirit" : "active",
            color: "green",
            source: "ggg-trade2",
          });
        }
      } else {
        extraBases.push({
          id,
          nameEn,
          nameEs,
          category: grpId,
          source: "ggg-trade2",
        });
      }
    }
  }

  return {
    itemsEn: enResult.reduce((acc, g) => acc + (g.entries ? g.entries.length : 0), 0),
    itemsEs: esResult.reduce((acc, g) => acc + (g.entries ? g.entries.length : 0), 0),
    extraSkills,
    extraSupports,
    extraBases,
    extraUniques,
  };
}

function pairTradeStatsEnEs(enData, esData) {
  const extraStats = [];
  const enResult = Array.isArray(enData && enData.result) ? enData.result : [];
  const esResult = Array.isArray(esData && esData.result) ? esData.result : [];
  const esById = new Map();
  for (const grp of esResult) {
    for (const e of grp.entries || []) {
      esById.set(e.id, e.text);
    }
  }
  let countEn = 0;
  let countEs = 0;
  for (const grp of enResult) {
    const kind = String(grp.id || "explicit");
    for (const e of grp.entries || []) {
      countEn++;
      const textEs = esById.get(e.id) || e.text;
      if (esById.has(e.id)) countEs++;
      extraStats.push({
        id: e.id,
        kind,
        nameEn: e.text,
        nameEs: textEs,
      });
    }
  }
  return { statsEn: countEn, statsEs: countEs, extraStats };
}

class SyncService {
  constructor(storage) {
    this.storage = storage;
  }

  async syncFromOfficialGgg() {
    const logs = [];
    const prevCache = this.storage.loadPatchCache();
    const nextCache = Object.assign({}, prevCache, {
      lastCheckedAt: new Date().toISOString(),
    });
    const overlay = Object.assign({}, prevCache.catalogOverlay || {});
    let anySuccess = false;
    let treeDataUpdated = null;

    // 1. Official Skill Tree GitHub Repo
    logs.push({ step: "Árbol Pasivo (github.com/grindinggear/poe2-skilltree-export)", url: GGG_ENDPOINTS.treeCommits, status: "checking" });
    const commitRes = await fetchOfficial(GGG_ENDPOINTS.treeCommits, { accept: "application/vnd.github+json" });
    if (commitRes.ok) {
      anySuccess = true;
      try {
        const commits = JSON.parse(commitRes.body);
        const latest = Array.isArray(commits) && commits[0] ? commits[0] : null;
        if (latest && latest.sha) {
          const changed = prevCache.treeCommitSha && prevCache.treeCommitSha !== latest.sha;
          nextCache.treeCommitSha = latest.sha;
          nextCache.treeUpdatedAt = latest.commit && latest.commit.committer ? latest.commit.committer.date : new Date().toISOString();
          logs[logs.length - 1].status = changed ? "updated" : "ok";
          logs[logs.length - 1].detail = `Commit ${latest.sha.slice(0, 7)}`;

          if (changed || !prevCache.treeCommitSha) {
            const rawTreeRes = await fetchOfficial(GGG_ENDPOINTS.treeDataRaw);
            if (rawTreeRes.ok && rawTreeRes.body.length > 100000) {
              try {
                const parsedTree = JSON.parse(rawTreeRes.body);
                if (parsedTree && parsedTree.nodes) {
                  this.storage.writeJsonAtomic("tree-override.json", parsedTree);
                  treeDataUpdated = true;
                  logs.push({ step: "Descarga data.json oficial del Árbol", url: GGG_ENDPOINTS.treeDataRaw, status: "updated", detail: `${Object.keys(parsedTree.nodes).length} nodos` });
                }
              } catch (_) {}
            }
          }
        }
      } catch (err) {
        logs[logs.length - 1].status = "warn";
        logs[logs.length - 1].detail = err.message;
      }
    } else {
      logs[logs.length - 1].status = "offline";
      logs[logs.length - 1].detail = commitRes.error;
    }

    // 2. Official Trade2 Items (EN + ES)
    logs.push({ step: "Catálogo de Gemas/Ítems/Únicos (pathofexile.com/api/trade2/data/items)", url: GGG_ENDPOINTS.tradeItemsEn, status: "checking" });
    const [itemsEnRes, itemsEsRes] = await Promise.all([
      fetchOfficial(GGG_ENDPOINTS.tradeItemsEn),
      fetchOfficial(GGG_ENDPOINTS.tradeItemsEs),
    ]);
    if (itemsEnRes.ok) {
      anySuccess = true;
      try {
        const enJson = JSON.parse(itemsEnRes.body);
        const esJson = itemsEsRes.ok ? JSON.parse(itemsEsRes.body) : enJson;
        const paired = pairTradeItemsEnEs(enJson, esJson);
        Object.assign(overlay, paired);
        logs[logs.length - 1].status = "ok";
        logs[logs.length - 1].detail = `${paired.itemsEn} entradas EN / ${paired.itemsEs} ES`;
      } catch (err) {
        logs[logs.length - 1].status = "warn";
        logs[logs.length - 1].detail = err.message;
      }
    } else {
      logs[logs.length - 1].status = "offline";
      logs[logs.length - 1].detail = itemsEnRes.error;
    }

    // 3. Official Trade2 Stats (EN + ES)
    logs.push({ step: "Diccionario de Estadísticas (pathofexile.com/api/trade2/data/stats)", url: GGG_ENDPOINTS.tradeStatsEn, status: "checking" });
    const [statsEnRes, statsEsRes] = await Promise.all([
      fetchOfficial(GGG_ENDPOINTS.tradeStatsEn),
      fetchOfficial(GGG_ENDPOINTS.tradeStatsEs),
    ]);
    if (statsEnRes.ok) {
      anySuccess = true;
      try {
        const enJson = JSON.parse(statsEnRes.body);
        const esJson = statsEsRes.ok ? JSON.parse(statsEsRes.body) : enJson;
        const pairedStats = pairTradeStatsEnEs(enJson, esJson);
        overlay.statsEn = pairedStats.statsEn;
        overlay.statsEs = pairedStats.statsEs;
        overlay.extraStats = pairedStats.extraStats;
        logs[logs.length - 1].status = "ok";
        logs[logs.length - 1].detail = `${pairedStats.statsEn} modificadores EN/ES`;
      } catch (err) {
        logs[logs.length - 1].status = "warn";
        logs[logs.length - 1].detail = err.message;
      }
    } else {
      logs[logs.length - 1].status = "offline";
      logs[logs.length - 1].detail = statsEnRes.error;
    }

    // 4. Official GGG Patch Notes Forum
    logs.push({ step: "Notas de Parche Oficiales (pathofexile.com/forum/view-forum/patch-notes)", url: GGG_ENDPOINTS.forumPatchNotesEn, status: "checking" });
    const forumRes = await fetchOfficial(GGG_ENDPOINTS.forumPatchNotesEn);
    if (forumRes.ok) {
      anySuccess = true;
      const threads = extractPatchThreadsFromForumHtml(forumRes.body);
      if (threads.length > 0) {
        const latestThread = threads[0];
        const threadRes = await fetchOfficial(latestThread.url);
        if (threadRes.ok) {
          const parsed = parsePatchNotesHtml(threadRes.body, latestThread.title, latestThread.url);
          nextCache.patchVersion = parsed.patchVersion;
          nextCache.patchTitle = parsed.patchTitle;
          nextCache.patchUrl = parsed.patchUrl;
          nextCache.patchDate = new Date().toISOString();
          nextCache.changelog = parsed.changelog;
          overlay.deltas = parsed.deltas;
          logs[logs.length - 1].status = "updated";
          logs[logs.length - 1].detail = `${parsed.patchTitle} (${parsed.changelog.length} cambios)`;
        } else {
          logs[logs.length - 1].status = "warn";
          logs[logs.length - 1].detail = threadRes.error;
        }
      } else {
        logs[logs.length - 1].status = "warn";
        logs[logs.length - 1].detail = "Foro accesible pero sin hilos de parche legibles (posible protección anti-bot).";
      }
    } else {
      logs[logs.length - 1].status = "offline";
      logs[logs.length - 1].detail = forumRes.error;
    }

    nextCache.catalogOverlay = overlay;
    nextCache.lastSyncLogs = logs;
    this.storage.savePatchCache(nextCache);

    return {
      ok: anySuccess,
      offlineOrBlocked: !anySuccess,
      treeUpdated: Boolean(treeDataUpdated),
      patchCache: nextCache,
      logs,
    };
  }
}

module.exports = { SyncService, pairTradeItemsEnEs, pairTradeStatsEnEs };
