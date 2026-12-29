(function (global) {
  "use strict";

  function initDesktopController() {
    if (!global.Poe2Planner || !global.Poe2PlannerCore) return;
    global.__poe2V2Managed = true;
    const capturedErrors = [];
    window.addEventListener("error", (ev) => {
      capturedErrors.push(ev.message || "Window error");
    });
    window.addEventListener("unhandledrejection", (ev) => {
      capturedErrors.push(String(ev.reason || "Unhandled rejection"));
    });
    const { engine, renderer } = global.Poe2Planner;
    const i18n = global.Poe2I18n;
    const codec = global.Poe2CodecV2;
    const gemFilter = global.Poe2GemFilter || null;
    const gemEngine = global.Poe2GemEngine;
    const itemEngine = global.Poe2ItemEngine;
    const calcEngine = global.Poe2CalcEngine;
    const validatorEngine = global.Poe2ValidatorEngine;
    const BuildAPI = global.Poe2BuildAPI;

    const catalog = new global.Poe2CatalogManager(global.POE2_SEED_CATALOG, null);
    const buildApi = new BuildAPI(engine, catalog);
    const desktop = global.poe2Desktop || null;

    let library = { version: 2, activeBuildId: null, builds: [] };
    let session = { activeBuildId: null, activeTab: "tree", langMode: "dual", viewOnly: false };
    let patchCache = {
      patchVersion: (global.POE2_SEED_CATALOG.samplePatch && global.POE2_SEED_CATALOG.samplePatch.patchVersion) || "Seed 0.2.x",
      patchTitle: (global.POE2_SEED_CATALOG.samplePatch && global.POE2_SEED_CATALOG.samplePatch.patchTitle) || "Base Local",
      changelog: (global.POE2_SEED_CATALOG.samplePatch && global.POE2_SEED_CATALOG.samplePatch.changelog) || [],
      lastSyncLogs: [],
    };
    let activeBuildObj = null;
    let currentView = "tree";
    let selectedSlotId = "weapon1_main";
    let calcSetMode = "set1";
    let libFilterText = "";
    let patchSyncLogs = [];

    // Item editor live filter state (reset when switching slots)
    let specItemSearch = "";
    let specItemTypeFilter = "all";

    // Gem Explorer state
    let gemExplorerOpen = false;
    let gemExplorerTarget = null; // null | { gidx, sidx: null | number (-1 = append support) }
    const gemExplorerFilters = {
      category: "all",
      color: "all",
      branch: "all",
      damageType: "all",
      weapon: "all",
      tag: "all",
      onlyCompatible: false,
      query: "",
    };

    // Tree Jewels drawer focus state
    let focusedJewelSocketId = null;

    // App Updater state
    const appUpdateState = {
      info: null,
      checkResult: null,
      checking: false,
      applying: false,
      confirmPending: false,
      progress: null,
      applyResult: null,
      unsubscribeProgress: null,
    };

    const esc = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    function showToast(msg, ms = 2600) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.remove("hidden");
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => el.classList.add("hidden"), ms);
    }

    async function copyTextToClipboard(text, toastMsg = "Copiado al portapapeles.") {
      try {
        await navigator.clipboard.writeText(text);
        showToast(toastMsg);
        return true;
      } catch (_) {
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
          showToast(toastMsg);
          return true;
        } catch (__) {
          showToast("No se pudo copiar al portapapeles.");
          return false;
        }
      }
    }

    function getAiExportOptions() {
      const scopeEl = document.getElementById("aiExportScopeSelect");
      const incCodeEl = document.getElementById("aiIncludeCodeCheck");
      const incV2El = document.getElementById("includeV2SpecCheck");
      return {
        langMode: session.langMode || "dual",
        scope: scopeEl && scopeEl.value === "all" ? "all" : "active",
        includeCode: Boolean(incCodeEl && incCodeEl.checked),
        includeV2Spec: Boolean(incV2El && incV2El.checked),
      };
    }

    function refreshAiPromptOutput() {
      const promptEl = document.getElementById("aiPromptOutput");
      if (!promptEl || !activeBuildObj) return;
      promptEl.value = buildApi.exportAiReadableBuild(activeBuildObj, getAiExportOptions());
    }

    function renderRedDot(issues, large = false) {
      if (!issues || issues.length === 0) return "";
      const payload = esc(JSON.stringify(issues.map((i) => i.detail || i.shortLabel)));
      return `<span class="req-dot${large ? " req-dot-lg" : ""}" data-req-issues="${payload}"></span>`;
    }

    // =========================================================================
    // GEM VISUAL HELPERS (COLOR/HYBRID ORBS & CARVING BRANCH BADGES)
    // =========================================================================
    function getBranchPillClass(branchInfo) {
      if (!branchInfo || !branchInfo.id) return "";
      const id = String(branchInfo.id);
      if (id === "spirit") return "branch-spirit";
      if (id === "occult") return "branch-occult";
      if (id === "elemental") return "branch-elemental";
      if (id === "warcry") return "branch-warcry";
      if (id === "granted") return "branch-granted";
      if (id === "sup_str") return "branch-sup-str";
      if (id === "sup_dex") return "branch-sup-dex";
      if (id === "sup_int") return "branch-sup-int";
      return "";
    }

    function renderGemOrb(gemDef, isSupport = false) {
      if (!gemDef) return `<span class="gem-orb orb-green" title=""></span>`;
      if (gemFilter) {
        const orbCls = gemFilter.getGemOrbClass(gemDef);
        const attrLbl = gemFilter.getGemAttrLabel(gemDef, session.langMode);
        return `<span class="${esc(orbCls)}" title="${esc(attrLbl)}"></span>`;
      }
      const c = gemDef.color || "green";
      return `<span class="gem-orb orb-${esc(c)}" title="${esc(isSupport ? "Asistencia" : "Gema")}"></span>`;
    }

    function renderBranchPill(gemDef, isSupport = false) {
      if (!gemDef || !gemFilter) return "";
      const info = gemFilter.getGemBranchInfo(gemDef, isSupport, session.langMode);
      if (!info || !info.label) return "";
      const extraCls = getBranchPillClass(info);
      return `<span class="branch-pill${extraCls ? ` ${extraCls}` : ""}" title="${esc(info.label)}">${esc(info.label)}</span>`;
    }

    function formatGemOpt(gemDef, opts = {}) {
      if (gemFilter) {
        return gemFilter.formatGemSelectOption(gemDef, {
          isSupport: Boolean(opts.isSupport),
          langMode: session.langMode,
          compatOk: opts.compatOk,
        });
      }
      const base = i18n.formatName(gemDef, session.langMode);
      const prefix = typeof opts.compatOk === "boolean" ? (opts.compatOk ? "✓ " : "⚠ ") : "";
      const sp = !opts.isSupport && gemDef.spiritCost ? ` [${gemDef.spiritCost} Esp]` : "";
      return `${prefix}${base}${sp}`;
    }

    function stripRawColorSuffix(text) {
      return String(text || "").replace(/\s*\(\s*(?:GREEN|BLUE|RED)\s*\)/gi, "").trim();
    }

    function getActiveStage() {
      if (!activeBuildObj || !activeBuildObj.stages.length) return null;
      const idx = Math.max(0, Math.min(activeBuildObj.stages.length - 1, activeBuildObj.activeStage || 0));
      activeBuildObj.activeStage = idx;
      return activeBuildObj.stages[idx];
    }

    function evaluateCurrent(setMode = calcSetMode) {
      const stage = getActiveStage();
      if (!stage) return null;
      buildApi.syncStageTreeFromEngine(stage);
      const calc = calcEngine.calculateStageWithRules(engine, stage, catalog, activeBuildObj.combatCfg, setMode);
      const val = validatorEngine.validateStage(engine, stage, catalog, calc, setMode);
      return { stage, calc, val };
    }

    function syncActiveBuildToLibrary(saveToDisk = true, precomputedEv = null) {
      if (!activeBuildObj) return;
      const stage = getActiveStage();
      if (stage) buildApi.syncStageTreeFromEngine(stage);

      const code = codec.encodeBuildV2(activeBuildObj);
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const ev =
        precomputedEv && calcSetMode === "set1"
          ? precomputedEv
          : precomputedEv && precomputedEv.calc && precomputedEv.val
          ? precomputedEv
          : evaluateCurrent("set1");
      const entryId = library.activeBuildId || `bld_${Date.now().toString(36)}`;
      library.activeBuildId = entryId;

      const idx = library.builds.findIndex((b) => b.id === entryId);
      const prev = idx >= 0 ? library.builds[idx] : {};
      const record = {
        id: entryId,
        name: activeBuildObj.meta.n || `${cls.name} Build`,
        className: cls.name,
        ascName: asc ? asc.name : "Base",
        level: stage ? stage.l : 100,
        stagesCount: activeBuildObj.stages.length,
        mainSkill: ev && ev.calc.mainSkillDps ? ev.calc.mainSkillDps.name : "—",
        totalDps: ev && ev.calc.mainSkillDps ? ev.calc.mainSkillDps.totalDps : 0,
        issuesCount: ev ? ev.val.issues.length : 0,
        createdAt: prev.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        code,
      };
      if (idx >= 0) library.builds[idx] = record;
      else library.builds.unshift(record);

      if (saveToDisk) {
        persistState();
      }
    }

    function persistState() {
      try {
        localStorage.setItem("poe2_library_v2", JSON.stringify(library));
        localStorage.setItem("poe2_session_v2", JSON.stringify(session));
        localStorage.setItem("poe2_patch_cache_v2", JSON.stringify(patchCache));
      } catch (_) {}
      if (desktop) {
        desktop.saveLibrary(library);
        desktop.saveSession(session);
      }
      const stEl = document.getElementById("saveStatusText");
      if (stEl) stEl.textContent = "✓ Guardado en memoria";
    }

    function loadBuildIntoEditor(recordOrObj, preferredId = null) {
      let decoded;
      if (typeof recordOrObj === "string") {
        decoded = codec.decodeAnyBuild(recordOrObj);
      } else if (recordOrObj && recordOrObj.code) {
        decoded = codec.decodeAnyBuild(recordOrObj.code);
        preferredId = recordOrObj.id;
      } else {
        decoded = codec.normalizeBuildV2(recordOrObj);
      }

      activeBuildObj = decoded;
      library.activeBuildId = preferredId || library.activeBuildId || `bld_${Date.now().toString(36)}`;
      session.activeBuildId = library.activeBuildId;

      const stage = getActiveStage();
      buildApi.applyStageTreeToEngine(stage);

      if (global.Poe2Planner.populateClassSelect) global.Poe2Planner.populateClassSelect();
      if (global.Poe2Planner.populateAscendancySelect) global.Poe2Planner.populateAscendancySelect();

      const classSelect = document.getElementById("classSelect");
      const ascSelect = document.getElementById("ascendancySelect");
      if (classSelect) {
        classSelect.value = String(engine.state.classIndex);
        if (ascSelect) {
          ascSelect.value = engine.state.ascendancyId || "";
        }
      }
      engine.state.buildName = activeBuildObj.meta.n || "";
      engine.state.buildSkills = activeBuildObj.meta.sk || "";
      engine.state.aiGoal = activeBuildObj.meta.g || "full_build";
      engine.state.aiNotes = activeBuildObj.meta.nt || "";

      renderer.centerOnClassStart();
      renderer.needsRender = true;
      refreshAllViews(true);
    }

    // =========================================================================
    // CENTRALIZED READ-ONLY / EDIT MODE ENFORCEMENT
    // =========================================================================
    function applyLockState(el, locked, useReadOnly = false) {
      if (!el) return;
      if (useReadOnly && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && el.type !== "checkbox") {
        el.readOnly = locked;
        el.classList.toggle("locked-control", locked);
      } else {
        el.disabled = locked;
        el.classList.toggle("locked-control", locked);
      }
    }

    function syncReadOnlyControls() {
      const locked = Boolean(session.viewOnly);
      const appEl = document.getElementById("app");
      if (appEl) appEl.classList.toggle("is-view-only", locked);
      if (document.body) document.body.classList.toggle("is-view-only", locked);

      // Toggle button
      const voBtn = document.getElementById("viewEditToggleBtn");
      if (voBtn) {
        voBtn.classList.remove("mode-edit", "mode-view", "active");
        if (locked) {
          voBtn.classList.add("mode-view");
          voBtn.textContent = "🔒 SOLO LECTURA";
          voBtn.title = "Modo Solo Lectura activo — haz clic para activar edición";
        } else {
          voBtn.classList.add("mode-edit");
          voBtn.textContent = "✏️ MODO EDICIÓN";
          voBtn.title = "Modo Edición activo — haz clic para bloquear en Solo Lectura";
        }
      }

      // Banner below subbar
      const banner = document.getElementById("readOnlyBanner");
      if (banner) banner.classList.toggle("hidden", !locked);

      // Global topbar/subbar/tree mutable controls
      [
        "classSelect",
        "ascendancySelect",
        "levelInput",
        "questInput",
        "ascMaxSelect",
        "spiritBaseSelect",
        "addStageBtn",
        "cloneStageBtn",
        "renameStageBtn",
        "deleteStageBtn",
        "resetTreeBtn",
        "autoAttrSelect",
      ].forEach((id) => applyLockState(document.getElementById(id), locked));

      document.querySelectorAll(".mode-btn").forEach((el) => applyLockState(el, locked));

      // Gems tab mutable controls (keep explorer toggle/filters/search & skill/support search buttons enabled!)
      const viewGems = document.getElementById("view-gems");
      if (viewGems) {
        viewGems
          .querySelectorAll(
            "#addSkillGemBtn, .gem-skill-select, .gem-enable-chk, .gem-lvl-inp, .gem-qual-inp, .gem-sock-sel, .gem-set-sel, .gem-main-btn, .gem-del-btn, .sup-enable-chk, .sup-select, .sup-del-btn, .sup-add-btn"
          )
          .forEach((el) => applyLockState(el, locked));
      }

      // Items tab mutable controls (keep slot-btn, specItemSearchInp, specItemTypeFilter, jumpToTreeJewelsBtn unlocked!)
      const viewItems = document.getElementById("view-items");
      if (viewItems) {
        viewItems
          .querySelectorAll(
            "#addPrioBtn, .prio-stat-sel, .prio-label-inp, .prio-val-inp, .prio-up-btn, .prio-dn-btn, .prio-del-btn, #clearSpecItemBtn, #specRaritySel, #specBaseSel, #specUniqueSel, .add-affix-btn, .spec-affix-sel, .spec-affix-val, .spec-affix-del, #addRuneBtn, .rune-sel, .rune-del-btn, #amuletAnointSelect, .add-jewel-btn, .del-jewel-btn, .jewel-rarity-sel, .jewel-base-sel, .jewel-unique-sel, .jmod-sel, .jmod-val, .add-jmod-btn, .del-jmod-btn"
          )
          .forEach((el) => applyLockState(el, locked));
      }

      // Tree Jewels Drawer mutable controls (keep close, go-items, and center buttons unlocked!)
      const jewelsDrawer = document.getElementById("treeJewelsDrawer");
      if (jewelsDrawer) {
        jewelsDrawer
          .querySelectorAll(
            "#drawerAddJewelBtn, .del-jewel-btn, .jewel-rarity-sel, .jewel-base-sel, .jewel-unique-sel, .jmod-sel, .jmod-val, .add-jmod-btn, .del-jmod-btn"
          )
          .forEach((el) => applyLockState(el, locked));
      }

      // Overview tab notes textarea
      const ovNotes = document.getElementById("ovStageNotesInp");
      if (ovNotes) applyLockState(ovNotes, locked, true);

      // Export tab metadata & import controls (keep copy/download/AI export options unlocked!)
      ["buildNameInput", "buildSkillsInput", "aiNotesInput", "importCodeInput"].forEach((id) =>
        applyLockState(document.getElementById(id), locked, true)
      );
      ["aiGoalSelect", "importCodeBtn", "saveBuildBtn", "saveBuildCopyBtn"].forEach((id) =>
        applyLockState(document.getElementById(id), locked)
      );
      ["aiExportScopeSelect", "aiIncludeCodeCheck", "includeV2SpecCheck", "copyAiPromptBtn", "downloadMdBtn", "ovExportAiBtn"].forEach((id) =>
        applyLockState(document.getElementById(id), false)
      );
    }

    function detectImpactsForActiveBuild() {
      const chg = patchCache && Array.isArray(patchCache.changelog) ? patchCache.changelog : [];
      if (!activeBuildObj || chg.length === 0) return [];
      const hits = [];
      const treeNodes = engine.nodes || {};
      const norm = (s) => i18n.normalizeSearch(s);

      for (const st of activeBuildObj.stages || []) {
        const terms = [];
        for (const nid of [...(st.tree.m || []), ...(st.tree.s1 || []), ...(st.tree.s2 || []), ...(st.tree.as || [])]) {
          const n = treeNodes[String(nid)];
          if (n && n.name && (n.isNotable || n.isKeystone || n.ascendancyId)) {
            terms.push({ cat: "Árbol/Ascendencia", name: n.name });
          }
        }
        for (const grp of (st.gems && st.gems.groups) || []) {
          const sk = catalog.getSkill(grp.skillId);
          if (sk) terms.push({ cat: "Gema", name: sk.nameEn }, { cat: "Gema", name: sk.nameEs });
          for (const sup of grp.supports || []) {
            const sp = catalog.getSupport(sup.id);
            if (sp) terms.push({ cat: "Asistencia", name: sp.nameEn }, { cat: "Asistencia", name: sp.nameEs });
          }
        }
        for (const slot of Object.values((st.items && st.items.slots) || {})) {
          if (slot && slot.specific && slot.specific.uniqueId) {
            const u = catalog.getUniqueItem(slot.specific.uniqueId);
            if (u) terms.push({ cat: "Único", name: u.nameEn });
          }
        }

        const seen = new Set();
        for (const c of chg) {
          const nt = norm(c.text);
          for (const t of terms) {
            const k = norm(t.name);
            if (k.length < 4) continue;
            if (nt.includes(k) && !seen.has(`${st.name}|${t.name}|${c.text}`)) {
              seen.add(`${st.name}|${t.name}|${c.text}`);
              hits.push({ stage: st.name, cat: t.cat, name: t.name, text: c.text });
            }
          }
        }
      }
      return hits;
    }

    function updateGlobalBars(ev) {
      if (!ev) return;
      const { stage, calc, val } = ev;
      const b = engine.getBudget();

      document.getElementById("activeBuildLabel").textContent = activeBuildObj.meta.n || "Sin título";
      document.getElementById("spiritBaseSelect").value = String(stage.spBase ?? 100);
      document.getElementById("levelInput").value = String(stage.l || 100);
      document.getElementById("questInput").value = String(stage.q ?? 24);
      document.getElementById("ascMaxSelect").value = String(stage.am ?? 8);

      document.getElementById("hudPassiveCount").textContent = `${b.totalUsed} / ${b.maxTotalPoints}`;
      document.getElementById("hudSet1Count").textContent = `${b.set1Spent} / ${b.maxWeaponSetPoints}`;
      document.getElementById("hudSet2Count").textContent = `${b.set2Spent} / ${b.maxWeaponSetPoints}`;
      document.getElementById("hudAscCount").textContent = `${b.ascSpent} / ${b.maxAscendancyPoints}`;
      document.getElementById("hudPassivePill").classList.toggle("over-cap", b.totalUsed > b.maxTotalPoints);
      document.getElementById("hudAscPill").classList.toggle("over-cap", b.ascSpent > b.maxAscendancyPoints);

      document.getElementById("hudAttrSummary").textContent = `${calc.attributes.totalStr} / ${calc.attributes.totalDex} / ${calc.attributes.totalInt}`;
      const spPill = document.getElementById("hudSpiritPill");
      document.getElementById("hudSpiritSummary").textContent = `${calc.spirit.reservedActive} / ${calc.spirit.max}`;
      spPill.classList.toggle("over-cap", calc.spirit.reservedActive > calc.spirit.max);
      document.getElementById("hudDpsSummary").textContent = calc.mainSkillDps ? calc.mainSkillDps.totalDps.toLocaleString() : "0";

      const warnBtn = document.getElementById("hudWarningsPill");
      if (val.issues.length === 0) {
        warnBtn.className = "warnings-pill ok";
        warnBtn.textContent = "✅ 0 avisos";
      } else {
        warnBtn.className = "warnings-pill has-issues";
        warnBtn.innerHTML = `<span class="req-dot"></span> ${val.issues.length} aviso(s)`;
      }

      // Tab red dots
      document.getElementById("dotTabTree").classList.toggle("hidden", val.byTab.tree === 0);
      document.getElementById("dotTabGems").classList.toggle("hidden", val.byTab.gems === 0);
      document.getElementById("dotTabItems").classList.toggle("hidden", val.byTab.items === 0);
      document.getElementById("dotTabStats").classList.toggle("hidden", val.byTab.stats === 0);
      document.getElementById("dotTabOverview").classList.toggle("hidden", val.issues.length === 0);

      // Jewels drawer toggle counter
      const jCount = ((stage.items && stage.items.jewels) || []).length;
      const sCount = ((calc.treeAgg && calc.treeAgg.jewelSockets) || []).length;
      const jToggleBtn = document.getElementById("jewelsDrawerToggleBtn");
      if (jToggleBtn) jToggleBtn.textContent = `💠 Joyas (${jCount}/${sCount})`;
      const jDrawerMeta = document.getElementById("treeJewelsDrawerMeta");
      if (jDrawerMeta) jDrawerMeta.textContent = `${jCount} configuradas / ${sCount} huecos asignados`;

      // Stage pills
      const spContainer = document.getElementById("stagesPills");
      spContainer.innerHTML = activeBuildObj.stages
        .map(
          (st, idx) =>
            `<button class="stage-pill${idx === activeBuildObj.activeStage ? " active" : ""}" data-stage-idx="${idx}">${esc(st.name)}</button>`
        )
        .join("");
      spContainer.querySelectorAll(".stage-pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          const curSt = getActiveStage();
          if (curSt) buildApi.syncStageTreeFromEngine(curSt);
          activeBuildObj.activeStage = Number(btn.dataset.stageIdx);
          const nextSt = getActiveStage();
          buildApi.applyStageTreeToEngine(nextSt);
          renderer.needsRender = true;
          refreshAllViews();
        });
      });

      // Patch impact badge
      const impacts = detectImpactsForActiveBuild();
      document.getElementById("patchImpactBadge").classList.toggle("hidden", impacts.length === 0);

      // App update badge
      const updBadge = document.getElementById("appUpdateBadge");
      if (updBadge) {
        updBadge.classList.toggle(
          "hidden",
          !(appUpdateState.checkResult && appUpdateState.checkResult.state === "update_available")
        );
      }

      syncReadOnlyControls();
    }

    function switchView(view) {
      currentView = view;
      session.activeTab = view;
      document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
      document.querySelectorAll(".view-pane").forEach((p) => p.classList.toggle("active", p.id === `view-${view}`));
      if (view === "tree") {
        renderer._resize();
        renderer.needsRender = true;
      }
      refreshAllViews(false);
      persistState();
    }

    // =========================================================================
    // TREE JEWELS DRAWER & SHARED JEWELS MANAGER
    // =========================================================================
    function buildJewelDefault() {
      const jewelBases = catalog.getBasesForSlot("jewel");
      const preferredBase = jewelBases.find((b) => b.id === "emerald_jewel") || jewelBases[0];
      const jewelAffixes = catalog.affixes.filter((a) => a.kind === "jewel");
      const preferredMod = jewelAffixes.find((a) => a.id === "jewel_poison_faster") || jewelAffixes[0];
      return {
        id: `j_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        rarity: "rare",
        baseId: preferredBase ? preferredBase.id : "emerald_jewel",
        uniqueId: null,
        mods: preferredMod
          ? [{ statId: preferredMod.id, val: preferredMod.defaultVal !== undefined ? preferredMod.defaultVal : 6 }]
          : [],
      };
    }

    function buildJewelDefaultMod() {
      const jewelAffixes = catalog.affixes.filter((a) => a.kind === "jewel");
      const preferred = jewelAffixes.find((a) => a.id === "jewel_poison_mag") || jewelAffixes[0];
      return preferred
        ? { statId: preferred.id, val: preferred.defaultVal !== undefined ? preferred.defaultVal : 16 }
        : { statId: "", val: 0 };
    }

    function buildJewelsManagerHtml(stage, calc, lang, options = {}) {
      const sockets = (calc.treeAgg && calc.treeAgg.jewelSockets) || [];
      const jewels = (stage.items && stage.items.jewels) || [];
      const jewelBases = catalog.getBasesForSlot("jewel");
      const jewelUniques = catalog.getUniquesForSlot("jewel");
      const jewelAffixes = catalog.affixes.filter((a) => a.kind === "jewel");
      const compact = Boolean(options.compact);

      const socketsHtml =
        sockets.length === 0
          ? `<div class="muted-desc" style="font-size:11.5px">Ningún hueco de joya asignado todavía en el Árbol Pasivo.</div>`
          : `<div style="display:flex;flex-direction:column;gap:6px">
              ${sockets
                .map((s, idx) => {
                  const nid = String(s.nid || s.id || "");
                  const isFocused = focusedJewelSocketId && String(focusedJewelSocketId) === nid;
                  const nodeLabel = (s.node && s.node.name) || s.name || `Hueco de Joya #${idx + 1}`;
                  return `
                    <div class="jewel-socket-card" style="${isFocused ? "border-color:#96fff0;box-shadow:0 0 10px rgba(86,194,176,0.35)" : ""}">
                      <div class="card-head-row" style="gap:6px">
                        <div style="min-width:0;flex:1">
                          <strong style="color:#8bf5e2;font-size:12px">💠 ${esc(nodeLabel)}</strong>
                          <div class="muted-desc" style="font-size:10.5px">Nodo #${esc(nid)}${s.sourceType ? ` · ${esc(s.sourceType)}` : ""}</div>
                        </div>
                        <button type="button" class="stage-action-btn jewel-center-btn" data-nid="${esc(nid)}" title="Centrar cámara del árbol en este hueco de joya">📍 Centrar</button>
                      </div>
                    </div>`;
                })
                .join("")}
            </div>`;

      const jewelsHtml =
        jewels.length === 0
          ? `<div class="muted-desc" style="font-size:11.5px">No hay joyas configuradas en esta etapa. Pulsa "+ Añadir Joya" para configurar una.</div>`
          : `<div class="${compact ? "" : "grid-2"}" style="${compact ? "display:flex;flex-direction:column;gap:8px" : ""}">
              ${jewels
                .map((j, jIdx) => {
                  const rarity = j.rarity === "unique" || j.rarity === "magic" ? j.rarity : "rare";
                  const uniqueDef = rarity === "unique" && j.uniqueId ? catalog.getUniqueItem(j.uniqueId) : null;
                  const baseDef = j.baseId ? catalog.getBaseItem(j.baseId) : null;
                  const headerName =
                    rarity === "unique" && uniqueDef
                      ? i18n.formatName(uniqueDef, lang)
                      : baseDef
                      ? i18n.formatName(baseDef, lang)
                      : j.baseId || "Joya";
                  return `
                    <div class="jewel-card rarity-${esc(rarity)}">
                      <div class="card-head-row" style="gap:6px">
                        <strong style="font-size:12.5px;color:${rarity === "unique" ? "#f2a359" : rarity === "magic" ? "#8ab4ff" : "#f2d28b"}">
                          💠 Joya #${jIdx + 1}: ${esc(headerName)}
                        </strong>
                        <button type="button" class="icon-btn del-jewel-btn" data-jidx="${jIdx}" title="Eliminar joya">✕</button>
                      </div>
                      <div class="jewel-card-meta-row">
                        <select class="mini-select jewel-rarity-sel" data-jidx="${jIdx}" title="Rareza de la joya">
                          <option value="rare"${rarity === "rare" ? " selected" : ""}>Rara</option>
                          <option value="magic"${rarity === "magic" ? " selected" : ""}>Mágica</option>
                          <option value="unique"${rarity === "unique" ? " selected" : ""}>Única</option>
                        </select>
                        ${
                          rarity === "unique"
                            ? `<select class="mini-select jewel-unique-sel" data-jidx="${jIdx}" style="flex:1;min-width:140px">
                                <option value="">— Elegir Joya Única —</option>
                                ${jewelUniques
                                  .map(
                                    (u) =>
                                      `<option value="${esc(u.id)}"${j.uniqueId === u.id ? " selected" : ""}>${esc(catalog.formatItemOptionLabel(u, lang))}</option>`
                                  )
                                  .join("")}
                              </select>`
                            : `<select class="mini-select jewel-base-sel" data-jidx="${jIdx}" style="flex:1;min-width:140px">
                                <option value="">— Elegir Base de Joya —</option>
                                ${jewelBases
                                  .map(
                                    (b) =>
                                      `<option value="${esc(b.id)}"${j.baseId === b.id ? " selected" : ""}>${esc(catalog.formatItemOptionLabel(b, lang))}</option>`
                                  )
                                  .join("")}
                              </select>`
                        }
                      </div>
                      ${
                        rarity === "unique"
                          ? uniqueDef
                            ? `<div class="muted-desc" style="font-size:11px;line-height:1.4">
                                ${(uniqueDef.mods || []).map((m) => esc(itemEngine.formatModText(m, catalog, lang))).join("<br/>")}
                              </div>`
                            : `<div class="muted-desc" style="font-size:11px">Selecciona una joya única de la lista.</div>`
                          : `<div style="display:flex;flex-direction:column;gap:4px">
                              ${(j.mods || [])
                                .map(
                                  (jm, mIdx) => `
                                <div class="affix-row" style="margin-bottom:0">
                                  <select class="mini-select jmod-sel" data-jidx="${jIdx}" data-midx="${mIdx}" style="flex:1;min-width:0">
                                    <option value="">— Modificador —</option>
                                    ${jewelAffixes
                                      .map(
                                        (a) =>
                                          `<option value="${esc(a.id)}"${a.id === jm.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`
                                      )
                                      .join("")}
                                  </select>
                                  <input type="number" class="mini-input mini-input-num jmod-val" data-jidx="${jIdx}" data-midx="${mIdx}" value="${jm.val ?? 6}" />
                                  <button type="button" class="icon-btn del-jmod-btn" data-jidx="${jIdx}" data-midx="${mIdx}" title="Quitar modificador">✕</button>
                                </div>`
                                )
                                .join("")}
                              <div>
                                <button type="button" class="stage-action-btn add-jmod-btn" data-jidx="${jIdx}">+ Modificador de Joya</button>
                              </div>
                            </div>`
                      }
                    </div>`;
                })
                .join("")}
            </div>`;

      return { socketsHtml, jewelsHtml, socketsCount: sockets.length, jewelsCount: jewels.length };
    }

    function wireJewelsManagerEvents(container, stage) {
      if (!container || !stage) return;

      container.querySelectorAll(".jewel-center-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const nid = btn.dataset.nid;
          if (!nid) return;
          focusedJewelSocketId = nid;
          if (currentView !== "tree") switchView("tree");
          if (global.Poe2Planner && typeof global.Poe2Planner.jumpToNode === "function") {
            global.Poe2Planner.jumpToNode(nid);
          }
          renderTreeJewelsDrawer(evaluateCurrent());
        })
      );

      if (session.viewOnly) return;

      container.querySelectorAll(".add-jewel-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          if (!Array.isArray(stage.items.jewels)) stage.items.jewels = [];
          stage.items.jewels.push(buildJewelDefault());
          refreshAllViews();
        })
      );

      container.querySelectorAll(".del-jewel-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          stage.items.jewels.splice(Number(btn.dataset.jidx), 1);
          refreshAllViews();
        })
      );

      container.querySelectorAll(".jewel-rarity-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const j = stage.items.jewels[Number(sel.dataset.jidx)];
          if (!j) return;
          j.rarity = sel.value;
          if (j.rarity === "unique") {
            j.baseId = null;
            const uList = catalog.getUniquesForSlot("jewel");
            if (!j.uniqueId && uList[0]) j.uniqueId = uList[0].id;
          } else {
            j.uniqueId = null;
            const bList = catalog.getBasesForSlot("jewel");
            if (!j.baseId && bList[0]) j.baseId = bList[0].id;
            if (!Array.isArray(j.mods)) j.mods = [];
          }
          refreshAllViews();
        })
      );

      container.querySelectorAll(".jewel-base-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const j = stage.items.jewels[Number(sel.dataset.jidx)];
          if (!j) return;
          j.baseId = sel.value || null;
          j.uniqueId = null;
          refreshAllViews();
        })
      );

      container.querySelectorAll(".jewel-unique-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const j = stage.items.jewels[Number(sel.dataset.jidx)];
          if (!j) return;
          j.uniqueId = sel.value || null;
          j.baseId = null;
          refreshAllViews();
        })
      );

      container.querySelectorAll(".add-jmod-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const j = stage.items.jewels[Number(btn.dataset.jidx)];
          if (!j) return;
          if (!Array.isArray(j.mods)) j.mods = [];
          j.mods.push(buildJewelDefaultMod());
          refreshAllViews();
        })
      );

      container.querySelectorAll(".del-jmod-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const j = stage.items.jewels[Number(btn.dataset.jidx)];
          if (!j || !Array.isArray(j.mods)) return;
          j.mods.splice(Number(btn.dataset.midx), 1);
          refreshAllViews();
        })
      );

      container.querySelectorAll(".jmod-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const j = stage.items.jewels[Number(sel.dataset.jidx)];
          if (!j || !j.mods[Number(sel.dataset.midx)]) return;
          j.mods[Number(sel.dataset.midx)].statId = sel.value;
          const af = catalog.getAffix(sel.value);
          if (af && af.defaultVal !== undefined) {
            j.mods[Number(sel.dataset.midx)].val = Number(af.defaultVal) || 0;
          }
          refreshAllViews();
        })
      );

      container.querySelectorAll(".jmod-val").forEach((inp) =>
        inp.addEventListener("change", () => {
          const j = stage.items.jewels[Number(inp.dataset.jidx)];
          if (!j || !j.mods[Number(inp.dataset.midx)]) return;
          j.mods[Number(inp.dataset.midx)].val = Number(inp.value) || 0;
          refreshAllViews();
        })
      );
    }

    function renderTreeJewelsDrawer(ev) {
      const body = document.getElementById("treeJewelsDrawerBody");
      const meta = document.getElementById("treeJewelsDrawerMeta");
      if (!body || !ev) return;
      const { stage, calc } = ev;
      const res = buildJewelsManagerHtml(stage, calc, session.langMode, { compact: true });
      if (meta) {
        meta.textContent = `${res.jewelsCount} configuradas / ${res.socketsCount} huecos asignados`;
      }
      body.innerHTML = `
        <div class="kpi-box" style="display:flex;flex-direction:column;gap:6px;border-color:rgba(74,168,152,0.45)">
          <div class="kpi-label" style="color:#8bf5e2;font-weight:700">Huecos Asignados en el Árbol (${res.socketsCount})</div>
          ${res.socketsHtml}
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <div class="kpi-label" style="color:var(--gold-bright);font-weight:700">Joyas Configuradas (${res.jewelsCount})</div>
          ${res.jewelsHtml}
        </div>
      `;
      wireJewelsManagerEvents(body, stage);
      syncReadOnlyControls();
    }

    function setRightDrawerState(which) {
      const quickDrawer = document.getElementById("quickSummaryDrawer");
      const jewelsDrawer = document.getElementById("treeJewelsDrawer");
      const toggleStack = document.querySelector(".tree-drawer-toggles");
      if (!quickDrawer || !jewelsDrawer) return;

      if (which === "jewels") {
        quickDrawer.classList.add("collapsed");
        jewelsDrawer.classList.remove("collapsed");
      } else if (which === "quick") {
        jewelsDrawer.classList.add("collapsed");
        quickDrawer.classList.remove("collapsed");
      } else {
        quickDrawer.classList.add("collapsed");
        jewelsDrawer.classList.add("collapsed");
      }

      const anyOpen = !quickDrawer.classList.contains("collapsed") || !jewelsDrawer.classList.contains("collapsed");
      if (toggleStack) toggleStack.classList.toggle("hidden", anyOpen);
      // Keep original toggle button visible state consistent when app.js inspects quickDrawer
      const drawerToggleBtn = document.getElementById("drawerToggleBtn");
      if (drawerToggleBtn && !anyOpen) drawerToggleBtn.classList.remove("hidden");
    }

    function openTreeJewelsDrawer(nid = null) {
      if (nid !== null && nid !== undefined) focusedJewelSocketId = String(nid);
      if (currentView !== "tree") switchView("tree");
      setRightDrawerState("jewels");
      renderTreeJewelsDrawer(evaluateCurrent());
    }

    // =========================================================================
    // TAB 0: MIS BUILDS (BIBLIOTECA PERSISTENTE + CAMBIO RÁPIDO)
    // =========================================================================
    function renderBuildsLibrary() {
      const grid = document.getElementById("buildsLibraryGrid");
      if (!grid) return;

      // Inject an updater button in the builds toolbar card once
      const toolbarBtns = document.querySelector(".builds-toolbar-card .btn-row");
      if (toolbarBtns && !document.getElementById("libAppUpdateBtn")) {
        const updBtn = document.createElement("button");
        updBtn.id = "libAppUpdateBtn";
        updBtn.className = "btn-secondary";
        updBtn.textContent = "⬆️ Actualizar App";
        updBtn.addEventListener("click", () => openAppUpdateModal());
        toolbarBtns.appendChild(updBtn);
      }

      const q = i18n.normalizeSearch(libFilterText);
      const list = (library.builds || []).filter((b) => {
        if (!q) return true;
        return i18n.normalizeSearch(`${b.name} ${b.className} ${b.ascName} ${b.mainSkill}`).includes(q);
      });

      if (list.length === 0) {
        grid.innerHTML = `<div class="panel-card"><p class="muted-desc">No hay builds que coincidan con el filtro.</p></div>`;
        return;
      }

      grid.innerHTML = list
        .map((b) => {
          const isActive = b.id === library.activeBuildId;
          return `
            <div class="build-lib-card${isActive ? " active" : ""}">
              <div class="card-head-row">
                <div>
                  <strong style="color:var(--gold-bright);font-size:15px">${esc(b.name)}</strong>
                  <div class="muted-desc">${esc(b.className)} — ${esc(b.ascName)} · Nvl ${b.level || 100} · ${b.stagesCount || 1} etapa(s)</div>
                </div>
                ${
                  b.issuesCount > 0
                    ? `<span class="badge-chip err"><span class="req-dot"></span> ${b.issuesCount} aviso(s)</span>`
                    : `<span class="badge-chip ok">✅ Válida</span>`
                }
              </div>
              <div class="btn-row">
                <span class="badge-chip gold">⚔️ ${esc(b.mainSkill || "—")}</span>
                <span class="badge-chip">📈 ${(b.totalDps || 0).toLocaleString()} DPS</span>
                ${isActive ? `<span class="badge-chip ok">ACTIVA</span>` : ""}
              </div>
              <div class="muted-desc">Actualizada: ${b.updatedAt ? new Date(b.updatedAt).toLocaleString() : "—"}</div>
              <div class="btn-row">
                <button class="btn-primary" data-act="edit" data-id="${esc(b.id)}">✏️ Editar</button>
                <button class="btn-secondary" data-act="view" data-id="${esc(b.id)}">👁️ Solo Vista</button>
                <button class="btn-secondary" data-act="ai" data-id="${esc(b.id)}">🤖 Exportar para IA</button>
                <button class="btn-secondary" data-act="copy" data-id="${esc(b.id)}">📋 Código</button>
                <button class="btn-secondary" data-act="md" data-id="${esc(b.id)}">📄 .MD</button>
                <button class="btn-secondary" data-act="dup" data-id="${esc(b.id)}">📑 Duplicar</button>
                <button class="btn-secondary" data-act="del" data-id="${esc(b.id)}">🗑️</button>
              </div>
            </div>
          `;
        })
        .join("");

      grid.querySelectorAll("[data-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          const act = btn.dataset.act;
          const rec = library.builds.find((x) => x.id === id);
          if (!rec) return;

          if (act === "edit" || act === "view") {
            syncActiveBuildToLibrary(false);
            session.viewOnly = act === "view";
            loadBuildIntoEditor(rec, id);
            switchView(act === "view" ? "overview" : "tree");
            showToast(`Build "${rec.name}" abierta (${act === "view" ? "Solo Lectura" : "Edición"}).`);
          } else if (act === "ai") {
            const targetBuild = id === library.activeBuildId && activeBuildObj ? activeBuildObj : codec.decodeAnyBuild(rec.code);
            const aiTxt = buildApi.exportAiReadableBuild(targetBuild, {
              langMode: session.langMode,
              scope: "active",
              includeCode: false,
              includeV2Spec: false,
            });
            copyTextToClipboard(aiTxt, `Resumen para IA de "${rec.name}" copiado.`);
          } else if (act === "copy") {
            copyTextToClipboard(rec.code, "Código v:2 copiado.");
          } else if (act === "md") {
            const tmpBuild = codec.decodeAnyBuild(rec.code);
            const md = buildApi.exportMarkdownGuide(tmpBuild, session.langMode);
            downloadOrDialog(`${rec.name.replace(/[^a-z0-9]+/gi, "-")}.md`, md);
          } else if (act === "dup") {
            const clone = Object.assign({}, rec, {
              id: `bld_${Date.now().toString(36)}`,
              name: `${rec.name} (Copia)`,
              updatedAt: new Date().toISOString(),
            });
            library.builds.unshift(clone);
            persistState();
            renderBuildsLibrary();
            showToast("Build duplicada.");
          } else if (act === "del") {
            if (library.builds.length <= 1) {
              showToast("Debe quedar al menos 1 build en la biblioteca.");
              return;
            }
            library.builds = library.builds.filter((x) => x.id !== id);
            if (library.activeBuildId === id) {
              loadBuildIntoEditor(library.builds[0], library.builds[0].id);
            } else {
              persistState();
              renderBuildsLibrary();
            }
            showToast("Build eliminada.");
          }
        });
      });
    }

    // =========================================================================
    // TAB 2: GEMAS DE HABILIDAD, ESPÍRITU, ORBES, RAMAS & EXPLORADOR AVANZADO
    // =========================================================================
    function getExplorerCompatTags(stage) {
      if (!stage || !stage.gems || !Array.isArray(stage.gems.groups)) return null;
      const gidx =
        gemExplorerTarget && typeof gemExplorerTarget.gidx === "number"
          ? gemExplorerTarget.gidx
          : stage.gems.mainSkillIdx || 0;
      const grp = stage.gems.groups[gidx];
      if (!grp || !grp.skillId) return null;
      const sk = catalog.getSkill(grp.skillId);
      return sk && Array.isArray(sk.tags) ? sk.tags : null;
    }

    function renderGemExplorerResults(stage) {
      const resultsEl = document.getElementById("gemExplorerResults");
      const countEl = document.getElementById("gemExplorerCount");
      if (!resultsEl || !stage) return;

      const lang = session.langMode;
      const compatTags = getExplorerCompatTags(stage);
      const list = gemFilter
        ? gemFilter.filterCatalogGems(catalog, Object.assign({}, gemExplorerFilters, { compatibleWithTags: compatTags, langMode: lang }))
        : [];

      if (countEl) countEl.textContent = `${list.length} resultado(s)`;

      if (list.length === 0) {
        resultsEl.innerHTML = `<div class="muted-desc" style="padding:10px;grid-column:1/-1">No hay gemas que coincidan con los filtros actuales.</div>`;
        return;
      }

      resultsEl.innerHTML = list
        .slice(0, 120)
        .map((item) => {
          const g = item.gem;
          const isSup = item.isSupport;
          const name = stripRawColorSuffix(i18n.formatName(g, lang));
          const brCls = getBranchPillClass(item.branchInfo);
          const desc = isSup
            ? lang === "en"
              ? g.descEn || g.descEs || ""
              : g.descEs || g.descEn || ""
            : `${(g.tags || []).join(" · ")}${g.spiritCost ? ` · ${g.spiritCost} Esp` : ""}`;
          const compatBadge =
            isSup && compatTags
              ? item.compat && item.compat.ok
                ? `<span class="badge-chip ok" style="font-size:10px">✓ Compat</span>`
                : `<span class="badge-chip err" style="font-size:10px">⚠ Incompat</span>`
              : "";
          const actionHint = isSup
            ? gemExplorerTarget && typeof gemExplorerTarget.gidx === "number"
              ? `Añadir a Grupo #${gemExplorerTarget.gidx + 1}`
              : `Añadir al grupo activo`
            : gemExplorerTarget && gemExplorerTarget.sidx === null
            ? `Asignar a Grupo #${gemExplorerTarget.gidx + 1}`
            : `Añadir nueva habilidad`;
          return `
            <button type="button" class="gem-explorer-item${isSup && compatTags && item.compat && !item.compat.ok ? " incompatible" : ""}" data-gem-id="${esc(g.id)}" data-is-support="${isSup ? "1" : "0"}" title="${esc(actionHint)}">
              <div class="gem-explorer-item-head">
                <span class="${esc(item.orbClass)}" title="${esc(item.attrLabel)}"></span>
                <span class="gem-explorer-item-title">${esc(name)}</span>
                ${compatBadge}
              </div>
              <div class="gem-meta-strip">
                <span class="branch-pill${brCls ? ` ${brCls}` : ""}">${esc(item.branchInfo.label)}</span>
                <span class="muted-desc" style="font-size:10.5px">${isSup ? "Asistencia" : g.spiritCost ? `Espíritu (${g.spiritCost})` : "Activa"}</span>
              </div>
              ${desc ? `<div class="gem-explorer-item-desc">${esc(desc)}</div>` : ""}
            </button>`;
        })
        .join("");

      resultsEl.querySelectorAll(".gem-explorer-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (session.viewOnly) {
            showToast("🔒 Modo Solo Lectura activo — activa edición para añadir gemas.");
            return;
          }
          const gemId = btn.dataset.gemId;
          const isSup = btn.dataset.isSupport === "1";
          if (!isSup) {
            if (gemExplorerTarget && typeof gemExplorerTarget.gidx === "number" && gemExplorerTarget.sidx === null && stage.gems.groups[gemExplorerTarget.gidx]) {
              stage.gems.groups[gemExplorerTarget.gidx].skillId = gemId;
              showToast("Gema de habilidad actualizada.");
            } else {
              buildApi.addSkillGroup(stage, { skillId: gemId, lvl: 20, qual: 20, sockets: 4, set: "both", supports: [] });
              showToast("Gema añadida a la build.");
            }
          } else {
            const targetIdx =
              gemExplorerTarget && typeof gemExplorerTarget.gidx === "number"
                ? gemExplorerTarget.gidx
                : stage.gems.mainSkillIdx || 0;
            const grp = stage.gems.groups[targetIdx];
            if (!grp) {
              showToast("Primero añade una gema de habilidad activa.");
              return;
            }
            if (!Array.isArray(grp.supports)) grp.supports = [];
            if (gemExplorerTarget && typeof gemExplorerTarget.sidx === "number" && gemExplorerTarget.sidx >= 0) {
              while (grp.supports.length <= gemExplorerTarget.sidx) grp.supports.push({ id: "", enabled: true });
              grp.supports[gemExplorerTarget.sidx].id = gemId;
              grp.supports[gemExplorerTarget.sidx].enabled = true;
            } else {
              grp.supports.push({ id: gemId, enabled: true });
            }
            showToast("Gema de asistencia añadida.");
          }
          refreshAllViews();
        });
      });
    }

    function renderGemsView(ev) {
      const root = document.getElementById("gemsViewRoot");
      if (!root || !ev) return;
      const { stage, calc, val } = ev;
      const lang = session.langMode;
      const granted = gemEngine.discoverGrantedSkills(calc.treeAgg, null, catalog, lang);
      const spPct1 = Math.min(100, Math.round((calc.spirit.reservedSet1 / Math.max(1, calc.spirit.max)) * 100));
      const spPct2 = Math.min(100, Math.round((calc.spirit.reservedSet2 / Math.max(1, calc.spirit.max)) * 100));

      const skillOptsHtml = (selectedId) =>
        `<option value="">— Seleccionar gema —</option>` +
        catalog.skillGems
          .map(
            (s) =>
              `<option value="${esc(s.id)}"${s.id === selectedId ? " selected" : ""}>${esc(formatGemOpt(s, { isSupport: false }))}</option>`
          )
          .join("");

      const supportOptsHtml = (skillTags, selectedId) => {
        const sorted = [...catalog.supportGems].sort((a, b) => {
          const ca = gemEngine.isSupportCompatible(skillTags, a).ok ? 0 : 1;
          const cb = gemEngine.isSupportCompatible(skillTags, b).ok ? 0 : 1;
          return ca - cb || i18n.formatName(a, lang).localeCompare(i18n.formatName(b, lang));
        });
        return (
          `<option value="">— Añadir gema de asistencia —</option>` +
          sorted
            .map((sp) => {
              const ok = gemEngine.isSupportCompatible(skillTags, sp).ok;
              return `<option value="${esc(sp.id)}"${sp.id === selectedId ? " selected" : ""}>${esc(formatGemOpt(sp, { isSupport: true, compatOk: ok }))}</option>`;
            })
            .join("")
        );
      };

      // Explorer dynamic options
      const filterOpts = gemFilter
        ? gemFilter.getAvailableFilterOptions(catalog, lang)
        : { branches: [], tags: [], weapons: [], damageTypes: [] };
      const targetGroupLabel = (() => {
        if (!gemExplorerTarget || !stage.gems.groups[gemExplorerTarget.gidx]) return null;
        const g = stage.gems.groups[gemExplorerTarget.gidx];
        const sk = catalog.getSkill(g.skillId);
        const skName = sk ? stripRawColorSuffix(i18n.formatName(sk, lang)) : `Grupo #${gemExplorerTarget.gidx + 1}`;
        if (gemExplorerTarget.sidx === null) return `Reemplazando habilidad de: ${skName}`;
        if (gemExplorerTarget.sidx >= 0) return `Eligiendo asistencia #${gemExplorerTarget.sidx + 1} para: ${skName}`;
        return `Añadiendo asistencia a: ${skName}`;
      })();

      const explorerHtml = `
        <div class="panel-card gem-explorer-panel" id="gemExplorerPanel">
          <div class="card-head-row">
            <div>
              <h3 style="margin:0;color:var(--gold-bright)">🔍 Buscador y Filtrado Avanzado de Gemas (Menú de Tallado PoE 2)</h3>
              <p class="muted-desc" style="font-size:11.5px">Filtra por categoría, color/híbrido, rama de origen, daño, arma, etiqueta y búsqueda difusa ES/EN.</p>
            </div>
            <div class="btn-row">
              <span id="gemExplorerCount" class="badge-chip gold">0 resultado(s)</span>
              <button type="button" id="gemExplorerToggleBtn" class="stage-action-btn">${gemExplorerOpen ? "▲ Ocultar" : "▼ Expandir Explorador"}</button>
            </div>
          </div>
          ${
            gemExplorerOpen
              ? `
                ${
                  targetGroupLabel
                    ? `<div class="gem-explorer-target-bar">
                        <span>🎯 ${esc(targetGroupLabel)}</span>
                        <button type="button" id="gemExplorerClearTargetBtn" class="stage-action-btn">Quitar objetivo</button>
                      </div>`
                    : ""
                }
                <div class="gem-explorer-filters">
                  <label class="field-label"><span>Categoría</span>
                    <select id="geCatSel" class="mini-select">
                      <option value="all"${gemExplorerFilters.category === "all" ? " selected" : ""}>Todas</option>
                      <option value="active"${gemExplorerFilters.category === "active" ? " selected" : ""}>Habilidad Activa</option>
                      <option value="spirit"${gemExplorerFilters.category === "spirit" ? " selected" : ""}>Espíritu</option>
                      <option value="support"${gemExplorerFilters.category === "support" ? " selected" : ""}>Asistencia</option>
                    </select>
                  </label>
                  <label class="field-label"><span>Color / Atributo</span>
                    <select id="geColorSel" class="mini-select">
                      <option value="all"${gemExplorerFilters.color === "all" ? " selected" : ""}>Todos</option>
                      <option value="red"${gemExplorerFilters.color === "red" ? " selected" : ""}>Rojo · Fuerza</option>
                      <option value="green"${gemExplorerFilters.color === "green" ? " selected" : ""}>Verde · Destreza</option>
                      <option value="blue"${gemExplorerFilters.color === "blue" ? " selected" : ""}>Azul · Inteligencia</option>
                      <option value="hybrid"${gemExplorerFilters.color === "hybrid" ? " selected" : ""}>Híbridas (2 colores)</option>
                    </select>
                  </label>
                  <label class="field-label"><span>Rama de Origen</span>
                    <select id="geBranchSel" class="mini-select">
                      <option value="all">Todas las ramas</option>
                      ${filterOpts.branches
                        .map((b) => `<option value="${esc(b.id)}"${gemExplorerFilters.branch === b.id ? " selected" : ""}>${esc(b.label)}</option>`)
                        .join("")}
                    </select>
                  </label>
                  <label class="field-label"><span>Tipo de Daño</span>
                    <select id="geDmgSel" class="mini-select">
                      <option value="all">Todos</option>
                      ${filterOpts.damageTypes
                        .map((d) => `<option value="${esc(d.id)}"${gemExplorerFilters.damageType === d.id ? " selected" : ""}>${esc(d.label)}</option>`)
                        .join("")}
                    </select>
                  </label>
                  <label class="field-label"><span>Familia de Arma</span>
                    <select id="geWeaponSel" class="mini-select">
                      <option value="all">Todas</option>
                      <option value="none"${gemExplorerFilters.weapon === "none" ? " selected" : ""}>Sin requisito de arma</option>
                      ${filterOpts.weapons
                        .map((w) => `<option value="${esc(w.id)}"${gemExplorerFilters.weapon === w.id ? " selected" : ""}>${esc(w.label)}</option>`)
                        .join("")}
                    </select>
                  </label>
                  <label class="field-label"><span>Etiqueta</span>
                    <select id="geTagSel" class="mini-select">
                      <option value="all">Todas</option>
                      ${filterOpts.tags
                        .map((t) => `<option value="${esc(t)}"${gemExplorerFilters.tag === t ? " selected" : ""}>${esc(t)}</option>`)
                        .join("")}
                    </select>
                  </label>
                </div>
                <div class="gem-explorer-search-row">
                  <input id="gemExplorerQueryInp" type="text" value="${esc(gemExplorerFilters.query)}" placeholder="Buscar por nombre ES/EN, etiqueta o efecto (ej. poison, veneno, rayo, herald)..." autocomplete="off" />
                  <label class="inline-check">
                    <input id="geCompatChk" type="checkbox"${gemExplorerFilters.onlyCompatible ? " checked" : ""} />
                    <span>Solo compatibles con grupo activo</span>
                  </label>
                  <button type="button" id="geResetBtn" class="stage-action-btn">Limpiar filtros</button>
                </div>
                <div id="gemExplorerResults" class="gem-explorer-results"></div>
              `
              : ""
          }
        </div>
      `;

      const cardsHtml = calc.gemEval.groups
        .map((gEval, idx) => {
          const grp = gEval.group;
          const sk = gEval.skillDef;
          const dpsEntry = calc.skillsDps[idx] || {};
          const grpIssues = val.byGemGroup.get(grp.uid) || [];
          const isMain = (stage.gems.mainSkillIdx || 0) === idx;
          const tags = sk ? sk.tags || [] : [];
          const baseSupportOpts = supportOptsHtml(tags, "");

          const supRows = [];
          const rowCount = Math.max(grp.sockets || 3, (grp.supports || []).length);
          for (let sIdx = 0; sIdx < rowCount; sIdx++) {
            const supRef = (grp.supports && grp.supports[sIdx]) || { id: "", enabled: true };
            const sEv = gEval.supportsEval[sIdx];
            const supDef = sEv ? sEv.supDef : null;
            const supIssues = val.bySupport.get(`${grp.uid}:${sIdx}`) || [];
            const optsHtml = supRef.id
              ? baseSupportOpts.replace(`value="${esc(supRef.id)}"`, `value="${esc(supRef.id)}" selected`)
              : baseSupportOpts;
            supRows.push(`
              <div class="support-row">
                ${renderGemOrb(supDef, true)}
                <input type="checkbox" class="sup-enable-chk" data-gidx="${idx}" data-sidx="${sIdx}" ${supRef.enabled !== false ? "checked" : ""} title="Activar/Desactivar soporte" />
                <select class="mini-select sup-select" data-gidx="${idx}" data-sidx="${sIdx}" style="flex:1;min-width:160px">
                  ${optsHtml}
                </select>
                <button type="button" class="gem-search-trigger-btn sup-search-btn" data-gidx="${idx}" data-sidx="${sIdx}" title="Buscar asistencia con el explorador avanzado">🔍</button>
                ${supDef ? renderBranchPill(supDef, true) : ""}
                ${renderRedDot(supIssues)}
                <span class="muted-desc support-desc-text">${supDef ? esc(lang === "en" ? supDef.descEn : supDef.descEs) : ""}</span>
                <button type="button" class="icon-btn sup-del-btn" data-gidx="${idx}" data-sidx="${sIdx}" title="Quitar soporte">✕</button>
              </div>
            `);
          }

          return `
            <div class="gem-card${isMain ? " main-skill" : ""}">
              <div class="gem-card-head">
                <div style="display:flex;align-items:center;gap:6px;flex:1;min-width:210px">
                  ${renderGemOrb(sk, false)}
                  <input type="checkbox" class="gem-enable-chk" data-gidx="${idx}" ${grp.enabled !== false ? "checked" : ""} />
                  <select class="mini-select gem-skill-select" data-gidx="${idx}" style="flex:1;min-width:150px;font-weight:700">
                    ${skillOptsHtml(grp.skillId)}
                  </select>
                  <button type="button" class="gem-search-trigger-btn gem-skill-search-btn" data-gidx="${idx}" title="Buscar gema de habilidad con el explorador avanzado">🔍</button>
                  ${renderRedDot(grpIssues, true)}
                </div>
                <div class="btn-row">
                  <button type="button" class="stage-action-btn${isMain ? " active" : ""} gem-main-btn" data-gidx="${idx}" title="Marcar como Habilidad Principal de DPS">★ Principal</button>
                  <button type="button" class="icon-btn gem-del-btn" data-gidx="${idx}" title="Eliminar gema">🗑️</button>
                </div>
              </div>

              <div class="gem-meta-strip">
                ${sk ? renderBranchPill(sk, false) : ""}
                ${sk && gemFilter && gemFilter.isHybridGem(sk) ? `<span class="badge-chip gold" style="font-size:10px">${esc(gemFilter.getGemAttrLabel(sk, lang))}</span>` : ""}
                ${gEval.bonusLvl ? `<span class="badge-chip gold">+${gEval.bonusLvl} Equipo → Nvl ${gEval.effectiveLevel}</span>` : ""}
                ${gEval.spiritCost ? `<span class="badge-chip">${gEval.spiritCost} Espíritu</span>` : ""}
                ${dpsEntry.totalDps ? `<span class="badge-chip gold">${dpsEntry.totalDps.toLocaleString()} DPS</span>` : ""}
              </div>

              <div class="gem-controls-row">
                <label class="muted-desc">Nvl <input type="number" class="mini-input mini-input-num gem-lvl-inp" data-gidx="${idx}" min="1" max="30" value="${grp.lvl || 20}" /></label>
                <label class="muted-desc">Cal % <input type="number" class="mini-input mini-input-num gem-qual-inp" data-gidx="${idx}" min="0" max="23" value="${grp.qual || 0}" /></label>
                <label class="muted-desc">Huecos <select class="mini-select gem-sock-sel" data-gidx="${idx}">${[2, 3, 4, 5].map((n) => `<option value="${n}"${(grp.sockets || 3) === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
                <label class="muted-desc">Set <select class="mini-select gem-set-sel" data-gidx="${idx}">
                  <option value="both"${grp.set === "both" ? " selected" : ""}>Ambos</option>
                  <option value="set1"${grp.set === "set1" ? " selected" : ""}>Set I</option>
                  <option value="set2"${grp.set === "set2" ? " selected" : ""}>Set II</option>
                </select></label>
              </div>

              <div class="muted-desc" style="font-size:11px">
                Req: Nvl ${gEval.reqs.reqLevel} · STR ${gEval.reqs.reqStr} · DEX ${gEval.reqs.reqDex} · INT ${gEval.reqs.reqInt}
                ${tags.length ? ` · Etiquetas: ${esc(tags.join(", "))}` : ""}
              </div>

              <div class="supports-list">${supRows.join("")}</div>
              <div>
                <button type="button" class="stage-action-btn sup-add-btn" data-gidx="${idx}">+ Hueco de Asistencia</button>
              </div>
            </div>
          `;
        })
        .join("");

      const grantedHtml = granted.length
        ? `<div class="panel-card">
            <h3>✦ Habilidades Otorgadas Automáticamente (Árbol / Ascendencia / Ítems — 0 ranuras)</h3>
            <div class="btn-row">${granted
              .map((g) => `<span class="badge-chip gold" style="display:inline-flex;align-items:center;gap:5px">${g.skillDef ? renderGemOrb(g.skillDef, false) : ""}${esc(g.displayName || g.skillName)} ← ${esc(g.grantedBy)}</span>`)
              .join("")}</div>
          </div>`
        : "";

      root.innerHTML = `
        <div class="panel-card">
          <div class="card-head-row">
            <div>
              <h2>💎 Constructor de Gemas de Habilidad, Espíritu y Asistencia (PoE 2)</h2>
              <p class="muted-desc">Ranuras de gema: ${calc.gemEval.activeGemSlotsUsed} / ${calc.gemEval.maxGemSlots} · Requisitos acumulados de Asistencias: +${calc.gemEval.supportReqStr} STR / +${calc.gemEval.supportReqDex} DEX / +${calc.gemEval.supportReqInt} INT</p>
            </div>
            <button type="button" id="addSkillGemBtn" class="btn-primary">+ Añadir Gema Activa / Espíritu</button>
          </div>
          <div class="spirit-bar-wrap">
            <div class="kpi-box">
              <div class="kpi-label">Reserva de Espíritu — Set I: <strong>${calc.spirit.reservedSet1} / ${calc.spirit.max}</strong></div>
              <div class="progress-track"><div class="progress-fill${calc.spirit.reservedSet1 > calc.spirit.max ? " over" : ""}" style="width:${spPct1}%"></div></div>
            </div>
            <div class="kpi-box">
              <div class="kpi-label">Reserva de Espíritu — Set II: <strong>${calc.spirit.reservedSet2} / ${calc.spirit.max}</strong></div>
              <div class="progress-track"><div class="progress-fill${calc.spirit.reservedSet2 > calc.spirit.max ? " over" : ""}" style="width:${spPct2}%"></div></div>
            </div>
          </div>
        </div>
        ${explorerHtml}
        ${grantedHtml}
        <div class="gems-grid">${cardsHtml || `<div class="panel-card"><p class="muted-desc">Pulsa "+ Añadir Gema Activa / Espíritu" para empezar a configurar tus enlaces.</p></div>`}</div>
      `;

      // Wire Gem Explorer (always interactive even in Read-Only mode for browsing/searching)
      const toggleExpBtn = document.getElementById("gemExplorerToggleBtn");
      if (toggleExpBtn) {
        toggleExpBtn.addEventListener("click", () => {
          gemExplorerOpen = !gemExplorerOpen;
          renderGemsView(evaluateCurrent());
        });
      }
      if (gemExplorerOpen) {
        renderGemExplorerResults(stage);
        const clearTgtBtn = document.getElementById("gemExplorerClearTargetBtn");
        if (clearTgtBtn) {
          clearTgtBtn.addEventListener("click", () => {
            gemExplorerTarget = null;
            renderGemsView(evaluateCurrent());
          });
        }
        const bindSel = (id, key) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.addEventListener("change", () => {
            gemExplorerFilters[key] = el.value;
            renderGemExplorerResults(stage);
          });
        };
        bindSel("geCatSel", "category");
        bindSel("geColorSel", "color");
        bindSel("geBranchSel", "branch");
        bindSel("geDmgSel", "damageType");
        bindSel("geWeaponSel", "weapon");
        bindSel("geTagSel", "tag");

        const compatChk = document.getElementById("geCompatChk");
        if (compatChk) {
          compatChk.addEventListener("change", () => {
            gemExplorerFilters.onlyCompatible = compatChk.checked;
            renderGemExplorerResults(stage);
          });
        }
        const queryInp = document.getElementById("gemExplorerQueryInp");
        if (queryInp) {
          queryInp.addEventListener("input", () => {
            gemExplorerFilters.query = queryInp.value;
            renderGemExplorerResults(stage);
          });
        }
        const resetBtn = document.getElementById("geResetBtn");
        if (resetBtn) {
          resetBtn.addEventListener("click", () => {
            Object.assign(gemExplorerFilters, {
              category: "all",
              color: "all",
              branch: "all",
              damageType: "all",
              weapon: "all",
              tag: "all",
              onlyCompatible: false,
              query: "",
            });
            renderGemsView(evaluateCurrent());
          });
        }
      }

      // Wire compact 🔍 buttons next to every skill and support selector
      root.querySelectorAll(".gem-skill-search-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          gemExplorerOpen = true;
          gemExplorerTarget = { gidx: Number(btn.dataset.gidx), sidx: null };
          gemExplorerFilters.category = "all";
          renderGemsView(evaluateCurrent());
          const q = document.getElementById("gemExplorerQueryInp");
          if (q) {
            q.focus();
            q.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        })
      );
      root.querySelectorAll(".sup-search-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          gemExplorerOpen = true;
          gemExplorerTarget = { gidx: Number(btn.dataset.gidx), sidx: Number(btn.dataset.sidx) };
          gemExplorerFilters.category = "support";
          gemExplorerFilters.onlyCompatible = true;
          renderGemsView(evaluateCurrent());
          const q = document.getElementById("gemExplorerQueryInp");
          if (q) {
            q.focus();
            q.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        })
      );

      syncReadOnlyControls();
      if (session.viewOnly) return;

      document.getElementById("addSkillGemBtn").addEventListener("click", () => {
        buildApi.addSkillGroup(stage, { skillId: "viper_strike", lvl: 20, qual: 20, sockets: 4, set: "both", supports: [] });
        refreshAllViews();
      });

      root.querySelectorAll(".gem-skill-select").forEach((sel) =>
        sel.addEventListener("change", () => {
          stage.gems.groups[Number(sel.dataset.gidx)].skillId = sel.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-enable-chk").forEach((chk) =>
        chk.addEventListener("change", () => {
          stage.gems.groups[Number(chk.dataset.gidx)].enabled = chk.checked;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-lvl-inp").forEach((inp) =>
        inp.addEventListener("change", () => {
          stage.gems.groups[Number(inp.dataset.gidx)].lvl = Math.max(1, Math.min(30, Number(inp.value) || 1));
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-qual-inp").forEach((inp) =>
        inp.addEventListener("change", () => {
          stage.gems.groups[Number(inp.dataset.gidx)].qual = Math.max(0, Math.min(23, Number(inp.value) || 0));
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-sock-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          stage.gems.groups[Number(sel.dataset.gidx)].sockets = Number(sel.value) || 3;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-set-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          stage.gems.groups[Number(sel.dataset.gidx)].set = sel.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-main-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          stage.gems.mainSkillIdx = Number(btn.dataset.gidx);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".gem-del-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          stage.gems.groups.splice(Number(btn.dataset.gidx), 1);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".sup-select").forEach((sel) =>
        sel.addEventListener("change", () => {
          const g = stage.gems.groups[Number(sel.dataset.gidx)];
          const sIdx = Number(sel.dataset.sidx);
          while (g.supports.length <= sIdx) g.supports.push({ id: "", enabled: true });
          g.supports[sIdx].id = sel.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".sup-enable-chk").forEach((chk) =>
        chk.addEventListener("change", () => {
          const g = stage.gems.groups[Number(chk.dataset.gidx)];
          const sIdx = Number(chk.dataset.sidx);
          if (g.supports[sIdx]) g.supports[sIdx].enabled = chk.checked;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".sup-del-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const g = stage.gems.groups[Number(btn.dataset.gidx)];
          g.supports.splice(Number(btn.dataset.sidx), 1);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".sup-add-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const g = stage.gems.groups[Number(btn.dataset.gidx)];
          g.supports.push({ id: "", enabled: true });
          refreshAllViews();
        })
      );
    }

    // =========================================================================
    // TAB 3: ÍTEMS (MODO DUAL + FILTROS IN-PLACE + REQUISITOS + RUNAS + JOYAS SEPARADAS)
    // =========================================================================
    const WEAPON_OFFHAND_SLOTS = new Set(["weapon1_main", "weapon2_main", "weapon1_off", "weapon2_off"]);
    const ITEM_CATEGORY_LABELS_ES = {
      dagger: "Daga",
      claw: "Garra",
      sword_1h: "Espada 1M",
      sword_2h: "Espada 2M",
      axe_1h: "Hacha 1M",
      axe_2h: "Hacha 2M",
      mace_1h: "Maza 1M",
      mace_2h: "Maza 2M",
      spear: "Lanza",
      flail: "Mangual",
      quarterstaff: "Bastón Marcial",
      bow: "Arco",
      crossbow: "Ballesta",
      talisman: "Talismán",
      wand: "Vara",
      staff: "Bastón",
      sceptre: "Cetro",
      shield: "Escudo",
      buckler: "Broquel",
      focus: "Foco",
      quiver: "Carcaj",
    };

    function getFilteredSpecOptions(items, query, typeFilter) {
      return items.filter((item) => {
        if (typeFilter && typeFilter !== "all" && item.category !== typeFilter) return false;
        if (query) {
          if (i18n.fuzzyScoreEntry) {
            return i18n.fuzzyScoreEntry(item, query) > 0;
          }
          const qn = i18n.normalizeSearch(query);
          return i18n.normalizeSearch(`${item.nameEn} ${item.nameEs} ${item.category}`).includes(qn);
        }
        return true;
      });
    }

    function updateSpecItemSelectInPlace(spec, legalBases, legalUniques, lang) {
      const baseSel = document.getElementById("specBaseSel");
      const uniqSel = document.getElementById("specUniqueSel");
      const noteEl = document.getElementById("specFilterCountNote");

      if (spec.rarity === "unique" && uniqSel) {
        const filtered = getFilteredSpecOptions(legalUniques, specItemSearch, specItemTypeFilter);
        const currentVal = spec.uniqueId || "";
        uniqSel.innerHTML =
          `<option value="">— Elegir Único (${filtered.length}) —</option>` +
          filtered
            .map(
              (u) =>
                `<option value="${esc(u.id)}"${currentVal === u.id ? " selected" : ""}>${esc(catalog.formatItemOptionLabel(u, lang))}</option>`
            )
            .join("");
        if (noteEl) {
          noteEl.textContent =
            filtered.length === 0
              ? legalUniques.length > 0
                ? `⚠ Ningún único coincide con el filtro actual (${legalUniques.length} disponibles sin filtro).`
                : `⚠ No hay ítems únicos registrados para esta ranura.`
              : `Mostrando ${filtered.length} / ${legalUniques.length} únicos ordenados por Nivel`;
        }
      } else if (baseSel) {
        const filtered = getFilteredSpecOptions(legalBases, specItemSearch, specItemTypeFilter);
        const currentVal = spec.baseId || "";
        baseSel.innerHTML =
          `<option value="">— Elegir Base (${filtered.length}) —</option>` +
          filtered
            .map(
              (b) =>
                `<option value="${esc(b.id)}"${currentVal === b.id ? " selected" : ""}>${esc(catalog.formatItemOptionLabel(b, lang))}</option>`
            )
            .join("");
        if (noteEl) {
          noteEl.textContent =
            filtered.length === 0
              ? `⚠ Ninguna base coincide con el filtro actual (${legalBases.length} disponibles sin filtro).`
              : `Mostrando ${filtered.length} / ${legalBases.length} bases ordenadas por Nivel`;
        }
      }
    }

    function renderItemsView(ev) {
      const root = document.getElementById("itemsViewRoot");
      if (!root || !ev) return;
      const { stage, calc, val } = ev;
      const lang = session.langMode;

      const groups = [
        ["set1", "Set de Armas I"],
        ["set2", "Set de Armas II"],
        ["armour", "Armaduras"],
        ["jewellery", "Joyería & Amuleto"],
        ["flasks", "Frascos & Talismanes (Charms)"],
      ];

      const leftSlotsHtml = groups
        .map(([gKey, gTitle]) => {
          const items = itemEngine.SLOT_META.filter((m) => m.group === gKey)
            .map((m) => {
              const sData = stage.items.slots[m.id] || codec.createEmptySlot();
              const res = calc.itemCol.resolvedSlots[m.id];
              const slotIssues = val.bySlot.get(m.id) || [];
              const sub = res
                ? res.uniqueDef
                  ? `Único: ${i18n.formatName(res.uniqueDef, lang)}`
                  : i18n.formatName(res.baseDef, lang)
                : sData.priorities && sData.priorities[0]
                ? `#1 ${sData.priorities[0].label || sData.priorities[0].statId}`
                : "Vacío";
              return `
                <button type="button" class="slot-btn${selectedSlotId === m.id ? " active" : ""}" data-slot="${m.id}">
                  <div>
                    <div style="font-weight:700;font-size:12.5px">${lang === "en" ? m.labelEn : m.labelEs}</div>
                    <div class="slot-btn-sub">${esc(sub)}</div>
                  </div>
                  ${renderRedDot(slotIssues)}
                </button>
              `;
            })
            .join("");
          return `<div class="slot-group-title">${gTitle}</div>${items}`;
        })
        .join("");

      const slotMeta = itemEngine.SLOT_META_BY_ID.get(selectedSlotId) || itemEngine.SLOT_META[0];
      const slotData = stage.items.slots[selectedSlotId] || (stage.items.slots[selectedSlotId] = codec.createEmptySlot());
      const spec = slotData.specific;
      const res = calc.itemCol.resolvedSlots[selectedSlotId];
      const slotIssues = val.bySlot.get(selectedSlotId) || [];

      const legalBases = catalog.getBasesForSlot(selectedSlotId);
      const legalUniques = catalog.getUniquesForSlot(selectedSlotId);
      const legalPrefixes = catalog.getLegalAffixes(res ? res.category : null, "prefix");
      const legalSuffixes = catalog.getLegalAffixes(res ? res.category : null, "suffix");
      const allAffixesForPrio = catalog.affixes;

      const isWeaponOrOffhand = WEAPON_OFFHAND_SLOTS.has(selectedSlotId);
      const typePool = spec.rarity === "unique" ? legalUniques : legalBases;
      const availableCategories = Array.from(new Set(typePool.map((x) => x.category).filter(Boolean))).sort();

      const isUniqueMode = spec.rarity === "unique";
      const uniqueFixedStats = isUniqueMode
        ? itemEngine.getUniqueFixedPriorities(slotData, catalog, lang)
        : [];
      if (
        isUniqueMode &&
        res &&
        res.uniqueDef &&
        (!Array.isArray(slotData.priorities) ||
          slotData.priorities.length === 0 ||
          slotData.priorities.every((p) => p && (p.fromUnique || p.note === "unique" || p.note === "implicit")))
      ) {
        itemEngine.syncSlotPrioritiesForUnique(slotData, catalog, lang);
      }

      const uniqueFixedRowsHtml = isUniqueMode
        ? res && res.uniqueDef
          ? uniqueFixedStats.length > 0
            ? uniqueFixedStats
                .map(
                  (st) => `
                  <div class="prio-row prio-row-unique-locked">
                    <span class="prio-rank${st.source === "implicit" ? " prio-rank-imp" : ""}">${esc(st.badge)}</span>
                    <span class="unique-stat-name">${esc(st.nameOnly)}</span>
                    ${st.valStr ? `<span class="unique-stat-val">${esc(st.valStr)}</span>` : ""}
                    <span class="unique-stat-lock" title="Estadística fija del ítem único (no se puede modificar)">🔒</span>
                  </div>`
                )
                .join("")
            : `<div class="item-normal-note">🔒 ${esc(i18n.formatName(res.uniqueDef, lang))}: estadísticas fijas de objeto único (no detalladas en el catálogo local y no modificables).</div>`
          : `<div class="item-normal-note">🔒 Selecciona un ítem único a la derecha para mostrar aquí las estadísticas fijas con las que viene (no se pueden modificar).</div>`
        : "";

      const prioRowsHtml = isUniqueMode
        ? ""
        : (slotData.priorities || [])
            .map(
              (p, idx) => `
              <div class="prio-row">
                <span class="prio-rank">#${idx + 1}</span>
                <select class="mini-select prio-stat-sel" data-pidx="${idx}" style="flex:1;min-width:140px">
                  <option value="">— Stat personalizado —</option>
                  ${allAffixesForPrio.map((a) => `<option value="${esc(a.id)}"${a.id === p.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`).join("")}
                </select>
                <input type="text" class="mini-input prio-label-inp" data-pidx="${idx}" value="${esc(p.label || "")}" placeholder="Etiqueta..." style="width:140px" />
                <input type="number" class="mini-input mini-input-num prio-val-inp" data-pidx="${idx}" value="${p.estVal !== null && p.estVal !== undefined ? p.estVal : ""}" placeholder="Est." title="Valor numérico estimado (se suma si no hay ítem específico)" />
                <button type="button" class="stage-action-btn prio-up-btn" data-pidx="${idx}" title="Subir prioridad">↑</button>
                <button type="button" class="stage-action-btn prio-dn-btn" data-pidx="${idx}" title="Bajar prioridad">↓</button>
                <button type="button" class="icon-btn prio-del-btn" data-pidx="${idx}">✕</button>
              </div>`
            )
            .join("");

      const renderAffixList = (kind, arr, pool) =>
        (arr || [])
          .map((m, idx) => {
            const valStr = Array.isArray(m.val) ? `${m.val[0]}-${m.val[1]}` : m.val ?? "";
            return `
              <div class="affix-row">
                <select class="mini-select spec-affix-sel" data-kind="${kind}" data-aidx="${idx}" style="flex:1;min-width:140px">
                  <option value="">— Seleccionar ${kind === "prefixes" ? "Prefijo" : "Sufijo"} —</option>
                  ${pool.map((a) => `<option value="${esc(a.id)}"${a.id === m.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`).join("")}
                </select>
                <input type="text" class="mini-input spec-affix-val" data-kind="${kind}" data-aidx="${idx}" value="${esc(valStr)}" placeholder="Valor o min-max" style="width:92px;text-align:center" />
                <button type="button" class="icon-btn spec-affix-del" data-kind="${kind}" data-aidx="${idx}">✕</button>
              </div>`;
          })
          .join("");

      // Notable anoint list for Amulet sync
      const anointSyncHtml =
        selectedSlotId === "amulet"
          ? `<div class="kpi-box" style="margin-top:8px">
              <div class="kpi-label">💧 Notable Instilado en Amuleto (Sincronizado con el Árbol Pasivo)</div>
              <select id="amuletAnointSelect" class="mini-select" style="width:100%;margin-top:5px">
                <option value="">— Ninguno —</option>
                ${Object.entries(engine.nodes)
                  .filter(([, n]) => n && n.isNotable && Array.isArray(n.recipe) && n.recipe.length > 0)
                  .sort((a, b) => (a[1].name || "").localeCompare(b[1].name || ""))
                  .map(([nid, n]) => `<option value="${esc(nid)}"${stage.tree.an === nid ? " selected" : ""}>${esc(n.name)} (${esc((n.stats || [])[0] || "")})</option>`)
                  .join("")}
              </select>
            </div>`
          : "";

      // Runes filtered by weapon vs armour/shield
      const validRunes = res && res.maxRuneSockets > 0 ? catalog.getRunesForSlot(selectedSlotId, res.baseDef) : [];
      const isWeaponRuneSlot = Boolean(res && res.baseDef && res.baseDef.slotGroup === "weapon");

      // Standalone Tree Jewels section (OUTSIDE .items-layout)
      const jewelsData = buildJewelsManagerHtml(stage, calc, lang, { compact: false });
      const standaloneJewelsHtml = `
        <section id="standaloneTreeJewelsSection" class="panel-card standalone-jewels-section">
          <div class="card-head-row">
            <div>
              <h3>🌳 Joyas del Árbol de Habilidades Pasivas (Independientes del Equipamiento — ${jewelsData.jewelsCount} configuradas / ${jewelsData.socketsCount} huecos asignados)</h3>
              <p class="muted-desc">Las joyas se engarzan en los huecos del Árbol Pasivo y son completamente independientes de las ranuras de equipo.</p>
            </div>
            <div class="btn-row">
              <button type="button" id="jumpToTreeJewelsBtn" class="btn-secondary">🌳 Ver Huecos en el Árbol</button>
              <button type="button" class="btn-primary add-jewel-btn">+ Añadir Joya</button>
            </div>
          </div>
          ${
            jewelsData.socketsCount > 0
              ? `<div class="kpi-box" style="border-color:rgba(74,168,152,0.4)">
                  <div class="kpi-label" style="color:#8bf5e2;margin-bottom:6px">Huecos de Joya Asignados en el Árbol (${jewelsData.socketsCount})</div>
                  ${jewelsData.socketsHtml}
                </div>`
              : `<div class="muted-desc" style="font-size:11.5px">Sin huecos de joya asignados actualmente en el Árbol Pasivo.</div>`
          }
          ${jewelsData.jewelsHtml}
        </section>
      `;

      const rarityMaxAffix = spec.rarity === "magic" ? 1 : 3;

      root.innerHTML = `
        <div class="items-layout">
          <div class="panel-card slot-list-panel">
            <h3>🎒 Ranuras de Equipo (PoE 2)</h3>
            ${leftSlotsHtml}
          </div>

          <div style="display:flex;flex-direction:column;gap:14px;min-width:0">
            <div class="panel-card">
              <div class="card-head-row">
                <div style="display:flex;align-items:center;gap:8px">
                  <h2 style="margin:0">${lang === "en" ? slotMeta.labelEn : slotMeta.labelEs}</h2>
                  ${renderRedDot(slotIssues, true)}
                </div>
                <span class="muted-desc">${isUniqueMode ? "Modo Ítem Único: estadísticas fijas del objeto al costado (no modificables)." : "Modo Dual: combina prioridades ordenadas (#1 → #N) e ítem específico sin bloqueos."}</span>
              </div>

              <div class="item-editor-split">
                <!-- PANEL A: PRIORIDAD DE ESTADÍSTICAS / STATS FIJOS DE ÚNICO -->
                <div class="kpi-box" style="display:flex;flex-direction:column;gap:8px;min-width:0">
                  <div class="card-head-row">
                    ${
                      isUniqueMode
                        ? `<strong>🔒 ${lang === "en" ? "Unique Item Fixed Stats" : "Estadísticas del Ítem Único (Fijas)"}</strong>
                           <span class="badge-chip unique-lock-chip" title="Los ítems únicos vienen con estadísticas fijas que no se pueden modificar">${lang === "en" ? "Unmodifiable" : "No modificables"}</span>`
                        : `<strong>📊 Ranking de Prioridades (#1 Más Importante)</strong>
                           <button type="button" id="addPrioBtn" class="stage-action-btn">+ Añadir Stat</button>`
                    }
                  </div>
                  <div style="display:flex;flex-direction:column;gap:5px">
                    ${isUniqueMode ? uniqueFixedRowsHtml : prioRowsHtml || `<div class="muted-desc">Sin prioridades configuradas aún.</div>`}
                  </div>
                </div>

                <!-- PANEL B: ÍTEM ESPECÍFICO -->
                <div class="kpi-box" style="display:flex;flex-direction:column;gap:8px;min-width:0">
                  <div class="card-head-row">
                    <strong>⚔️ Ítem Específico (Base o Único)</strong>
                    <button type="button" id="clearSpecItemBtn" class="stage-action-btn danger">Limpiar Ítem</button>
                  </div>

                  <div class="gem-controls-row">
                    <label class="muted-desc">Rareza
                      <select id="specRaritySel" class="mini-select">
                        <option value="rare"${spec.rarity === "rare" ? " selected" : ""}>Raro</option>
                        <option value="magic"${spec.rarity === "magic" ? " selected" : ""}>Mágico</option>
                        <option value="normal"${spec.rarity === "normal" ? " selected" : ""}>Normal</option>
                        <option value="unique"${spec.rarity === "unique" ? " selected" : ""}>Único</option>
                      </select>
                    </label>
                  </div>

                  <div class="items-toolbar-filters">
                    <input id="specItemSearchInp" type="text" class="mini-input" value="${esc(specItemSearch)}" placeholder="🔍 Filtrar ${spec.rarity === "unique" ? "únicos" : "bases"} por nombre o tipo..." autocomplete="off" />
                    ${
                      isWeaponOrOffhand
                        ? `<select id="specItemTypeFilter" class="mini-select" title="Filtrar por familia de arma/escudo">
                            <option value="all">Todas las familias</option>
                            ${availableCategories
                              .map(
                                (cat) =>
                                  `<option value="${esc(cat)}"${specItemTypeFilter === cat ? " selected" : ""}>${esc(ITEM_CATEGORY_LABELS_ES[cat] || cat)}</option>`
                              )
                              .join("")}
                          </select>`
                        : ""
                    }
                  </div>

                  ${
                    spec.rarity === "unique"
                      ? `<label class="field-label"><span>Ítem Único (Req: Nivel | Fue | Des | Int)</span>
                          <select id="specUniqueSel" class="mini-select" style="width:100%"></select>
                        </label>`
                      : `<label class="field-label"><span>Ítem Base (Req: Nivel | Fue | Des | Int)</span>
                          <select id="specBaseSel" class="mini-select" style="width:100%"></select>
                        </label>`
                  }
                  <div id="specFilterCountNote" class="muted-desc" style="font-size:10.5px"></div>

                  ${
                    res
                      ? `<div class="muted-desc" style="font-size:11.5px;border-top:1px solid var(--border-dim);padding-top:6px">
                          Requisitos Base: <strong>${esc(catalog.formatItemRequirements(res, lang))}</strong>
                          ${res.weaponCalc ? `<br/>Arma: ${res.weaponCalc.physMin}–${res.weaponCalc.physMax} Fís · ${res.weaponCalc.aps} APS · ${res.weaponCalc.critChance}% Crit · <strong>${res.weaponCalc.totalDps} DPS Local</strong>` : ""}
                          ${res.armourCalc ? `<br/>Defensas: Arm ${res.armourCalc.armour} · Ev ${res.armourCalc.evasion} · ES ${res.armourCalc.es}${res.armourCalc.spirit ? ` · +${res.armourCalc.spirit} Esp` : ""}` : ""}
                        </div>`
                      : ""
                  }

                  ${
                    spec.rarity === "unique"
                      ? res && res.uniqueDef
                        ? `<div class="muted-desc" style="font-size:11.5px;line-height:1.45">${(res.uniqueDef.mods || []).map((m) => esc(itemEngine.formatModText(m, catalog, lang))).join("<br/>")}</div>`
                        : `<div class="muted-desc" style="font-size:11.5px">Selecciona un ítem único para ver sus propiedades fijas.</div>`
                      : spec.rarity === "normal"
                      ? `<div class="item-normal-note">Ítem Normal: sin prefijos ni sufijos.</div>`
                      : `<div>
                          <div class="card-head-row" style="margin-bottom:4px">
                            <span class="muted-desc">Prefijos (${(spec.prefixes || []).length}/${rarityMaxAffix})</span>
                            <button type="button" class="stage-action-btn add-affix-btn" data-kind="prefixes">+ Prefijo</button>
                          </div>
                          ${renderAffixList("prefixes", spec.prefixes, legalPrefixes)}
                          <div class="card-head-row" style="margin:6px 0 4px">
                            <span class="muted-desc">Sufijos (${(spec.suffixes || []).length}/${rarityMaxAffix})</span>
                            <button type="button" class="stage-action-btn add-affix-btn" data-kind="suffixes">+ Sufijo</button>
                          </div>
                          ${renderAffixList("suffixes", spec.suffixes, legalSuffixes)}
                        </div>`
                  }

                  ${
                    res && res.maxRuneSockets > 0
                      ? `<div style="border-top:1px solid var(--border-dim);padding-top:6px">
                          <div class="card-head-row"><span class="muted-desc">Runas / Núcleos (${(spec.runes || []).length}/${res.maxRuneSockets})</span><button type="button" id="addRuneBtn" class="stage-action-btn">+ Runa</button></div>
                          ${(spec.runes || [])
                            .map(
                              (rid, rIdx) => `
                            <div class="affix-row" style="margin-top:4px">
                              <select class="mini-select rune-sel" data-ridx="${rIdx}" style="flex:1;min-width:0">
                                ${validRunes
                                  .map(
                                    (r) =>
                                      `<option value="${esc(r.id)}"${r.id === rid ? " selected" : ""}>${esc(catalog.formatRuneOptionLabel(r, isWeaponRuneSlot, lang))}</option>`
                                  )
                                  .join("")}
                              </select>
                              <button type="button" class="icon-btn rune-del-btn" data-ridx="${rIdx}">✕</button>
                            </div>`
                            )
                            .join("")}
                        </div>`
                      : ""
                  }
                  ${anointSyncHtml}
                </div>
              </div>
            </div>
          </div>
        </div>

        ${standaloneJewelsHtml}
      `;

      // Populate base/unique select options cleanly (ascending reqLevel, full requirements)
      updateSpecItemSelectInPlace(spec, legalBases, legalUniques, lang);

      // Slot switching (always allowed even in read-only mode)
      root.querySelectorAll(".slot-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          selectedSlotId = btn.dataset.slot;
          specItemSearch = "";
          specItemTypeFilter = "all";
          renderItemsView(evaluateCurrent());
        })
      );

      // Live search & weapon-family filter (in-place update, NEVER loses focus/caret!)
      const searchInp = document.getElementById("specItemSearchInp");
      if (searchInp) {
        searchInp.addEventListener("input", () => {
          specItemSearch = searchInp.value;
          updateSpecItemSelectInPlace(spec, legalBases, legalUniques, lang);
        });
      }
      const typeFilterSel = document.getElementById("specItemTypeFilter");
      if (typeFilterSel) {
        typeFilterSel.addEventListener("change", () => {
          specItemTypeFilter = typeFilterSel.value;
          updateSpecItemSelectInPlace(spec, legalBases, legalUniques, lang);
        });
      }

      // Jump to tree jewels drawer button
      const jumpBtn = document.getElementById("jumpToTreeJewelsBtn");
      if (jumpBtn) {
        jumpBtn.addEventListener("click", () => openTreeJewelsDrawer(null));
      }

      // Wire standalone Tree Jewels section
      const standaloneJewelsEl = document.getElementById("standaloneTreeJewelsSection");
      wireJewelsManagerEvents(standaloneJewelsEl, stage);

      syncReadOnlyControls();
      if (session.viewOnly) return;

      const addPrioBtn = document.getElementById("addPrioBtn");
      if (addPrioBtn && !isUniqueMode) {
        addPrioBtn.addEventListener("click", () => {
          if (spec.rarity === "unique") return;
          slotData.priorities.push({ rank: slotData.priorities.length + 1, statId: "flat_life", label: "Vida Máxima", estVal: null });
          refreshAllViews();
        });
      }

      root.querySelectorAll(".prio-stat-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const p = slotData.priorities[Number(sel.dataset.pidx)];
          p.statId = sel.value || null;
          const af = catalog.getAffix(p.statId);
          if (af) p.label = i18n.formatName(af, lang);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".prio-label-inp").forEach((inp) =>
        inp.addEventListener("change", () => {
          slotData.priorities[Number(inp.dataset.pidx)].label = inp.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".prio-val-inp").forEach((inp) =>
        inp.addEventListener("change", () => {
          slotData.priorities[Number(inp.dataset.pidx)].estVal = inp.value === "" ? null : Number(inp.value);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".prio-up-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.pidx);
          if (idx > 0) {
            const tmp = slotData.priorities[idx - 1];
            slotData.priorities[idx - 1] = slotData.priorities[idx];
            slotData.priorities[idx] = tmp;
            refreshAllViews();
          }
        })
      );
      root.querySelectorAll(".prio-dn-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.pidx);
          if (idx < slotData.priorities.length - 1) {
            const tmp = slotData.priorities[idx + 1];
            slotData.priorities[idx + 1] = slotData.priorities[idx];
            slotData.priorities[idx] = tmp;
            refreshAllViews();
          }
        })
      );
      root.querySelectorAll(".prio-del-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          slotData.priorities.splice(Number(btn.dataset.pidx), 1);
          refreshAllViews();
        })
      );

      document.getElementById("clearSpecItemBtn").addEventListener("click", () => {
        slotData.specific = { rarity: "rare", baseId: null, uniqueId: null, implicits: [], prefixes: [], suffixes: [], runes: [], corrupted: false };
        itemEngine.syncSlotPrioritiesForUnique(slotData, catalog, lang);
        refreshAllViews();
      });

      document.getElementById("specRaritySel").addEventListener("change", (e) => {
        const nextRarity = e.target.value;
        const prevRarity = spec.rarity;
        spec.rarity = nextRarity;
        if (nextRarity === "unique" && prevRarity !== "unique") {
          spec.baseId = null;
          if (spec.uniqueId && !catalog.getUniqueItem(spec.uniqueId)) spec.uniqueId = null;
        } else if (nextRarity !== "unique") {
          spec.uniqueId = null;
          if (prevRarity === "unique" && spec.baseId && !catalog.getBaseItem(spec.baseId)) {
            spec.baseId = null;
          }
        }
        itemEngine.syncSlotPrioritiesForUnique(slotData, catalog, lang);
        refreshAllViews();
      });

      const baseSel = document.getElementById("specBaseSel");
      if (baseSel) {
        baseSel.addEventListener("change", () => {
          spec.baseId = baseSel.value || null;
          spec.uniqueId = null;
          itemEngine.syncSlotPrioritiesForUnique(slotData, catalog, lang);
          refreshAllViews();
        });
      }
      const uniqSel = document.getElementById("specUniqueSel");
      if (uniqSel) {
        uniqSel.addEventListener("change", () => {
          spec.uniqueId = uniqSel.value || null;
          spec.baseId = null;
          itemEngine.syncSlotPrioritiesForUnique(slotData, catalog, lang);
          refreshAllViews();
        });
      }

      root.querySelectorAll(".add-affix-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const kind = btn.dataset.kind;
          const pool = kind === "prefixes" ? legalPrefixes : legalSuffixes;
          const first = pool[0] || catalog.affixes[0];
          if (!Array.isArray(spec[kind])) spec[kind] = [];
          spec[kind].push({ statId: first ? first.id : "", val: first ? first.defaultVal : 10 });
          refreshAllViews();
        })
      );
      root.querySelectorAll(".spec-affix-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          const mod = spec[sel.dataset.kind][Number(sel.dataset.aidx)];
          mod.statId = sel.value;
          const af = catalog.getAffix(mod.statId);
          if (af) mod.val = af.defaultVal;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".spec-affix-val").forEach((inp) =>
        inp.addEventListener("change", () => {
          const raw = inp.value.trim();
          const mod = spec[inp.dataset.kind][Number(inp.dataset.aidx)];
          if (raw.includes("-")) {
            const parts = raw.split("-").map((x) => Number(x.trim()) || 0);
            mod.val = [parts[0] || 0, parts[1] || 0];
          } else {
            mod.val = Number(raw) || 0;
          }
          refreshAllViews();
        })
      );
      root.querySelectorAll(".spec-affix-del").forEach((btn) =>
        btn.addEventListener("click", () => {
          spec[btn.dataset.kind].splice(Number(btn.dataset.aidx), 1);
          refreshAllViews();
        })
      );

      const addRuneBtn = document.getElementById("addRuneBtn");
      if (addRuneBtn) {
        addRuneBtn.addEventListener("click", () => {
          if (!Array.isArray(spec.runes)) spec.runes = [];
          const defRune = validRunes[0] ? validRunes[0].id : "iron_rune";
          spec.runes.push(defRune);
          refreshAllViews();
        });
      }
      root.querySelectorAll(".rune-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          spec.runes[Number(sel.dataset.ridx)] = sel.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".rune-del-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          spec.runes.splice(Number(btn.dataset.ridx), 1);
          refreshAllViews();
        })
      );

      const anointSel = document.getElementById("amuletAnointSelect");
      if (anointSel) {
        anointSel.addEventListener("change", () => {
          engine.state.anointedNodeId = anointSel.value || null;
          stage.tree.an = engine.state.anointedNodeId;
          renderer.needsRender = true;
          refreshAllViews();
        });
      }
    }

    // =========================================================================
    // TAB 4: CÁLCULOS POB EN EL PANEL DE ESTADÍSTICAS
    // =========================================================================
    function renderPobCalcSection(ev) {
      const container = document.getElementById("pobCalcSection");
      if (!container || !ev) return;
      const { calc } = ev;
      const cfg = activeBuildObj.combatCfg;
      const m = calc.mainSkillDps;
      const r = calc.defences.resistances;

      container.innerHTML = `
        <div class="panel-card">
          <div class="card-head-row">
            <h3>📈 Simulador PoB: Configuración de Combate &amp; Cálculos Reales</h3>
            <div class="gem-controls-row">
              <label class="muted-desc">Objetivo
                <select id="cfgEnemyType" class="mini-select">
                  <option value="boss"${cfg.enemyType === "boss" ? " selected" : ""}>Jefe Pináculo</option>
                  <option value="rare"${cfg.enemyType === "rare" ? " selected" : ""}>Raro</option>
                  <option value="normal"${cfg.enemyType === "normal" ? " selected" : ""}>Normal</option>
                </select>
              </label>
              <label class="muted-desc">Wither <input id="cfgWither" type="number" class="mini-input mini-input-num" min="0" max="15" value="${cfg.witherStacks}" /></label>
              <label class="muted-desc">Venenos Necróticos <input id="cfgNecrotic" type="number" class="mini-input mini-input-num" min="0" max="60" value="${cfg.necroticStacks}" /></label>
              <label class="inline-check"><input id="cfgUnmet" type="checkbox" ${cfg.includeUnmetItems !== false ? "checked" : ""} /> Incluir ítems con punto rojo (●)</label>
            </div>
          </div>
          <div class="grid-4">
            <div class="kpi-box"><div class="kpi-label">Habilidad Principal: ${esc(m.name)}</div><div class="kpi-val">${(m.totalDps || 0).toLocaleString()} DPS</div><div class="muted-desc">Golpe: ${(m.hitDps || 0).toLocaleString()} · APS: ${m.effectiveAps || 0} · Crit: ${m.effCritChance || 0}%</div></div>
            <div class="kpi-box"><div class="kpi-label">Veneno Normal + Necrótico</div><div class="kpi-val">${((m.normalPoisonDps || 0) + (m.necroticTotalDps || 0)).toLocaleString()} DPS</div><div class="muted-desc">Faster: +${m.fasterPoisonTotal || 0}% · Dur: ${m.poisonDuration || 0}s · Necrótico ×${m.necroticStacksUsed || 0}</div></div>
            <div class="kpi-box"><div class="kpi-label">Defensas &amp; Espíritu</div><div class="kpi-val">${calc.defences.maxLife} Vida / ${calc.defences.maxEs} ES</div><div class="muted-desc">Ev: ${calc.defences.evasion} · Arm: ${calc.defences.armour} · EHP: ${calc.defences.ehp.toLocaleString()} · Mov: +${calc.defences.moveSpeedPct}%</div></div>
            <div class="kpi-box"><div class="kpi-label">Resistencias (Cap 75%)</div><div class="kpi-val" style="font-size:15px">🔥${r.rawFire}% · ❄️${r.rawCold}% · ⚡${r.rawLight}% · 🟣${r.rawChaos}%</div><div class="muted-desc">Espíritu: ${calc.spirit.reservedActive} / ${calc.spirit.max}</div></div>
          </div>
        </div>
      `;

      document.getElementById("cfgEnemyType").addEventListener("change", (e) => {
        cfg.enemyType = e.target.value;
        refreshAllViews();
      });
      document.getElementById("cfgWither").addEventListener("change", (e) => {
        cfg.witherStacks = Math.max(0, Math.min(15, Number(e.target.value) || 0));
        refreshAllViews();
      });
      document.getElementById("cfgNecrotic").addEventListener("change", (e) => {
        cfg.necroticStacks = Math.max(0, Math.min(60, Number(e.target.value) || 0));
        refreshAllViews();
      });
      document.getElementById("cfgUnmet").addEventListener("change", (e) => {
        cfg.includeUnmetItems = e.target.checked;
        refreshAllViews();
      });
    }

    // =========================================================================
    // TAB 5: VISTA COMPLETA INTEGRADA DE LA BUILD
    // =========================================================================
    function renderOverviewView(ev) {
      const root = document.getElementById("overviewViewRoot");
      if (!root || !ev) return;
      const { stage, calc, val } = ev;
      const lang = session.langMode;
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const b = engine.getBudget();
      const evSet2 = evaluateCurrent("set2");

      const valPanel =
        val.issues.length === 0
          ? `<div class="badge-chip ok" style="padding:8px 12px;font-size:13px">✅ Validación Global PoE 2: Todos los requisitos de atributos, nivel, espíritu, armas y afijos están cumplidos.</div>`
          : `<div class="kpi-box" style="border-color:#ff4d4d">
              <strong style="color:#ff8a8a">🔴 Avisos de Requisitos / Reglas (${val.issues.length})</strong>
              <ul style="margin:6px 0 0 18px;padding:0;font-size:12px;color:#ffd0d0">
                ${val.issues.map((i) => `<li>${esc(i.detail)}</li>`).join("")}
              </ul>
            </div>`;

      const gemsListHtml = calc.gemEval.groups
        .map((g, idx) => {
          const dps = calc.skillsDps[idx] ? calc.skillsDps[idx].totalDps : 0;
          const issues = val.byGemGroup.get(g.group.uid) || [];
          const supsHtml = g.enabledSupports
            .map(
              (s) =>
                `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;margin-top:3px">${renderGemOrb(s, true)}<span>${esc(stripRawColorSuffix(i18n.formatName(s, lang)))}</span>${renderBranchPill(s, true)}</span>`
            )
            .join("");
          return `<div class="kpi-box">
            <div class="card-head-row">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                ${renderGemOrb(g.skillDef, false)}
                <strong>${esc(stripRawColorSuffix(i18n.formatName(g.skillDef || g.group.skillId, lang)))} (Nvl ${g.effectiveLevel})</strong>
                ${g.skillDef ? renderBranchPill(g.skillDef, false) : ""}
                ${renderRedDot(issues)}
              </div>
              <span class="badge-chip gold">${dps ? `${dps.toLocaleString()} DPS` : g.spiritCost ? `${g.spiritCost} Esp` : "Buff"}</span>
            </div>
            <div class="muted-desc" style="margin-top:5px;display:flex;flex-wrap:wrap;gap:2px">${supsHtml || "Sin gemas de asistencia"}</div>
          </div>`;
        })
        .join("");

      const gearListHtml = itemEngine.SLOT_META.map((m) => {
        const sData = stage.items.slots[m.id];
        const res = calc.itemCol.resolvedSlots[m.id];
        const prios = sData && sData.priorities ? sData.priorities : [];
        if (!res && prios.length === 0) return "";
        const isUniq = Boolean(res && res.uniqueDef);
        const fixedPrios = isUniq ? itemEngine.getUniqueFixedPriorities(sData, catalog, lang) : [];
        const issues = val.bySlot.get(m.id) || [];
        return `
          <div class="kpi-box">
            <div class="card-head-row">
              <strong>${esc(lang === "en" ? m.labelEn : m.labelEs)} ${renderRedDot(issues)}</strong>
              <span class="muted-desc">${res ? (res.uniqueDef ? i18n.formatName(res.uniqueDef, lang) : i18n.formatName(res.baseDef, lang)) : "Solo prioridades"}</span>
            </div>
            ${
              isUniq
                ? fixedPrios.length
                  ? `<div class="muted-desc" style="font-size:11px;margin-top:3px">Stats Fijos: ${fixedPrios.map((p) => `${esc(p.badge)} ${esc(p.label)}`).join(" · ")}</div>`
                  : ""
                : prios.length
                ? `<div class="muted-desc" style="font-size:11px;margin-top:3px">Prioridades: ${prios.map((p) => `#${p.rank} ${esc(p.label || p.statId)}`).join(" > ")}</div>`
                : ""
            }
          </div>
        `;
      }).join("");

      root.innerHTML = `
        <div class="panel-card">
          <div class="card-head-row">
            <div>
              <h2 style="margin:0">🛡️ ${esc(activeBuildObj.meta.n || "Build PoE 2")} — ${esc(stage.name)}</h2>
              <div class="muted-desc">${cls.name} · ${asc ? asc.name : "Base"} (${b.ascSpent}/${b.maxAscendancyPoints}) · Nivel ${stage.l} · Pasivos ${b.totalUsed}/${b.maxTotalPoints} · Anoint: ${calc.treeAgg.anointedEntry ? esc(calc.treeAgg.anointedEntry.node.name) : "Ninguno"}</div>
            </div>
            <div class="btn-row">
              <button type="button" id="ovExportAiBtn" class="btn-primary">🤖 Exportar para IA</button>
              <button type="button" id="ovCopyCodeBtn" class="btn-secondary">📋 Copiar Código v:2</button>
              <button type="button" id="ovDownloadMdBtn" class="btn-secondary">📄 Guía .MD</button>
              <button type="button" id="ovDownloadJsonBtn" class="btn-secondary">📦 .JSON</button>
            </div>
          </div>
          ${valPanel}
        </div>

        <div class="grid-2">
          <div class="panel-card">
            <h3>💎 Habilidades, Espíritu y Soportes</h3>
            <div style="display:flex;flex-direction:column;gap:8px">${gemsListHtml || `<div class="muted-desc">Sin gemas configuradas.</div>`}</div>
          </div>
          <div class="panel-card">
            <h3>⚔️ Equipo &amp; Prioridades de Estadísticas</h3>
            <div style="display:flex;flex-direction:column;gap:8px">${gearListHtml || `<div class="muted-desc">Sin ítems configurados.</div>`}</div>
          </div>
        </div>

        <div class="panel-card">
          <h3>⇄ Comparativa Integrada Set de Armas I vs Set de Armas II</h3>
          <table class="compare-table">
            <thead><tr><th>Métrica</th><th>Set de Armas I</th><th>Set de Armas II</th></tr></thead>
            <tbody>
              <tr><td>DPS Principal (${esc(calc.mainSkillDps.name)})</td><td>${(calc.mainSkillDps.totalDps || 0).toLocaleString()}</td><td>${(evSet2.calc.mainSkillDps.totalDps || 0).toLocaleString()}</td></tr>
              <tr><td>Atributos (STR / DEX / INT)</td><td>${calc.attributes.totalStr} / ${calc.attributes.totalDex} / ${calc.attributes.totalInt}</td><td>${evSet2.calc.attributes.totalStr} / ${evSet2.calc.attributes.totalDex} / ${evSet2.calc.attributes.totalInt}</td></tr>
              <tr><td>Espíritu (Reservado / Máx)</td><td>${calc.spirit.reservedSet1} / ${calc.spirit.max}</td><td>${evSet2.calc.spirit.reservedSet2} / ${evSet2.calc.spirit.max}</td></tr>
              <tr><td>Vida / ES / Evasión / Armadura</td><td>${calc.defences.maxLife} / ${calc.defences.maxEs} / ${calc.defences.evasion} / ${calc.defences.armour}</td><td>${evSet2.calc.defences.maxLife} / ${evSet2.calc.defences.maxEs} / ${evSet2.calc.defences.evasion} / ${evSet2.calc.defences.armour}</td></tr>
            </tbody>
          </table>
        </div>

        <div class="panel-card">
          <h3>📝 Notas de Rotación y Sinergias de la Etapa</h3>
          <textarea id="ovStageNotesInp" rows="4" class="field-label" style="width:100%;background:var(--bg-card);color:var(--text-main);border:1px solid var(--border-dim);border-radius:6px;padding:10px">${esc(stage.notes || "")}</textarea>
        </div>
      `;

      document.getElementById("ovExportAiBtn").addEventListener("click", () => {
        const aiTxt = buildApi.exportAiReadableBuild(activeBuildObj, {
          langMode: session.langMode,
          scope: "active",
          includeCode: false,
          includeV2Spec: false,
        });
        copyTextToClipboard(aiTxt, "Build exportada para IA y copiada al portapapeles.");
      });
      document.getElementById("ovCopyCodeBtn").addEventListener("click", () => {
        copyTextToClipboard(codec.encodeBuildV2(activeBuildObj), "Código completo v:2 copiado.");
      });
      document.getElementById("ovDownloadMdBtn").addEventListener("click", () => {
        const md = buildApi.exportMarkdownGuide(activeBuildObj, session.langMode);
        downloadOrDialog(`${(activeBuildObj.meta.n || "poe2-build").replace(/[^a-z0-9]+/gi, "-")}.md`, md);
      });
      document.getElementById("ovDownloadJsonBtn").addEventListener("click", () => {
        downloadOrDialog(`${(activeBuildObj.meta.n || "poe2-build").replace(/[^a-z0-9]+/gi, "-")}.json`, JSON.stringify(activeBuildObj, null, 2));
      });
      document.getElementById("ovStageNotesInp").addEventListener("change", (e) => {
        if (session.viewOnly) return;
        stage.notes = e.target.value;
        syncActiveBuildToLibrary(true);
      });

      syncReadOnlyControls();
    }

    // =========================================================================
    // TAB 6: EXPORT VIEW (V2 LIBRARY + STATS + DOWNLOADS — NO V1 SILOS)
    // =========================================================================
    function renderExportSavedBuilds() {
      const container = document.getElementById("savedBuildsList");
      if (!container) return;
      const list = library.builds || [];
      if (list.length === 0) {
        container.innerHTML = `<div class="muted-desc">Aún no hay builds guardadas en la biblioteca persistente.</div>`;
        return;
      }
      container.innerHTML = list
        .map((b) => {
          const isActive = b.id === library.activeBuildId;
          return `
            <div class="saved-build-item" style="${isActive ? "border-color:var(--gold-bright)" : ""}">
              <div style="min-width:0;flex:1">
                <strong style="color:${isActive ? "var(--gold-bright)" : "var(--text-main)"}">${esc(b.name)}${isActive ? " (Activa)" : ""}</strong>
                <div class="muted-desc">${esc(b.className || "")} · ${esc(b.ascName || "Base")} · Nvl ${b.level || 100} · ${(b.totalDps || 0).toLocaleString()} DPS</div>
              </div>
              <div class="btn-row">
                <button type="button" class="btn-secondary exp-load-btn" data-bid="${esc(b.id)}">Cargar</button>
                <button type="button" class="btn-secondary exp-ai-btn" data-bid="${esc(b.id)}" title="Copiar lectura completa para IA">🤖</button>
                <button type="button" class="btn-secondary exp-copy-btn" data-bid="${esc(b.id)}" title="Copiar código v:2">📋</button>
                <button type="button" class="btn-secondary exp-del-btn" data-bid="${esc(b.id)}" title="Eliminar build">✕</button>
              </div>
            </div>`;
        })
        .join("");

      container.querySelectorAll(".exp-load-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const rec = library.builds.find((x) => x.id === btn.dataset.bid);
          if (!rec) return;
          syncActiveBuildToLibrary(false);
          loadBuildIntoEditor(rec, rec.id);
          showToast(`Build "${rec.name}" cargada.`);
        })
      );
      container.querySelectorAll(".exp-ai-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const rec = library.builds.find((x) => x.id === btn.dataset.bid);
          if (!rec) return;
          const targetBuild = rec.id === library.activeBuildId && activeBuildObj ? activeBuildObj : codec.decodeAnyBuild(rec.code);
          const aiTxt = buildApi.exportAiReadableBuild(targetBuild, {
            langMode: session.langMode,
            scope: "active",
            includeCode: false,
            includeV2Spec: false,
          });
          copyTextToClipboard(aiTxt, `Resumen para IA de "${rec.name}" copiado.`);
        })
      );
      container.querySelectorAll(".exp-copy-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const rec = library.builds.find((x) => x.id === btn.dataset.bid);
          if (!rec) return;
          copyTextToClipboard(rec.code, "Código v:2 copiado.");
        })
      );
      container.querySelectorAll(".exp-del-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          if (library.builds.length <= 1) {
            showToast("Debe quedar al menos 1 build en la biblioteca.");
            return;
          }
          const id = btn.dataset.bid;
          library.builds = library.builds.filter((x) => x.id !== id);
          if (library.activeBuildId === id) {
            loadBuildIntoEditor(library.builds[0], library.builds[0].id);
          } else {
            persistState();
            renderExportSavedBuilds();
          }
          showToast("Build eliminada.");
        })
      );
    }

    function generateV2StatsSummary(ev) {
      if (!ev) return "";
      const { stage, calc, val } = ev;
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const b = engine.getBudget();
      const m = calc.mainSkillDps || {};
      const r = calc.defences.resistances;
      return [
        `# ${activeBuildObj.meta.n || "PoE 2 Build"} — ${stage.name}`,
        `Clase: ${cls.name} (${asc ? asc.name : "Base"}) | Nivel: ${stage.l} | Pasivos: ${b.totalUsed}/${b.maxTotalPoints} | Asc: ${b.ascSpent}/${b.maxAscendancyPoints}`,
        `Atributos: Fue ${calc.attributes.totalStr} / Des ${calc.attributes.totalDex} / Int ${calc.attributes.totalInt}`,
        `Espíritu: ${calc.spirit.reservedActive}/${calc.spirit.max}`,
        `Habilidad Principal: ${m.name || "—"} | Total DPS: ${(m.totalDps || 0).toLocaleString()} (Golpe: ${(m.hitDps || 0).toLocaleString()}, Veneno: ${((m.normalPoisonDps || 0) + (m.necroticTotalDps || 0)).toLocaleString()})`,
        `Defensas: Vida ${calc.defences.maxLife} | ES ${calc.defences.maxEs} | Evasión ${calc.defences.evasion} | Armadura ${calc.defences.armour} | EHP ${calc.defences.ehp.toLocaleString()} | Mov +${calc.defences.moveSpeedPct}%`,
        `Resistencias: Fuego ${r.rawFire}% | Frío ${r.rawCold}% | Rayo ${r.rawLight}% | Caos ${r.rawChaos}%`,
        `Avisos de validación: ${val.issues.length}`,
        ...(val.issues.length ? val.issues.map((i) => `- ${i.detail}`) : []),
      ].join("\n");
    }

    // =========================================================================
    // PATCH MODAL (GGG OFFICIAL ONLY)
    // =========================================================================
    function openPatchModal() {
      const modal = document.getElementById("patchModal");
      const titleEl = document.querySelector("#patchModal .modal-header h3");
      if (titleEl) titleEl.textContent = "🔄 Actualizador de Parches Oficiales (Solo Dominios GGG)";
      const metaEl = document.getElementById("patchModalMeta");
      const bodyEl = document.getElementById("patchModalBody");
      const impacts = detectImpactsForActiveBuild();

      metaEl.textContent = `Versión en caché: ${patchCache.patchVersion || "Seed"} · Última comprobación: ${patchCache.lastCheckedAt ? new Date(patchCache.lastCheckedAt).toLocaleString() : "Nunca (Base Local)"}`;

      const impactHtml =
        impacts.length === 0
          ? `<div class="badge-chip ok">✅ Ningún elemento de tu build actual aparece afectado en las notas de parche cacheadas.</div>`
          : `<div class="kpi-box" style="border-color:#f5b942">
              <strong style="color:#ffd166">⚠️ Impacto Detectado en tu Build Actual (${impacts.length})</strong>
              <ul style="margin:6px 0 0 18px;font-size:12px">
                ${impacts.map((im) => `<li><strong>[${esc(im.stage)} · ${esc(im.elementName || im.name)}]</strong> ${esc(im.text)}</li>`).join("")}
              </ul>
            </div>`;

      const logsHtml = (patchSyncLogs.length ? patchSyncLogs : patchCache.lastSyncLogs || [])
        .map((l) => `<div class="patch-log-row"><span><strong>${esc(l.step)}</strong><br/><span class="muted-desc">${esc(l.url)}</span></span><span>${esc(l.status)} · ${esc(l.detail || "")}</span></div>`)
        .join("");

      const changesHtml = (patchCache.changelog || [])
        .slice(0, 100)
        .map((c) => `<div class="patch-log-row"><span><span class="badge-chip">${esc(c.category)}</span> ${esc(c.text)}</span></div>`)
        .join("");

      bodyEl.innerHTML = `
        <div class="card-head-row">
          <div class="muted-desc">Dominios permitidos: únicamente servidores oficiales de Grinding Gear Games (pathofexile.com y github.com/grindinggear/poe2-skilltree-export).</div>
          <button type="button" id="runGggSyncBtn" class="btn-primary">🔄 Actualizar desde Servidores Oficiales GGG</button>
        </div>
        ${impactHtml}
        ${logsHtml ? `<div><strong>Registro de Conexión Oficial:</strong><div style="display:flex;flex-direction:column;gap:5px;margin-top:6px">${logsHtml}</div></div>` : ""}
        <div>
          <strong>Notas de Parche (${(patchCache.changelog || []).length} entradas):</strong>
          <div style="display:flex;flex-direction:column;gap:5px;margin-top:6px;max-height:280px;overflow-y:auto">
            ${changesHtml || `<div class="muted-desc">Sin cambios cacheados. Pulsa Actualizar para consultar a GGG.</div>`}
          </div>
        </div>
      `;

      document.getElementById("runGggSyncBtn").addEventListener("click", async () => {
        if (!desktop) {
          showToast("La sincronización online directa requiere abrir la app de escritorio Electron.");
          return;
        }
        const btn = document.getElementById("runGggSyncBtn");
        btn.disabled = true;
        btn.textContent = "Consultando GGG...";
        const res = await desktop.checkForPatchUpdates({ force: true });
        patchSyncLogs = res.logs || [];
        if (res.patchCache) {
          patchCache = res.patchCache;
          catalog.rebuild(patchCache);
        }
        if (res.ok) showToast("Sincronización oficial GGG completada.");
        else showToast("Sin conexión o limitado por Cloudflare/GGG — usando caché local.");
        openPatchModal();
        refreshAllViews();
      });

      modal.classList.remove("hidden");
    }

    // =========================================================================
    // INTEGRATED GITHUB REPOSITORY AUTO-UPDATER MODAL
    // =========================================================================
    function renderAppUpdateModal() {
      const modal = document.getElementById("appUpdateModal");
      const metaEl = document.getElementById("appUpdateModalMeta");
      const bodyEl = document.getElementById("appUpdateModalBody");
      if (!modal || !metaEl || !bodyEl) return;

      const repoUrl = (appUpdateState.info && appUpdateState.info.repoUrl) || "https://github.com/El-Ronin/poe2-build-planner";
      const info = appUpdateState.info;
      const chk = appUpdateState.checkResult;

      if (!desktop || typeof desktop.getAppUpdateInfo !== "function") {
        metaEl.textContent = "Entorno navegador (sin puente Electron)";
        bodyEl.innerHTML = `
          <div class="update-status-card">
            <strong>ℹ️ Actualizador integrado disponible en la app de escritorio</strong>
            <p class="muted-desc">Estás ejecutando la versión web en navegador. Para comprobar e instalar actualizaciones automáticamente desde GitHub, abre la aplicación de escritorio Electron o visita el repositorio:</p>
            <div><a class="update-repo-link" href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">El-Ronin/poe2-build-planner ↗</a></div>
          </div>
        `;
        return;
      }

      const curVer = (chk && chk.currentVersion) || (info && info.currentVersion) || "—";
      const modeLabel = ((chk && chk.installMode) || (info && info.installMode)) === "git" ? "Repositorio Git" : "Instalador EXE";
      const branch = info && info.currentBranch ? info.currentBranch : "—";
      const commit = (chk && chk.currentCommit) || (info && info.currentCommit) || "—";
      const dirty = Boolean((chk && chk.dirtyWorkingTree) || (info && info.dirtyWorkingTree));

      metaEl.textContent = `Versión local: v${curVer} · Modo: ${modeLabel} · Commit: ${commit}`;

      let statusHtml = `<div class="update-status-card"><strong>ℹ️ Estado sin comprobar</strong><span class="muted-desc">Pulsa "Comprobar Actualizaciones" para consultar GitHub.</span></div>`;
      if (appUpdateState.checking) {
        statusHtml = `<div class="update-status-card"><strong>⏳ Comprobando actualizaciones en GitHub...</strong><span class="muted-desc">Consultando releases, commits y package.json remoto.</span></div>`;
      } else if (chk) {
        if (chk.state === "up_to_date") {
          statusHtml = `<div class="update-status-card status-ok">
            <strong style="color:#7ee8b2">✓ Actualizado</strong>
            <span class="muted-desc">Tienes la última versión disponible (v${esc(curVer)} · ${esc(commit)}).${chk.checkedAt ? ` Comprobado: ${esc(new Date(chk.checkedAt).toLocaleString())}` : ""}</span>
          </div>`;
        } else if (chk.state === "update_available") {
          statusHtml = `<div class="update-status-card status-available">
            <strong style="color:#ffd87a">⬆ Nueva versión disponible</strong>
            <span class="muted-desc">
              Remota: <strong>v${esc(chk.remoteVersion || "?")}</strong>
              ${chk.remoteCommit ? ` · Commit ${esc(chk.remoteCommit)}` : ""}
              ${chk.behindCount > 0 ? ` · ${chk.behindCount} commit(s) pendiente(s)` : ""}
            </span>
          </div>`;
        } else {
          statusHtml = `<div class="update-status-card status-error">
            <strong style="color:#ff9b9b">⚠ Error de conexión</strong>
            <span class="muted-desc">${esc(chk.error || "No se pudo conectar con GitHub.")}</span>
          </div>`;
        }
      }

      const progressPct = appUpdateState.progress ? Math.max(0, Math.min(100, Number(appUpdateState.progress.percent) || 0)) : 0;
      const progressHtml =
        appUpdateState.checking || appUpdateState.applying || appUpdateState.progress
          ? `<div class="update-progress-wrap">
              <div class="card-head-row" style="font-size:11.5px">
                <span>${esc((appUpdateState.progress && appUpdateState.progress.message) || "Procesando...")}</span>
                <span>${progressPct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
            </div>`
          : "";

      const applyResultHtml = appUpdateState.applyResult
        ? appUpdateState.applyResult.ok
          ? `<div class="update-status-card status-ok">
              <strong style="color:#7ee8b2">✓ Actualización completada</strong>
              <span class="muted-desc">${esc(appUpdateState.applyResult.message || "Aplicación actualizada.")}</span>
              ${appUpdateState.applyResult.needsReload ? `<div><button type="button" id="reloadAfterUpdateBtn" class="btn-primary">↻ Recargar App</button></div>` : ""}
            </div>`
          : `<div class="update-status-card status-error">
              <strong style="color:#ff9b9b">⚠ Error al instalar la actualización</strong>
              <span class="muted-desc">${esc(appUpdateState.applyResult.error || "Error desconocido.")}</span>
            </div>`
        : "";

      const confirmBoxHtml = appUpdateState.confirmPending
        ? `<div class="update-confirm-box">
            <strong>¿Confirmas instalar la actualización ahora?</strong>
            <span class="muted-desc">
              ${
                ((chk && chk.installMode) || (info && info.installMode)) === "git"
                  ? dirty
                    ? "Hay cambios locales sin guardar: se creará un respaldo automático con git stash antes de ejecutar git pull --ff-only origin main."
                    : "Se ejecutará git pull --ff-only origin main y npm install solo si cambió package.json."
                  : "Se descargará el instalador .exe oficial desde la release de GitHub y se abrirá para completar la actualización."
              }
            </span>
            <div class="btn-row">
              <button type="button" id="confirmAppUpdateBtn" class="btn-primary">Sí, instalar ahora</button>
              <button type="button" id="cancelAppUpdateBtn" class="btn-secondary">Cancelar</button>
            </div>
          </div>`
        : "";

      const changelog = chk && Array.isArray(chk.changelog) ? chk.changelog : [];
      const changelogHtml =
        changelog.length > 0
          ? `<div>
              <strong>Cambios recientes / Changelog (${changelog.length}):</strong>
              <div class="update-changelog-list" style="margin-top:6px">
                ${changelog
                  .map(
                    (c) => `<div class="patch-log-row">
                      <span><span class="badge-chip gold">${esc(c.sha || "")}</span> ${esc(c.message || "")}</span>
                      <span class="muted-desc" style="white-space:nowrap">${esc(c.date || "")}</span>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>`
          : "";

      const releaseNotesHtml =
        chk && chk.releaseNotes
          ? `<div>
              <strong>Notas de la Release (${esc(chk.releaseTitle || chk.remoteVersion || "")}):</strong>
              <pre class="update-notes-pre" style="margin-top:6px">${esc(chk.releaseNotes)}</pre>
            </div>`
          : "";

      const canInstall = Boolean(chk && chk.state === "update_available" && !appUpdateState.applying && !appUpdateState.checking);

      bodyEl.innerHTML = `
        <div class="update-meta-grid">
          <div class="kpi-box"><div class="kpi-label">Versión Actual</div><div class="kpi-val" style="font-size:16px">v${esc(curVer)}</div></div>
          <div class="kpi-box"><div class="kpi-label">Modo de Instalación</div><div class="kpi-val" style="font-size:15px">${esc(modeLabel)}</div></div>
          <div class="kpi-box"><div class="kpi-label">Rama / Commit</div><div class="kpi-val" style="font-size:14px">${esc(branch)} · ${esc(commit)}</div></div>
          <div class="kpi-box"><div class="kpi-label">Repositorio</div><div><a href="${esc(repoUrl)}" id="openAppRepoLink" class="update-repo-link">El-Ronin/poe2-build-planner ↗</a></div></div>
        </div>
        ${dirty ? `<div class="badge-chip err" style="padding:6px 10px;border-radius:6px">⚠ Árbol de trabajo local con cambios sin guardar (se respaldará automáticamente con git stash al actualizar).</div>` : ""}
        ${statusHtml}
        ${applyResultHtml}
        ${confirmBoxHtml}
        ${progressHtml}
        <div class="btn-row">
          <button type="button" id="runAppUpdateCheckBtn" class="btn-secondary"${appUpdateState.checking || appUpdateState.applying ? " disabled" : ""}>🔍 Comprobar Actualizaciones</button>
          ${canInstall && !appUpdateState.confirmPending ? `<button type="button" id="startAppUpdateInstallBtn" class="btn-primary">⬆️ Instalar Actualización</button>` : ""}
        </div>
        ${releaseNotesHtml}
        ${changelogHtml}
      `;

      const repoLink = document.getElementById("openAppRepoLink");
      if (repoLink) {
        repoLink.addEventListener("click", (e) => {
          e.preventDefault();
          const targetUrl = (chk && chk.releaseUrl) || repoUrl;
          if (desktop.openExternalRepoUrl) desktop.openExternalRepoUrl(targetUrl).catch(() => {});
        });
      }

      const checkBtn = document.getElementById("runAppUpdateCheckBtn");
      if (checkBtn) {
        checkBtn.addEventListener("click", () => runAppUpdateCheck(false));
      }

      const startBtn = document.getElementById("startAppUpdateInstallBtn");
      if (startBtn) {
        startBtn.addEventListener("click", () => {
          appUpdateState.confirmPending = true;
          renderAppUpdateModal();
        });
      }

      const cancelBtn = document.getElementById("cancelAppUpdateBtn");
      if (cancelBtn) {
        cancelBtn.addEventListener("click", () => {
          appUpdateState.confirmPending = false;
          renderAppUpdateModal();
        });
      }

      const confirmBtn = document.getElementById("confirmAppUpdateBtn");
      if (confirmBtn) {
        confirmBtn.addEventListener("click", async () => {
          appUpdateState.confirmPending = false;
          appUpdateState.applying = true;
          appUpdateState.applyResult = null;
          appUpdateState.progress = { percent: 5, message: "Iniciando actualización..." };
          renderAppUpdateModal();
          try {
            const res = await desktop.applyAppUpdate({ autoStash: true });
            appUpdateState.applyResult = res;
            if (res && res.ok) {
              appUpdateState.info = await desktop.getAppUpdateInfo().catch(() => appUpdateState.info);
              showToast("Actualización instalada correctamente.");
            } else {
              showToast(`Error al actualizar: ${(res && res.error) || "desconocido"}`);
            }
          } catch (err) {
            appUpdateState.applyResult = { ok: false, error: err.message || String(err) };
          } finally {
            appUpdateState.applying = false;
            renderAppUpdateModal();
          }
        });
      }

      const reloadBtn = document.getElementById("reloadAfterUpdateBtn");
      if (reloadBtn) {
        reloadBtn.addEventListener("click", () => {
          if (desktop.reloadApp) desktop.reloadApp();
          else window.location.reload();
        });
      }
    }

    async function runAppUpdateCheck(silent = false) {
      if (!desktop || typeof desktop.checkAppUpdate !== "function") return;
      if (appUpdateState.checking) return;
      appUpdateState.checking = true;
      appUpdateState.applyResult = null;
      appUpdateState.confirmPending = false;
      if (!silent) {
        appUpdateState.progress = { percent: 5, message: "Conectando con GitHub..." };
        renderAppUpdateModal();
      }
      try {
        if (!appUpdateState.info && desktop.getAppUpdateInfo) {
          appUpdateState.info = await desktop.getAppUpdateInfo();
        }
        const res = await desktop.checkAppUpdate({ silent });
        appUpdateState.checkResult = res;
        const badge = document.getElementById("appUpdateBadge");
        if (badge) badge.classList.toggle("hidden", !(res && res.state === "update_available"));
        if (!silent) {
          if (res && res.state === "update_available") showToast(`Nueva actualización disponible: v${res.remoteVersion || "?"}`);
          else if (res && res.state === "up_to_date") showToast("Tu aplicación ya está actualizada.");
          else if (res && res.error) showToast("No se pudo comprobar actualizaciones en GitHub.");
        }
      } catch (err) {
        if (!silent) {
          appUpdateState.checkResult = { ok: false, state: "error", error: err.message || String(err) };
        }
      } finally {
        appUpdateState.checking = false;
        appUpdateState.progress = null;
        if (!silent) renderAppUpdateModal();
      }
    }

    async function openAppUpdateModal() {
      const modal = document.getElementById("appUpdateModal");
      if (!modal) return;
      modal.classList.remove("hidden");
      if (desktop && typeof desktop.onAppUpdateProgress === "function" && !appUpdateState.unsubscribeProgress) {
        appUpdateState.unsubscribeProgress = desktop.onAppUpdateProgress((prog) => {
          appUpdateState.progress = prog;
          if (!modal.classList.contains("hidden")) renderAppUpdateModal();
        });
      }
      if (desktop && typeof desktop.getAppUpdateInfo === "function") {
        try {
          appUpdateState.info = await desktop.getAppUpdateInfo();
          if (appUpdateState.info && appUpdateState.info.cachedCheck && !appUpdateState.checkResult) {
            appUpdateState.checkResult = appUpdateState.info.cachedCheck;
          }
        } catch (_) {}
      }
      renderAppUpdateModal();
    }

    function downloadOrDialog(filename, content) {
      if (desktop) {
        desktop.exportFileDialog({ defaultName: filename, content });
      } else {
        const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    }

    function refreshAllViews(saveNow = true) {
      const ev = evaluateCurrent(calcSetMode);
      updateGlobalBars(ev);
      try {
        if (currentView === "tree") {
          if (global.Poe2Planner.renderQuickDrawer) global.Poe2Planner.renderQuickDrawer();
          const jewelsDrawer = document.getElementById("treeJewelsDrawer");
          if (jewelsDrawer && !jewelsDrawer.classList.contains("collapsed")) {
            renderTreeJewelsDrawer(ev);
          }
          renderer._resize();
          renderer.needsRender = true;
          renderer.render();
        } else if (currentView === "builds") {
          renderBuildsLibrary();
        } else if (currentView === "gems") {
          renderGemsView(ev);
        } else if (currentView === "items") {
          renderItemsView(ev);
        } else if (currentView === "stats") {
          renderPobCalcSection(ev);
          if (global.Poe2Planner.renderStatsView) global.Poe2Planner.renderStatsView();
        } else if (currentView === "overview") {
          renderOverviewView(ev);
        } else if (currentView === "export") {
          const bNameEl = document.getElementById("buildNameInput");
          const bSkillsEl = document.getElementById("buildSkillsInput");
          const aiGoalEl = document.getElementById("aiGoalSelect");
          const aiNotesEl = document.getElementById("aiNotesInput");
          if (bNameEl) bNameEl.value = activeBuildObj.meta.n || "";
          if (bSkillsEl) bSkillsEl.value = activeBuildObj.meta.sk || "";
          if (aiGoalEl) aiGoalEl.value = activeBuildObj.meta.g || "full_build";
          if (aiNotesEl) aiNotesEl.value = activeBuildObj.meta.nt || "";

          const shareEl = document.getElementById("shareCodeInput");
          if (shareEl) shareEl.value = codec.encodeBuildV2(activeBuildObj);
          refreshAiPromptOutput();
          renderExportSavedBuilds();
        }
      } catch (err) {
        console.error("Error rendering view", currentView, err);
        capturedErrors.push(err.message || String(err));
        const rootMap = { gems: "gemsViewRoot", items: "itemsViewRoot", overview: "overviewViewRoot", builds: "buildsLibraryGrid" };
        const errRoot = rootMap[currentView] && document.getElementById(rootMap[currentView]);
        if (errRoot) {
          errRoot.innerHTML = `<div class="panel-card" style="border-color:#ff4d4d"><h3 style="color:#ff8a8a">Error al renderizar la vista (${esc(currentView)})</h3><pre class="muted-desc">${esc(err.stack || err.message)}</pre></div>`;
        }
      }
      syncReadOnlyControls();
      if (saveNow) syncActiveBuildToLibrary(true, ev);
    }

    // =========================================================================
    // CONNECT POE2PLANNER HOOKS (NO LEGACY CAPTURE MOUSEUP ON #treeCanvas!)
    // =========================================================================
    global.Poe2Planner.canEdit = () => !session.viewOnly;
    global.Poe2Planner.onTreeMutated = () => refreshAllViews(true);
    global.Poe2Planner.onJewelSocketClick = (nid) => openTreeJewelsDrawer(nid);

    // Wire Dual Right Drawers (never collide)
    const jewelsDrawerToggleBtn = document.getElementById("jewelsDrawerToggleBtn");
    const jewelsDrawerCloseBtn = document.getElementById("jewelsDrawerCloseBtn");
    const drawerAddJewelBtn = document.getElementById("drawerAddJewelBtn");
    const drawerGoItemsBtn = document.getElementById("drawerGoItemsBtn");
    const quickToggleBtn = document.getElementById("drawerToggleBtn");
    const quickCloseBtn = document.getElementById("drawerCloseBtn");

    if (jewelsDrawerToggleBtn) {
      jewelsDrawerToggleBtn.addEventListener("click", () => {
        setRightDrawerState("jewels");
        renderTreeJewelsDrawer(evaluateCurrent());
      });
    }
    if (jewelsDrawerCloseBtn) {
      jewelsDrawerCloseBtn.addEventListener("click", () => setRightDrawerState("none"));
    }
    if (drawerAddJewelBtn) {
      drawerAddJewelBtn.addEventListener("click", () => {
        if (session.viewOnly) return;
        const stage = getActiveStage();
        if (!stage) return;
        if (!Array.isArray(stage.items.jewels)) stage.items.jewels = [];
        stage.items.jewels.push(buildJewelDefault());
        refreshAllViews();
      });
    }
    if (drawerGoItemsBtn) {
      drawerGoItemsBtn.addEventListener("click", () => {
        switchView("items");
        setTimeout(() => {
          const sec = document.getElementById("standaloneTreeJewelsSection");
          if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
      });
    }
    // Intercept quick summary drawer toggle/close so toggle stack stays in sync & drawers never overlap
    if (quickToggleBtn) {
      quickToggleBtn.addEventListener(
        "click",
        (e) => {
          e.stopImmediatePropagation();
          setRightDrawerState("quick");
          if (global.Poe2Planner.renderQuickDrawer) global.Poe2Planner.renderQuickDrawer();
        },
        true
      );
    }
    if (quickCloseBtn) {
      quickCloseBtn.addEventListener(
        "click",
        (e) => {
          e.stopImmediatePropagation();
          setRightDrawerState("none");
        },
        true
      );
    }

    // Wire UI Events
    document.querySelectorAll(".nav-tab").forEach((btn) =>
      btn.addEventListener("click", () => switchView(btn.dataset.view))
    );
    document.getElementById("goOverviewBtn").addEventListener("click", () => switchView("overview"));

    document.getElementById("langModeSelect").addEventListener("change", (e) => {
      session.langMode = e.target.value;
      refreshAllViews();
    });

    document.getElementById("viewEditToggleBtn").addEventListener("click", () => {
      session.viewOnly = !session.viewOnly;
      refreshAllViews();
      showToast(session.viewOnly ? "🔒 Modo Solo Lectura activado." : "✏️ Modo Edición activado.");
    });

    const bannerEnableEditBtn = document.getElementById("bannerEnableEditBtn");
    if (bannerEnableEditBtn) {
      bannerEnableEditBtn.addEventListener("click", () => {
        session.viewOnly = false;
        refreshAllViews();
        showToast("✏️ Modo Edición activado.");
      });
    }

    document.getElementById("spiritBaseSelect").addEventListener("change", (e) => {
      if (session.viewOnly) return;
      const st = getActiveStage();
      if (st) st.spBase = Number(e.target.value) || 0;
      refreshAllViews();
    });

    // Stage bar actions
    document.getElementById("addStageBtn").addEventListener("click", () => {
      if (session.viewOnly) return;
      const st = buildApi.addStage(activeBuildObj, `Etapa ${activeBuildObj.stages.length + 1}`);
      buildApi.applyStageTreeToEngine(st);
      refreshAllViews();
    });
    document.getElementById("cloneStageBtn").addEventListener("click", () => {
      if (session.viewOnly) return;
      const cur = getActiveStage();
      buildApi.syncStageTreeFromEngine(cur);
      const clone = JSON.parse(JSON.stringify(cur));
      clone.id = `stage_${Date.now().toString(36)}`;
      clone.name = `${cur.name} (Copia)`;
      activeBuildObj.stages.push(clone);
      activeBuildObj.activeStage = activeBuildObj.stages.length - 1;
      buildApi.applyStageTreeToEngine(clone);
      refreshAllViews();
    });
    document.getElementById("renameStageBtn").addEventListener("click", () => {
      if (session.viewOnly) return;
      const cur = getActiveStage();
      const next = window.prompt("Nuevo nombre para la etapa:", cur.name);
      if (next && next.trim()) {
        cur.name = next.trim();
        refreshAllViews();
      }
    });
    document.getElementById("deleteStageBtn").addEventListener("click", () => {
      if (session.viewOnly) return;
      if (activeBuildObj.stages.length <= 1) {
        showToast("Debe quedar al menos 1 etapa en la build.");
        return;
      }
      activeBuildObj.stages.splice(activeBuildObj.activeStage, 1);
      activeBuildObj.activeStage = Math.max(0, activeBuildObj.activeStage - 1);
      buildApi.applyStageTreeToEngine(getActiveStage());
      refreshAllViews();
    });

    // Fast Build Switcher Popover
    const switcherPop = document.getElementById("buildSwitcherPopover");
    function renderSwitcherList() {
      const q = i18n.normalizeSearch(document.getElementById("switcherSearchInput").value);
      const el = document.getElementById("switcherList");
      const list = (library.builds || []).filter((b) => !q || i18n.normalizeSearch(`${b.name} ${b.className}`).includes(q));
      el.innerHTML = list
        .map(
          (b) => `
          <div class="sp-item${b.id === library.activeBuildId ? " active" : ""}" data-bid="${esc(b.id)}">
            <div>
              <div class="sp-item-title">${esc(b.name)}</div>
              <div class="sp-item-sub">${esc(b.className)} · ${esc(b.ascName)} · Nvl ${b.level} · ${(b.totalDps || 0).toLocaleString()} DPS</div>
            </div>
            ${b.issuesCount > 0 ? `<span class="req-dot"></span>` : `<span style="color:#7ee8b2">✓</span>`}
          </div>`
        )
        .join("");
      el.querySelectorAll(".sp-item").forEach((row) =>
        row.addEventListener("click", () => {
          const rec = library.builds.find((x) => x.id === row.dataset.bid);
          if (!rec) return;
          syncActiveBuildToLibrary(false);
          switcherPop.classList.add("hidden");
          loadBuildIntoEditor(rec, rec.id);
          showToast(`Cambiado a "${rec.name}".`);
        })
      );
    }

    document.getElementById("buildSwitcherBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      switcherPop.classList.toggle("hidden");
      if (!switcherPop.classList.contains("hidden")) renderSwitcherList();
    });
    document.getElementById("switcherSearchInput").addEventListener("input", renderSwitcherList);
    document.addEventListener("click", (e) => {
      if (!switcherPop.contains(e.target) && !e.target.closest("#buildSwitcherBtn")) {
        switcherPop.classList.add("hidden");
      }
    });

    const createNewBuildAction = () => {
      syncActiveBuildToLibrary(false);
      const nb = buildApi.createBuild(`Nueva Build ${library.builds.length + 1}`);
      const newId = `bld_${Date.now().toString(36)}`;
      switcherPop.classList.add("hidden");
      loadBuildIntoEditor(nb, newId);
      showToast("Nueva build creada.");
    };
    document.getElementById("quickNewBuildBtn").addEventListener("click", createNewBuildAction);
    document.getElementById("switcherNewBtn").addEventListener("click", createNewBuildAction);
    document.getElementById("libNewBuildBtn").addEventListener("click", createNewBuildAction);
    document.getElementById("libPresetSombraBtn").addEventListener("click", () => {
      syncActiveBuildToLibrary(false);
      loadBuildIntoEditor(codec.createDefaultSombraBuild(), `bld_${Date.now().toString(36)}`);
      showToast("Preset Sombra Assassin cargado.");
    });

    document.getElementById("switcherDupBtn").addEventListener("click", () => {
      syncActiveBuildToLibrary(false);
      const clone = codec.decodeAnyBuild(codec.encodeBuildV2(activeBuildObj));
      clone.meta.n = `${clone.meta.n} (Copia)`;
      switcherPop.classList.add("hidden");
      loadBuildIntoEditor(clone, `bld_${Date.now().toString(36)}`);
    });
    document.getElementById("switcherManageBtn").addEventListener("click", () => {
      switcherPop.classList.add("hidden");
      switchView("builds");
    });

    document.getElementById("libSearchInput").addEventListener("input", (e) => {
      libFilterText = e.target.value;
      renderBuildsLibrary();
    });
    document.getElementById("libImportCodeBtn").addEventListener("click", async () => {
      let code = null;
      if (desktop) {
        const res = await desktop.importFileDialog({});
        if (res && res.ok) code = res.content;
      }
      if (!code) code = window.prompt("Pega el código v:2, v:1 o JSON de la build:");
      if (!code) return;
      try {
        const decoded = codec.decodeAnyBuild(code);
        loadBuildIntoEditor(decoded, `bld_${Date.now().toString(36)}`);
        showToast("Build importada a la biblioteca.");
      } catch (err) {
        showToast(`Error al importar: ${err.message}`);
      }
    });
    document.getElementById("libExportBackupBtn").addEventListener("click", async () => {
      syncActiveBuildToLibrary(true);
      if (desktop) {
        const res = await desktop.exportLibraryBackup();
        if (res && res.ok) showToast("Backup de biblioteca guardado.");
      } else {
        downloadOrDialog("poe2-library-backup.json", JSON.stringify(library, null, 2));
      }
    });
    document.getElementById("libImportBackupBtn").addEventListener("click", async () => {
      if (desktop) {
        const res = await desktop.importLibraryBackup();
        if (res && res.ok && res.library) {
          library = res.library;
          renderBuildsLibrary();
          showToast("Biblioteca restaurada.");
        }
      }
    });

    document.getElementById("hudWarningsPill").addEventListener("click", () => switchView("overview"));
    document.getElementById("patchModalBtn").addEventListener("click", openPatchModal);
    document.getElementById("patchModalClose").addEventListener("click", () =>
      document.getElementById("patchModal").classList.add("hidden")
    );

    const appUpdateModalBtn = document.getElementById("appUpdateModalBtn");
    if (appUpdateModalBtn) appUpdateModalBtn.addEventListener("click", openAppUpdateModal);
    const appUpdateModalClose = document.getElementById("appUpdateModalClose");
    if (appUpdateModalClose) {
      appUpdateModalClose.addEventListener("click", () =>
        document.getElementById("appUpdateModal").classList.add("hidden")
      );
    }

    if (desktop && desktop.isDevMode) {
      const topRight = document.querySelector(".topbar-right");
      if (topRight) {
        const devBtn = document.createElement("button");
        devBtn.id = "devAuditBtn";
        devBtn.className = "patch-btn";
        devBtn.style.borderColor = "#d8b062";
        devBtn.style.color = "#f2d28b";
        devBtn.title = "Herramientas de desarrollo sin compilar (F12 DevTools, F5 Recargar, Auditoría)";
        devBtn.textContent = "🛠️ DEV";
        devBtn.addEventListener("click", async () => {
          const modal = document.getElementById("patchModal");
          const metaEl = document.getElementById("patchModalMeta");
          const bodyEl = document.getElementById("patchModalBody");
          document.querySelector("#patchModal .modal-header h3").textContent = "🛠️ Modo Dev / Debug (Código Local Sin Compilar)";
          metaEl.textContent = "Atajos: F12 / Ctrl+Shift+I (DevTools) · F5 / Ctrl+R (Recargar código sin reiniciar)";
          bodyEl.innerHTML = `
            <div class="btn-row">
              <button type="button" id="devOpenToolsBtn" class="btn-secondary">🔍 Abrir / Cerrar DevTools (F12)</button>
              <button type="button" id="devReloadCodeBtn" class="btn-secondary">↻ Recargar Código (F5)</button>
              <button type="button" id="devRunAuditBtn" class="btn-primary">✅ Ejecutar Auditoría (verify_all.js)</button>
            </div>
            <div class="kpi-box" style="margin-top:8px">
              <div class="kpi-label">Resultado de Auditoría Automática</div>
              <pre id="devAuditOutput" style="margin:8px 0 0;white-space:pre-wrap;font-family:Consolas,monospace;font-size:12px;color:#dfe6f3">Pulsa "Ejecutar Auditoría" para verificar todos los motores, codecs, persistencia y reglas PoE 2.</pre>
            </div>
          `;
          modal.classList.remove("hidden");
          document.getElementById("devOpenToolsBtn").addEventListener("click", () => desktop.toggleDevTools());
          document.getElementById("devReloadCodeBtn").addEventListener("click", () => desktop.reloadApp());
          document.getElementById("devRunAuditBtn").addEventListener("click", async () => {
            const outEl = document.getElementById("devAuditOutput");
            outEl.textContent = "Ejecutando scripts/verify_all.js...";
            const res = await desktop.runSelfAudit();
            outEl.style.color = res.ok ? "#7ee8b2" : "#ff9c9c";
            outEl.textContent = `[Exit ${res.exitCode}] ${res.output || "(sin salida)"}`;
          });
        });
        topRight.prepend(devBtn);
      }
    }

    // Export tab v2 handlers (eliminate v1 silos; app.js skips v1 when __poe2V2Managed = true)
    const impBtn = document.getElementById("importCodeBtn");
    if (impBtn) {
      impBtn.addEventListener(
        "click",
        (e) => {
          e.stopImmediatePropagation();
          if (session.viewOnly) return;
          const val = document.getElementById("importCodeInput").value;
          try {
            const decoded = codec.decodeAnyBuild(val);
            loadBuildIntoEditor(decoded, `bld_${Date.now().toString(36)}`);
            showToast("Build v2/v1 importada correctamente.");
          } catch (err) {
            showToast(`Error al importar: ${err.message}`);
          }
        },
        true
      );
    }

    const saveBuildBtn = document.getElementById("saveBuildBtn");
    if (saveBuildBtn) {
      saveBuildBtn.addEventListener("click", () => {
        if (session.viewOnly) return;
        syncActiveBuildToLibrary(true);
        renderExportSavedBuilds();
        showToast(`Build "${activeBuildObj.meta.n || "Sin título"}" guardada en biblioteca.`);
      });
    }

    const saveBuildCopyBtn = document.getElementById("saveBuildCopyBtn");
    if (saveBuildCopyBtn) {
      saveBuildCopyBtn.addEventListener("click", () => {
        if (session.viewOnly) return;
        syncActiveBuildToLibrary(false);
        const clone = codec.decodeAnyBuild(codec.encodeBuildV2(activeBuildObj));
        clone.meta.n = `${clone.meta.n || "Build"} (Copia)`;
        loadBuildIntoEditor(clone, `bld_${Date.now().toString(36)}`);
        renderExportSavedBuilds();
        showToast(`Copia "${clone.meta.n}" guardada en biblioteca.`);
      });
    }

    const copyStatsOnlyBtn = document.getElementById("copyStatsOnlyBtn");
    if (copyStatsOnlyBtn) {
      copyStatsOnlyBtn.addEventListener("click", () => {
        const txt = generateV2StatsSummary(evaluateCurrent());
        navigator.clipboard
          .writeText(txt)
          .then(() => showToast("Resumen de estadísticas PoE 2 copiado."))
          .catch(() => showToast("No se pudo copiar al portapapeles."));
      });
    }

    const downloadMdBtn = document.getElementById("downloadMdBtn");
    if (downloadMdBtn) {
      downloadMdBtn.addEventListener("click", () => {
        const slug = (activeBuildObj.meta.n || "poe2-build").toLowerCase().replace(/[^a-z0-9]+/gi, "-");
        const md = buildApi.exportAiReadableBuild(activeBuildObj, getAiExportOptions());
        downloadOrDialog(`${slug}-ia.md`, md);
      });
    }

    const downloadJsonBtn = document.getElementById("downloadJsonBtn");
    if (downloadJsonBtn) {
      downloadJsonBtn.addEventListener("click", () => {
        const slug = (activeBuildObj.meta.n || "poe2-build").toLowerCase().replace(/[^a-z0-9]+/gi, "-");
        downloadOrDialog(`${slug}.json`, JSON.stringify(activeBuildObj, null, 2));
      });
    }

    // Character controls sync
    ["classSelect", "ascendancySelect", "levelInput", "questInput", "ascMaxSelect"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", () => setTimeout(() => refreshAllViews(true), 25));
    });

    ["buildNameInput", "buildSkillsInput", "aiGoalSelect", "aiNotesInput"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => {
        if (!activeBuildObj || session.viewOnly) return;
        activeBuildObj.meta.n = document.getElementById("buildNameInput").value;
        activeBuildObj.meta.sk = document.getElementById("buildSkillsInput").value;
        activeBuildObj.meta.g = document.getElementById("aiGoalSelect").value;
        activeBuildObj.meta.nt = document.getElementById("aiNotesInput").value;
        refreshAllViews(true);
      });
    });

    // AI Export read-only-safe controls (live update textarea in both Edit and Read-Only modes)
    ["aiExportScopeSelect", "aiIncludeCodeCheck", "includeV2SpecCheck"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", () => refreshAiPromptOutput());
    });

    // Global Red-Dot Hover Tooltip
    const reqTooltip = document.getElementById("reqTooltip");
    document.addEventListener("mouseover", (e) => {
      const dot = e.target.closest(".req-dot");
      if (!dot) return;
      try {
        const list = JSON.parse(dot.dataset.reqIssues || "[]");
        if (!list.length) return;
        reqTooltip.innerHTML = `<div class="req-tooltip-title">⚠️ Requisitos / Reglas no cumplidas</div>${list.map((t) => `<div>• ${esc(t)}</div>`).join("")}`;
        reqTooltip.classList.remove("hidden");
        const r = dot.getBoundingClientRect();
        reqTooltip.style.left = `${Math.min(window.innerWidth - 390, Math.max(8, r.left + 12))}px`;
        reqTooltip.style.top = `${Math.min(window.innerHeight - 160, Math.max(8, r.bottom + 8))}px`;
      } catch (_) {}
    });
    document.addEventListener("mouseout", (e) => {
      if (e.target.closest(".req-dot")) reqTooltip.classList.add("hidden");
    });

    // =========================================================================
    // BOOTSTRAP FROM PERSISTENT DISK MEMORY (OR LOCALSTORAGE FALLBACK)
    // =========================================================================
    async function bootstrap() {
      if (desktop) {
        const loaded = await desktop.loadState();
        if (loaded) {
          if (loaded.library && Array.isArray(loaded.library.builds) && loaded.library.builds.length > 0) {
            library = loaded.library;
          }
          if (loaded.session) Object.assign(session, loaded.session);
          if (loaded.patchCache) {
            patchCache = Object.assign(patchCache, loaded.patchCache);
            catalog.rebuild(patchCache);
          }
        }
      } else {
        try {
          const lRaw = localStorage.getItem("poe2_library_v2");
          if (lRaw) library = JSON.parse(lRaw);
          const sRaw = localStorage.getItem("poe2_session_v2");
          if (sRaw) Object.assign(session, JSON.parse(sRaw));
        } catch (_) {}
      }

      if (!library.builds || library.builds.length === 0) {
        const defaultSombra = codec.createDefaultSombraBuild();
        const defId = "bld_sombra_default";
        library = {
          version: 2,
          activeBuildId: defId,
          builds: [
            {
              id: defId,
              name: defaultSombra.meta.n,
              className: "Shadow",
              ascName: "Assassin",
              level: 95,
              stagesCount: defaultSombra.stages.length,
              mainSkill: "Golpe de Víbora (Viper Strike)",
              totalDps: 0,
              issuesCount: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              code: codec.encodeBuildV2(defaultSombra),
            },
          ],
        };
      }

      document.getElementById("langModeSelect").value = session.langMode || "dual";
      const targetId = session.activeBuildId || library.activeBuildId || library.builds[0].id;
      const targetRec = library.builds.find((b) => b.id === targetId) || library.builds[0];
      loadBuildIntoEditor(targetRec, targetRec.id);
      if (session.activeTab) switchView(session.activeTab);

      if (desktop && desktop.isSmokeTest && desktop.reportSmokeReady) {
        const tabsToAudit = ["builds", "gems", "items", "stats", "overview", "export", "tree"];
        const metrics = {};
        let hasRawColorSuffix = false;

        // Audit all 7 tabs in Edit mode
        session.viewOnly = false;
        for (const t of tabsToAudit) {
          switchView(t);
          if (t === "gems") {
            metrics.gemCardsCount = document.querySelectorAll("#gemsViewRoot .gem-card").length;
            const optsText = Array.from(document.querySelectorAll("#gemsViewRoot select option"))
              .map((o) => o.textContent || "")
              .join("\n");
            if (/\(\s*(?:GREEN|BLUE|RED)\s*\)/i.test(optsText)) hasRawColorSuffix = true;
            // Verify explorer panel exists
            metrics.hasGemExplorer = Boolean(document.getElementById("gemExplorerPanel"));
          }
          if (t === "items") metrics.itemSlotsCount = document.querySelectorAll("#itemsViewRoot .slot-btn").length;
          if (t === "overview") metrics.overviewTablesCount = document.querySelectorAll("#overviewViewRoot .compare-table").length;
        }

        // Verify toggling view-only ON and OFF across key checks
        session.viewOnly = true;
        refreshAllViews(false);
        const bannerEl = document.getElementById("readOnlyBanner");
        const voActive = Boolean(bannerEl && !bannerEl.classList.contains("hidden"));
        session.viewOnly = false;
        refreshAllViews(false);

        const canvasEl = document.getElementById("treeCanvas");
        const clsEl = document.getElementById("classSelect");
        desktop.reportSmokeReady({
          errors: capturedErrors,
          builds: library.builds.length,
          activeBuild: targetRec.name,
          skillsCatalog: catalog.skillGems.length,
          supportsCatalog: catalog.supportGems.length,
          classOptionsCount: clsEl ? clsEl.options.length : 0,
          canvasWidth: canvasEl ? canvasEl.width : 0,
          canvasHeight: canvasEl ? canvasEl.height : 0,
          gemCardsCount: metrics.gemCardsCount || 0,
          itemSlotsCount: metrics.itemSlotsCount || 0,
          overviewTablesCount: metrics.overviewTablesCount || 0,
          hasViewEditToggle: Boolean(document.getElementById("viewEditToggleBtn")),
          hasReadOnlyBanner: Boolean(bannerEl) && voActive,
          hasTreeJewelsDrawer: Boolean(document.getElementById("treeJewelsDrawer")),
          hasAppUpdateBtn: Boolean(document.getElementById("appUpdateModalBtn")),
          hasGemExplorer: Boolean(metrics.hasGemExplorer),
          hasRawColorSuffix,
        });
        return;
      }

      if (desktop && desktop.reportSmokeReady) {
        desktop.reportSmokeReady({
          errors: capturedErrors,
          builds: library.builds.length,
          activeBuild: targetRec.name,
          skillsCatalog: catalog.skillGems.length,
          supportsCatalog: catalog.supportGems.length,
        });
      }

      // Silent background app update check (~3s after startup, non-blocking)
      if (desktop && typeof desktop.checkAppUpdate === "function" && !desktop.isSmokeTest) {
        setTimeout(() => {
          runAppUpdateCheck(true).catch(() => {});
        }, 3000);
      }

      // Auto-check official GGG patch notes in background if stale (> 12h) or legacy PoE 1 forum cache ("3.*")
      const isLegacyPoe1Patch = /^3\./.test(String(patchCache.patchVersion || ""));
      if (desktop && (isLegacyPoe1Patch || !patchCache.lastCheckedAt || Date.now() - Date.parse(patchCache.lastCheckedAt) > 12 * 3600 * 1000)) {
        desktop
          .checkForPatchUpdates({ force: isLegacyPoe1Patch })
          .then((res) => {
            if (res && res.patchCache) {
              patchCache = res.patchCache;
              catalog.rebuild(patchCache);
              refreshAllViews(false);
            }
          })
          .catch(() => {});
      }
    }

    bootstrap();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => setTimeout(initDesktopController, 0));
    } else {
      setTimeout(initDesktopController, 0);
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
