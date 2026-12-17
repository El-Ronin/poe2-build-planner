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
    let gemFilterText = "";
    let libFilterText = "";
    let patchSyncLogs = [];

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

    function renderRedDot(issues, large = false) {
      if (!issues || issues.length === 0) return "";
      const payload = esc(JSON.stringify(issues.map((i) => i.detail || i.shortLabel)));
      return `<span class="req-dot${large ? " req-dot-lg" : ""}" data-req-issues="${payload}"></span>`;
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

    function syncActiveBuildToLibrary(saveToDisk = true) {
      if (!activeBuildObj) return;
      const stage = getActiveStage();
      if (stage) buildApi.syncStageTreeFromEngine(stage);

      const code = codec.encodeBuildV2(activeBuildObj);
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const ev = evaluateCurrent("set1");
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

      // Sync existing Poe2Planner topbar selects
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

      // View-Only toggle button
      const voBtn = document.getElementById("viewEditToggleBtn");
      voBtn.classList.toggle("active", session.viewOnly);
      voBtn.textContent = session.viewOnly ? "👁️ Solo Vista" : "✏️ Edición";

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
    // TAB 0: MIS BUILDS (BIBLIOTECA PERSISTENTE + CAMBIO RÁPIDO)
    // =========================================================================
    function renderBuildsLibrary() {
      const grid = document.getElementById("buildsLibraryGrid");
      if (!grid) return;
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
            showToast(`Build "${rec.name}" abierta (${act === "view" ? "Solo Vista" : "Edición"}).`);
          } else if (act === "copy") {
            navigator.clipboard.writeText(rec.code).then(() => showToast("Código v:2 copiado."));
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
    // TAB 2: GEMAS DE HABILIDAD, ESPÍRITU Y ASISTENCIA
    // =========================================================================
    function renderGemsView(ev) {
      const root = document.getElementById("gemsViewRoot");
      if (!root || !ev) return;
      const { stage, calc, val } = ev;
      const lang = session.langMode;
      const granted = gemEngine.discoverGrantedSkills(calc.treeAgg, null);
      const spPct1 = Math.min(100, Math.round((calc.spirit.reservedSet1 / Math.max(1, calc.spirit.max)) * 100));
      const spPct2 = Math.min(100, Math.round((calc.spirit.reservedSet2 / Math.max(1, calc.spirit.max)) * 100));

      const skillOptsHtml = (selectedId) =>
        `<option value="">— Seleccionar gema —</option>` +
        catalog.skillGems
          .map(
            (s) =>
              `<option value="${esc(s.id)}"${s.id === selectedId ? " selected" : ""}>${esc(i18n.formatName(s, lang))}${s.spiritCost ? ` [${s.spiritCost} Esp]` : ""}</option>`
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
              const colLabel = String(sp.color || "green").toUpperCase();
              return `<option value="${esc(sp.id)}"${sp.id === selectedId ? " selected" : ""}>${ok ? "✓ " : "⚠ "}${esc(i18n.formatName(sp, lang))} (${colLabel})</option>`;
            })
            .join("")
        );
      };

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
            const supIssues = val.bySupport.get(`${grp.uid}:${sIdx}`) || [];
            const color = (sEv && sEv.supDef && sEv.supDef.color) || "green";
            const optsHtml = supRef.id
              ? baseSupportOpts.replace(`value="${esc(supRef.id)}"`, `value="${esc(supRef.id)}" selected`)
              : baseSupportOpts;
            supRows.push(`
              <div class="support-row">
                <span class="orb orb-${color}"></span>
                <input type="checkbox" class="sup-enable-chk" data-gidx="${idx}" data-sidx="${sIdx}" ${supRef.enabled !== false ? "checked" : ""} title="Activar/Desactivar soporte" />
                <select class="mini-select sup-select" data-gidx="${idx}" data-sidx="${sIdx}" style="flex:1">
                  ${optsHtml}
                </select>
                ${renderRedDot(supIssues)}
                <span class="muted-desc" style="font-size:11px;max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${sEv && sEv.supDef ? esc(lang === "en" ? sEv.supDef.descEn : sEv.supDef.descEs) : ""}</span>
                <button class="icon-btn sup-del-btn" data-gidx="${idx}" data-sidx="${sIdx}" title="Quitar soporte">✕</button>
              </div>
            `);
          }

          return `
            <div class="gem-card${isMain ? " main-skill" : ""}">
              <div class="gem-card-head">
                <div style="display:flex;align-items:center;gap:6px;flex:1">
                  <input type="checkbox" class="gem-enable-chk" data-gidx="${idx}" ${grp.enabled !== false ? "checked" : ""} />
                  <select class="mini-select gem-skill-select" data-gidx="${idx}" style="flex:1;font-weight:700">
                    ${skillOptsHtml(grp.skillId)}
                  </select>
                  ${renderRedDot(grpIssues, true)}
                </div>
                <div class="btn-row">
                  <button class="stage-action-btn${isMain ? " active" : ""} gem-main-btn" data-gidx="${idx}" title="Marcar como Habilidad Principal de DPS">★ Principal</button>
                  <button class="icon-btn gem-del-btn" data-gidx="${idx}" title="Eliminar gema">🗑️</button>
                </div>
              </div>

              <div class="gem-controls-row">
                <label class="muted-desc">Nvl <input type="number" class="mini-input mini-input-num gem-lvl-inp" data-gidx="${idx}" min="1" max="30" value="${grp.lvl || 20}" /></label>
                ${gEval.bonusLvl ? `<span class="badge-chip gold">+${gEval.bonusLvl} Equipo → Nvl ${gEval.effectiveLevel}</span>` : ""}
                <label class="muted-desc">Cal % <input type="number" class="mini-input mini-input-num gem-qual-inp" data-gidx="${idx}" min="0" max="23" value="${grp.qual || 0}" /></label>
                <label class="muted-desc">Huecos <select class="mini-select gem-sock-sel" data-gidx="${idx}">${[2, 3, 4, 5].map((n) => `<option value="${n}"${(grp.sockets || 3) === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
                <label class="muted-desc">Set <select class="mini-select gem-set-sel" data-gidx="${idx}">
                  <option value="both"${grp.set === "both" ? " selected" : ""}>Ambos</option>
                  <option value="set1"${grp.set === "set1" ? " selected" : ""}>Set I</option>
                  <option value="set2"${grp.set === "set2" ? " selected" : ""}>Set II</option>
                </select></label>
                ${gEval.spiritCost ? `<span class="badge-chip">${gEval.spiritCost} Espíritu</span>` : ""}
                ${dpsEntry.totalDps ? `<span class="badge-chip gold">${dpsEntry.totalDps.toLocaleString()} DPS</span>` : ""}
              </div>

              <div class="muted-desc" style="font-size:11px">
                Req: Nvl ${gEval.reqs.reqLevel} · STR ${gEval.reqs.reqStr} · DEX ${gEval.reqs.reqDex} · INT ${gEval.reqs.reqInt}
                ${tags.length ? ` · Etiquetas: ${esc(tags.join(", "))}` : ""}
              </div>

              <div class="supports-list">${supRows.join("")}</div>
              <div>
                <button class="stage-action-btn sup-add-btn" data-gidx="${idx}">+ Hueco de Asistencia</button>
              </div>
            </div>
          `;
        })
        .join("");

      const grantedHtml = granted.length
        ? `<div class="panel-card">
            <h3>✦ Habilidades Otorgadas Automáticamente (Árbol / Ascendencia / Ítems — 0 ranuras)</h3>
            <div class="btn-row">${granted.map((g) => `<span class="badge-chip gold">${esc(g.skillName)} ← ${esc(g.grantedBy)}</span>`).join("")}</div>
          </div>`
        : "";

      root.innerHTML = `
        <div class="panel-card">
          <div class="card-head-row">
            <div>
              <h2>💎 Constructor de Gemas de Habilidad, Espíritu y Asistencia (PoE 2)</h2>
              <p class="muted-desc">Ranuras de gema: ${calc.gemEval.activeGemSlotsUsed} / ${calc.gemEval.maxGemSlots} · Requisitos acumulados de Asistencias: +${calc.gemEval.supportReqStr} STR / +${calc.gemEval.supportReqDex} DEX / +${calc.gemEval.supportReqInt} INT</p>
            </div>
            <button id="addSkillGemBtn" class="btn-primary">+ Añadir Gema Activa / Espíritu</button>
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
        ${grantedHtml}
        <div class="gems-grid">${cardsHtml || `<div class="panel-card"><p class="muted-desc">Pulsa "+ Añadir Gema Activa / Espíritu" para empezar a configurar tus enlaces.</p></div>`}</div>
      `;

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
    // TAB 3: ÍTEMS (MODO DUAL: PRIORIDADES #1..#N + ÍTEM ESPECÍFICO + JOYAS)
    // =========================================================================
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
                <button class="slot-btn${selectedSlotId === m.id ? " active" : ""}" data-slot="${m.id}">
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

      const prioRowsHtml = (slotData.priorities || [])
        .map(
          (p, idx) => `
          <div class="prio-row">
            <span class="prio-rank">#${idx + 1}</span>
            <select class="mini-select prio-stat-sel" data-pidx="${idx}" style="flex:1">
              <option value="">— Stat personalizado —</option>
              ${allAffixesForPrio.map((a) => `<option value="${esc(a.id)}"${a.id === p.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`).join("")}
            </select>
            <input type="text" class="mini-input prio-label-inp" data-pidx="${idx}" value="${esc(p.label || "")}" placeholder="Etiqueta..." style="width:140px" />
            <input type="number" class="mini-input mini-input-num prio-val-inp" data-pidx="${idx}" value="${p.estVal !== null && p.estVal !== undefined ? p.estVal : ""}" placeholder="Est." title="Valor numérico estimado (se suma si no hay ítem específico)" />
            <button class="stage-action-btn prio-up-btn" data-pidx="${idx}" title="Subir prioridad">↑</button>
            <button class="stage-action-btn prio-dn-btn" data-pidx="${idx}" title="Bajar prioridad">↓</button>
            <button class="icon-btn prio-del-btn" data-pidx="${idx}">✕</button>
          </div>`
        )
        .join("");

      const renderAffixList = (kind, arr, pool) =>
        (arr || [])
          .map((m, idx) => {
            const valStr = Array.isArray(m.val) ? `${m.val[0]}-${m.val[1]}` : m.val ?? "";
            return `
              <div class="affix-row">
                <select class="mini-select spec-affix-sel" data-kind="${kind}" data-aidx="${idx}" style="flex:1">
                  <option value="">— Seleccionar ${kind === "prefixes" ? "Prefijo" : "Sufijo"} —</option>
                  ${pool.map((a) => `<option value="${esc(a.id)}"${a.id === m.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`).join("")}
                </select>
                <input type="text" class="mini-input spec-affix-val" data-kind="${kind}" data-aidx="${idx}" value="${esc(valStr)}" placeholder="Valor o min-max" style="width:92px;text-align:center" />
                <button class="icon-btn spec-affix-del" data-kind="${kind}" data-aidx="${idx}">✕</button>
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

      // Tree Jewels section
      const jewelsHtml = `
        <div class="panel-card">
          <div class="card-head-row">
            <div>
              <h3>💠 Joyas del Árbol (${(stage.items.jewels || []).length} configuradas / ${calc.treeAgg.jewelSockets.length} huecos asignados en el Árbol)</h3>
            </div>
            <button id="addJewelBtn" class="btn-secondary">+ Añadir Joya</button>
          </div>
          <div class="grid-2">
            ${(stage.items.jewels || [])
              .map(
                (j, jIdx) => `
              <div class="kpi-box">
                <div class="card-head-row">
                  <strong>Joya #${jIdx + 1} (${esc(j.baseId || "emerald_jewel")})</strong>
                  <button class="icon-btn del-jewel-btn" data-jidx="${jIdx}">✕</button>
                </div>
                ${(j.mods || [])
                  .map(
                    (jm, mIdx) => `
                  <div class="affix-row" style="margin-top:5px">
                    <select class="mini-select jmod-sel" data-jidx="${jIdx}" data-midx="${mIdx}" style="flex:1">
                      ${catalog.affixes
                        .filter((a) => a.kind === "jewel")
                        .map((a) => `<option value="${esc(a.id)}"${a.id === jm.statId ? " selected" : ""}>${esc(i18n.formatName(a, lang))}</option>`)
                        .join("")}
                    </select>
                    <input type="number" class="mini-input mini-input-num jmod-val" data-jidx="${jIdx}" data-midx="${mIdx}" value="${jm.val ?? 6}" />
                  </div>`
                  )
                  .join("")}
                <button class="stage-action-btn add-jmod-btn" data-jidx="${jIdx}">+ Modificador de Joya</button>
              </div>`
              )
              .join("")}
          </div>
        </div>`;

      root.innerHTML = `
        <div class="items-layout">
          <div class="panel-card slot-list-panel">
            <h3>🎒 Ranuras de Equipo (PoE 2)</h3>
            ${leftSlotsHtml}
          </div>

          <div style="display:flex;flex-direction:column;gap:14px">
            <div class="panel-card">
              <div class="card-head-row">
                <div style="display:flex;align-items:center;gap:8px">
                  <h2>${lang === "en" ? slotMeta.labelEn : slotMeta.labelEs}</h2>
                  ${renderRedDot(slotIssues, true)}
                </div>
                <span class="muted-desc">Modo Dual: combina prioridades ordenadas (#1 → #N) e ítem específico sin bloqueos.</span>
              </div>

              <div class="item-editor-split">
                <!-- PANEL A: PRIORIDAD DE ESTADÍSTICAS -->
                <div class="kpi-box" style="display:flex;flex-direction:column;gap:8px">
                  <div class="card-head-row">
                    <strong>📊 Ranking de Prioridades (#1 Más Importante)</strong>
                    <button id="addPrioBtn" class="stage-action-btn">+ Añadir Stat</button>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:5px">
                    ${prioRowsHtml || `<div class="muted-desc">Sin prioridades configuradas aún.</div>`}
                  </div>
                </div>

                <!-- PANEL B: ÍTEM ESPECÍFICO -->
                <div class="kpi-box" style="display:flex;flex-direction:column;gap:8px">
                  <div class="card-head-row">
                    <strong>⚔️ Ítem Específico (Base o Único)</strong>
                    <button id="clearSpecItemBtn" class="stage-action-btn danger">Limpiar Ítem</button>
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
                    ${
                      spec.rarity === "unique"
                        ? `<label class="muted-desc" style="flex:1">Único
                            <select id="specUniqueSel" class="mini-select" style="width:100%">
                              <option value="">— Elegir Único —</option>
                              ${legalUniques.map((u) => `<option value="${esc(u.id)}"${spec.uniqueId === u.id ? " selected" : ""}>${esc(i18n.formatName(u, lang))}</option>`).join("")}
                            </select>
                          </label>`
                        : `<label class="muted-desc" style="flex:1">Base
                            <select id="specBaseSel" class="mini-select" style="width:100%">
                              <option value="">— Elegir Base —</option>
                              ${legalBases.map((b) => `<option value="${esc(b.id)}"${spec.baseId === b.id ? " selected" : ""}>${esc(i18n.formatName(b, lang))} (Nvl ${b.reqLevel})</option>`).join("")}
                            </select>
                          </label>`
                    }
                  </div>

                  ${
                    res
                      ? `<div class="muted-desc" style="font-size:11.5px;border-top:1px solid var(--border-dim);padding-top:6px">
                          Requisitos Base: Nvl <strong>${res.reqLevel}</strong> · STR <strong>${res.reqStr}</strong> · DEX <strong>${res.reqDex}</strong> · INT <strong>${res.reqInt}</strong>
                          ${res.weaponCalc ? `<br/>Arma: ${res.weaponCalc.physMin}–${res.weaponCalc.physMax} Fís · ${res.weaponCalc.aps} APS · ${res.weaponCalc.critChance}% Crit · <strong>${res.weaponCalc.totalDps} DPS Local</strong>` : ""}
                          ${res.armourCalc ? `<br/>Defensas: Arm ${res.armourCalc.armour} · Ev ${res.armourCalc.evasion} · ES ${res.armourCalc.es}${res.armourCalc.spirit ? ` · +${res.armourCalc.spirit} Esp` : ""}` : ""}
                        </div>`
                      : ""
                  }

                  ${
                    spec.rarity !== "unique"
                      ? `<div>
                          <div class="card-head-row" style="margin-bottom:4px"><span class="muted-desc">Prefijos (${(spec.prefixes || []).length}/${spec.rarity === "magic" ? 1 : 3})</span><button class="stage-action-btn add-affix-btn" data-kind="prefixes">+ Prefijo</button></div>
                          ${renderAffixList("prefixes", spec.prefixes, legalPrefixes)}
                          <div class="card-head-row" style="margin:6px 0 4px"><span class="muted-desc">Sufijos (${(spec.suffixes || []).length}/${spec.rarity === "magic" ? 1 : 3})</span><button class="stage-action-btn add-affix-btn" data-kind="suffixes">+ Sufijo</button></div>
                          ${renderAffixList("suffixes", spec.suffixes, legalSuffixes)}
                        </div>`
                      : res && res.uniqueDef
                      ? `<div class="muted-desc">${(res.uniqueDef.mods || []).map((m) => esc(itemEngine.formatModText(m, catalog, lang))).join("<br/>")}</div>`
                      : ""
                  }

                  ${
                    res && res.maxRuneSockets > 0
                      ? `<div style="border-top:1px solid var(--border-dim);padding-top:6px">
                          <div class="card-head-row"><span class="muted-desc">Runas / Núcleos (${(spec.runes || []).length}/${res.maxRuneSockets})</span><button id="addRuneBtn" class="stage-action-btn">+ Runa</button></div>
                          ${(spec.runes || [])
                            .map(
                              (rid, rIdx) => `
                            <div class="affix-row" style="margin-top:4px">
                              <select class="mini-select rune-sel" data-ridx="${rIdx}" style="flex:1">
                                ${catalog.runes.map((r) => `<option value="${esc(r.id)}"${r.id === rid ? " selected" : ""}>${esc(i18n.formatName(r, lang))}</option>`).join("")}
                              </select>
                              <button class="icon-btn rune-del-btn" data-ridx="${rIdx}">✕</button>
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

            ${jewelsHtml}
          </div>
        </div>
      `;

      root.querySelectorAll(".slot-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          selectedSlotId = btn.dataset.slot;
          renderItemsView(evaluateCurrent());
        })
      );

      if (session.viewOnly) return;

      document.getElementById("addPrioBtn").addEventListener("click", () => {
        slotData.priorities.push({ rank: slotData.priorities.length + 1, statId: "flat_life", label: "Vida Máxima", estVal: null });
        refreshAllViews();
      });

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
        refreshAllViews();
      });

      document.getElementById("specRaritySel").addEventListener("change", (e) => {
        spec.rarity = e.target.value;
        refreshAllViews();
      });

      const baseSel = document.getElementById("specBaseSel");
      if (baseSel) {
        baseSel.addEventListener("change", () => {
          spec.baseId = baseSel.value || null;
          spec.uniqueId = null;
          refreshAllViews();
        });
      }
      const uniqSel = document.getElementById("specUniqueSel");
      if (uniqSel) {
        uniqSel.addEventListener("change", () => {
          spec.uniqueId = uniqSel.value || null;
          const u = catalog.getUniqueItem(spec.uniqueId);
          if (u) spec.baseId = u.baseId;
          refreshAllViews();
        });
      }

      root.querySelectorAll(".add-affix-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          const kind = btn.dataset.kind;
          const pool = kind === "prefixes" ? legalPrefixes : legalSuffixes;
          const first = pool[0] || catalog.affixes[0];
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
          spec.runes.push("iron_rune");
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

      document.getElementById("addJewelBtn").addEventListener("click", () => {
        stage.items.jewels.push({ id: `j_${Date.now().toString(36)}`, baseId: "emerald_jewel", mods: [{ statId: "jewel_poison_faster", val: 6 }] });
        refreshAllViews();
      });
      root.querySelectorAll(".del-jewel-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          stage.items.jewels.splice(Number(btn.dataset.jidx), 1);
          refreshAllViews();
        })
      );
      root.querySelectorAll(".add-jmod-btn").forEach((btn) =>
        btn.addEventListener("click", () => {
          stage.items.jewels[Number(btn.dataset.jidx)].mods.push({ statId: "jewel_poison_mag", val: 16 });
          refreshAllViews();
        })
      );
      root.querySelectorAll(".jmod-sel").forEach((sel) =>
        sel.addEventListener("change", () => {
          stage.items.jewels[Number(sel.dataset.jidx)].mods[Number(sel.dataset.midx)].statId = sel.value;
          refreshAllViews();
        })
      );
      root.querySelectorAll(".jmod-val").forEach((inp) =>
        inp.addEventListener("change", () => {
          stage.items.jewels[Number(inp.dataset.jidx)].mods[Number(inp.dataset.midx)].val = Number(inp.value) || 0;
          refreshAllViews();
        })
      );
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
          const sups = g.enabledSupports.map((s) => i18n.formatName(s, lang)).join(" · ");
          const issues = val.byGemGroup.get(g.group.uid) || [];
          return `<div class="kpi-box">
            <div class="card-head-row">
              <strong>${esc(i18n.formatName(g.skillDef || g.group.skillId, lang))} (Nvl ${g.effectiveLevel}) ${renderRedDot(issues)}</strong>
              <span class="badge-chip gold">${dps ? `${dps.toLocaleString()} DPS` : g.spiritCost ? `${g.spiritCost} Esp` : "Buff"}</span>
            </div>
            <div class="muted-desc" style="margin-top:4px">${esc(sups || "Sin gemas de asistencia")}</div>
          </div>`;
        })
        .join("");

      const gearListHtml = itemEngine.SLOT_META.map((m) => {
        const sData = stage.items.slots[m.id];
        const res = calc.itemCol.resolvedSlots[m.id];
        const prios = sData && sData.priorities ? sData.priorities : [];
        if (!res && prios.length === 0) return "";
        const issues = val.bySlot.get(m.id) || [];
        return `
          <div class="kpi-box">
            <div class="card-head-row">
              <strong>${esc(lang === "en" ? m.labelEn : m.labelEs)} ${renderRedDot(issues)}</strong>
              <span class="muted-desc">${res ? (res.uniqueDef ? i18n.formatName(res.uniqueDef, lang) : i18n.formatName(res.baseDef, lang)) : "Solo prioridades"}</span>
            </div>
            ${prios.length ? `<div class="muted-desc" style="font-size:11px;margin-top:3px">Prioridades: ${prios.map((p) => `#${p.rank} ${esc(p.label || p.statId)}`).join(" > ")}</div>` : ""}
          </div>
        `;
      }).join("");

      root.innerHTML = `
        <div class="panel-card">
          <div class="card-head-row">
            <div>
              <h2>🛡️ ${esc(activeBuildObj.meta.n || "Build PoE 2")} — ${esc(stage.name)}</h2>
              <div class="muted-desc">${cls.name} · ${asc ? asc.name : "Base"} (${b.ascSpent}/${b.maxAscendancyPoints}) · Nivel ${stage.l} · Pasivos ${b.totalUsed}/${b.maxTotalPoints} · Anoint: ${calc.treeAgg.anointedEntry ? esc(calc.treeAgg.anointedEntry.node.name) : "Ninguno"}</div>
            </div>
            <div class="btn-row">
              <button id="ovCopyCodeBtn" class="btn-primary">📋 Copiar Código v:2</button>
              <button id="ovDownloadMdBtn" class="btn-secondary">📄 Guía .MD</button>
              <button id="ovDownloadJsonBtn" class="btn-secondary">📦 .JSON</button>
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

      document.getElementById("ovCopyCodeBtn").addEventListener("click", () => {
        navigator.clipboard.writeText(codec.encodeBuildV2(activeBuildObj)).then(() => showToast("Código completo v:2 copiado."));
      });
      document.getElementById("ovDownloadMdBtn").addEventListener("click", () => {
        const md = buildApi.exportMarkdownGuide(activeBuildObj, session.langMode);
        downloadOrDialog(`${(activeBuildObj.meta.n || "poe2-build").replace(/[^a-z0-9]+/gi, "-")}.md`, md);
      });
      document.getElementById("ovDownloadJsonBtn").addEventListener("click", () => {
        downloadOrDialog(`${(activeBuildObj.meta.n || "poe2-build").replace(/[^a-z0-9]+/gi, "-")}.json`, JSON.stringify(activeBuildObj, null, 2));
      });
      document.getElementById("ovStageNotesInp").addEventListener("change", (e) => {
        stage.notes = e.target.value;
        syncActiveBuildToLibrary(true);
      });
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
          <button id="runGggSyncBtn" class="btn-primary">🔄 Actualizar desde Servidores Oficiales GGG</button>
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
          const promptEl = document.getElementById("aiPromptOutput");
          const incV2 = document.getElementById("includeV2SpecCheck");
          if (shareEl) shareEl.value = codec.encodeBuildV2(activeBuildObj);
          if (promptEl) {
            let txt = buildApi.exportMarkdownGuide(activeBuildObj, session.langMode);
            if (incV2 && incV2.checked) {
              txt +=
                "\n\n## Especificación Técnica Código v:2 (Para que la IA devuelva una build importable)\n" +
                "Responde con un JSON válido codificado en Base64URL (`v:2`) con la estructura:\n" +
                "`{ v:2, activeStage:0, meta:{n,sk,g,nt}, combatCfg:{enemyType,witherStacks,necroticStacks}, stages:[{ id, name, l, q, am, spBase, notes, tree:{c,a,m,s1,s2,as,ac,vc,an}, gems:{mainSkillIdx, groups:[{skillId,lvl,qual,sockets,set,enabled,supports:[{id,enabled}]}]}, items:{slots:{weapon1_main:{mode:'dual', specific:{rarity,baseId,uniqueId,prefixes:[{statId,val}],suffixes:[{statId,val}],runes:[]}, priorities:[{rank,statId,label,estVal}]}}, jewels:[]} }] }`";
            }
            promptEl.value = txt;
          }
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
      if (saveNow) syncActiveBuildToLibrary(true);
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
      showToast(session.viewOnly ? "Modo Solo Vista activado." : "Modo Edición activado.");
    });

    document.getElementById("spiritBaseSelect").addEventListener("change", (e) => {
      const st = getActiveStage();
      if (st) st.spBase = Number(e.target.value) || 0;
      refreshAllViews();
    });

    // Stage bar actions
    document.getElementById("addStageBtn").addEventListener("click", () => {
      const st = buildApi.addStage(activeBuildObj, `Etapa ${activeBuildObj.stages.length + 1}`);
      buildApi.applyStageTreeToEngine(st);
      refreshAllViews();
    });
    document.getElementById("cloneStageBtn").addEventListener("click", () => {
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
      const cur = getActiveStage();
      const next = window.prompt("Nuevo nombre para la etapa:", cur.name);
      if (next && next.trim()) {
        cur.name = next.trim();
        refreshAllViews();
      }
    });
    document.getElementById("deleteStageBtn").addEventListener("click", () => {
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
              <button id="devOpenToolsBtn" class="btn-secondary">🔍 Abrir / Cerrar DevTools (F12)</button>
              <button id="devReloadCodeBtn" class="btn-secondary">↻ Recargar Código (F5)</button>
              <button id="devRunAuditBtn" class="btn-primary">✅ Ejecutar Auditoría (verify_all.js)</button>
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

    // Override import button in tab Export so it accepts v2 & v1 cleanly into active build
    const impBtn = document.getElementById("importCodeBtn");
    if (impBtn) {
      impBtn.addEventListener("click", (e) => {
        e.stopImmediatePropagation();
        const val = document.getElementById("importCodeInput").value;
        try {
          const decoded = codec.decodeAnyBuild(val);
          loadBuildIntoEditor(decoded, `bld_${Date.now().toString(36)}`);
          showToast("Build v2/v1 importada correctamente.");
        } catch (err) {
          showToast(`Error al importar: ${err.message}`);
        }
      }, true);
    }

    // Override passive tree canvas clicks to trigger our full sync + ViewOnly guard
    const treeCanvas = document.getElementById("treeCanvas");
    if (treeCanvas) {
      treeCanvas.addEventListener(
        "mouseup",
        (e) => {
          if (session.viewOnly && e.button === 0) {
            showToast("Modo Solo Vista activo — cambia a ✏️ Edición para modificar nodos.");
            e.stopPropagation();
            return;
          }
          setTimeout(() => refreshAllViews(true), 25);
        },
        true
      );
    }
    ["classSelect", "ascendancySelect", "levelInput", "questInput", "ascMaxSelect"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", () => setTimeout(() => refreshAllViews(true), 25));
    });

    ["buildNameInput", "buildSkillsInput", "aiGoalSelect", "aiNotesInput", "includeV2SpecCheck"].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => {
        if (!activeBuildObj) return;
        activeBuildObj.meta.n = document.getElementById("buildNameInput").value;
        activeBuildObj.meta.sk = document.getElementById("buildSkillsInput").value;
        activeBuildObj.meta.g = document.getElementById("aiGoalSelect").value;
        activeBuildObj.meta.nt = document.getElementById("aiNotesInput").value;
        refreshAllViews(true);
      });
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
        for (const t of tabsToAudit) {
          switchView(t);
          if (t === "gems") metrics.gemCardsCount = document.querySelectorAll("#gemsViewRoot .gem-card").length;
          if (t === "items") metrics.itemSlotsCount = document.querySelectorAll("#itemsViewRoot .slot-btn").length;
          if (t === "overview") metrics.overviewTablesCount = document.querySelectorAll("#overviewViewRoot .compare-table").length;
        }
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

      // Auto-check official GGG patch notes in background if stale (> 12h) or legacy PoE 1 forum cache ("3.*")
      const isLegacyPoe1Patch = /^3\./.test(String(patchCache.patchVersion || ""));
      if (desktop && (isLegacyPoe1Patch || !patchCache.lastCheckedAt || Date.now() - Date.parse(patchCache.lastCheckedAt) > 12 * 3600 * 1000)) {
        desktop.checkForPatchUpdates({ force: isLegacyPoe1Patch }).then((res) => {
          if (res && res.patchCache) {
            patchCache = res.patchCache;
            catalog.rebuild(patchCache);
            refreshAllViews(false);
          }
        }).catch(() => {});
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
