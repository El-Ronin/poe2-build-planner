(function (global) {
  "use strict";

  const codec =
    typeof module !== "undefined" && module.exports
      ? require("./codec-v2")
      : global.Poe2CodecV2;
  const calc =
    typeof module !== "undefined" && module.exports
      ? require("./calc-engine")
      : global.Poe2CalcEngine;
  const validator =
    typeof module !== "undefined" && module.exports
      ? require("./validator-engine")
      : global.Poe2ValidatorEngine;
  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;
  const itemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./item-engine")
      : global.Poe2ItemEngine;

  class BuildPlannerAPI {
    constructor(treeEngine, catalog) {
      this.treeEngine = treeEngine;
      this.catalog = catalog;
    }

    createBuild(name, meta = {}) {
      return {
        v: 2,
        patch: "latest",
        activeStage: 0,
        meta: Object.assign({ n: name || "Nueva Build", author: "", sk: "", g: "full_build", nt: "" }, meta),
        combatCfg: {
          enemyType: "boss",
          witherStacks: 10,
          necroticStacks: 20,
          enemyPoisoned: true,
          enemyAilmentCount: 1,
          lowLife: false,
          includeUnmetItems: true,
        },
        stages: [codec.createEmptyStage({ id: "stage_1", name: "Principal" })],
      };
    }

    loadFromCode(codeStr) {
      return codec.decodeAnyBuild(codeStr);
    }

    toCode(buildObj) {
      return codec.encodeBuildV2(buildObj);
    }

    addStage(buildObj, stageName, opts = {}) {
      const stage = codec.createEmptyStage(Object.assign({ name: stageName }, opts));
      buildObj.stages.push(stage);
      buildObj.activeStage = buildObj.stages.length - 1;
      return stage;
    }

    applyStageTreeToEngine(stage) {
      const t = stage.tree || {};
      this.treeEngine.state.classIndex = Number(t.c ?? 4);
      this.treeEngine.state.ascendancyId = t.a || null;
      this.treeEngine.state.level = stage.l || 100;
      this.treeEngine.state.questPoints = stage.q ?? 24;
      this.treeEngine.state.maxAscendancyPoints = stage.am ?? 8;
      this.treeEngine.state.mainAllocated = new Set((t.m || []).map(String));
      this.treeEngine.state.set1Allocated = new Set((t.s1 || []).map(String));
      this.treeEngine.state.set2Allocated = new Set((t.s2 || []).map(String));
      this.treeEngine.state.ascAllocated = new Set((t.as || []).map(String));
      this.treeEngine.state.attrChoices = Object.assign({}, t.ac || {});
      this.treeEngine.state.variantChoices = Object.assign({}, t.vc || {});
      this.treeEngine.state.anointedNodeId = t.an ? String(t.an) : null;
      const rootId = this.treeEngine.classStartByIndex.get(this.treeEngine.state.classIndex);
      if (rootId) this.treeEngine.state.mainAllocated.add(rootId);
      const baseAscId = this.treeEngine.getBaseAscId();
      if (baseAscId) {
        const ascStart = this.treeEngine.ascStartByAscId.get(baseAscId);
        if (ascStart) this.treeEngine.state.ascAllocated.add(ascStart);
      }
      this.treeEngine.pruneDisconnected();
    }

    syncStageTreeFromEngine(stage) {
      stage.l = this.treeEngine.state.level;
      stage.q = this.treeEngine.state.questPoints;
      stage.am = this.treeEngine.state.maxAscendancyPoints;
      stage.tree = {
        c: this.treeEngine.state.classIndex,
        a: this.treeEngine.state.ascendancyId,
        m: [...this.treeEngine.state.mainAllocated],
        s1: [...this.treeEngine.state.set1Allocated],
        s2: [...this.treeEngine.state.set2Allocated],
        as: [...this.treeEngine.state.ascAllocated],
        ac: Object.assign({}, this.treeEngine.state.attrChoices),
        vc: Object.assign({}, this.treeEngine.state.variantChoices),
        an: this.treeEngine.state.anointedNodeId,
      };
    }

    addSkillGroup(stage, { skillId, lvl = 20, qual = 20, sockets = 5, set = "both", supports = [] }) {
      const grp = {
        uid: `gem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        skillId,
        lvl,
        qual,
        sockets,
        set,
        enabled: true,
        source: "gem",
        supports: supports.map((s) => (typeof s === "string" ? { id: s, enabled: true } : s)),
      };
      stage.gems.groups.push(grp);
      return grp;
    }

    setSlotSpecificItem(stage, slotId, specificObj) {
      if (!stage.items.slots[slotId]) stage.items.slots[slotId] = codec.createEmptySlot();
      stage.items.slots[slotId].specific = Object.assign(
        { rarity: "rare", baseId: null, uniqueId: null, implicits: [], prefixes: [], suffixes: [], runes: [], corrupted: false },
        specificObj
      );
      itemEngine.syncSlotPrioritiesForUnique(stage.items.slots[slotId], this.catalog);
      return stage.items.slots[slotId];
    }

    setSlotPriorities(stage, slotId, priorities) {
      if (!stage.items.slots[slotId]) stage.items.slots[slotId] = codec.createEmptySlot();
      const slot = stage.items.slots[slotId];
      if (slot.specific && slot.specific.rarity === "unique") {
        itemEngine.syncSlotPrioritiesForUnique(slot, this.catalog);
        return slot;
      }
      slot.priorities = priorities.map((p, idx) => ({
        rank: idx + 1,
        statId: p.statId || null,
        label: p.label || "",
        estVal: p.estVal !== undefined ? p.estVal : null,
        note: p.note || "",
      }));
      return slot;
    }

    evaluateStage(buildObj, stageIdx = null, setMode = "set1") {
      const idx = stageIdx !== null ? stageIdx : buildObj.activeStage || 0;
      const stage = buildObj.stages[idx] || buildObj.stages[0];
      this.applyStageTreeToEngine(stage);
      const calcRes = calc.calculateStageWithRules(this.treeEngine, stage, this.catalog, buildObj.combatCfg, setMode);
      const valRes = validator.validateStage(this.treeEngine, stage, this.catalog, calcRes, setMode);
      return { stage, calc: calcRes, validation: valRes };
    }

    exportMarkdownGuide(buildObj, langMode = "dual") {
      const savedIdx = buildObj.activeStage || 0;
      const lines = [];
      lines.push(`# ${buildObj.meta.n || "Path of Exile 2 Build"}`);
      if (buildObj.meta.nt) lines.push(`> ${buildObj.meta.nt}`);
      lines.push("");

      try {
        for (let i = 0; i < buildObj.stages.length; i++) {
          const ev = this.evaluateStage(buildObj, i, "set1");
          const st = ev.stage;
          const cls = this.treeEngine.getActiveClass();
          const asc = this.treeEngine.getActiveAscendancy();
          const b = this.treeEngine.getBudget();
          const c = ev.calc;

          lines.push(`## Etapa ${i + 1}: ${st.name}`);
          lines.push(`- **Clase / Ascendencia:** ${cls.name} — ${asc ? asc.name : "Base"} (${b.ascSpent}/${b.maxAscendancyPoints})`);
          lines.push(`- **Nivel:** ${st.l} · **Pasivos:** ${b.totalUsed}/${b.maxTotalPoints} · **Espíritu:** ${c.spirit.reservedActive}/${c.spirit.max}`);
          lines.push(`- **Atributos Totales:** STR ${c.attributes.totalStr} | DEX ${c.attributes.totalDex} | INT ${c.attributes.totalInt}`);
          lines.push(`- **Defensas:** Vida ${c.defences.maxLife} | ES ${c.defences.maxEs} | Maná ${c.defences.maxMana} | Evasión ${c.defences.evasion} | Armadura ${c.defences.armour}`);
          lines.push(`- **Resistencias:** Fuego ${c.defences.resistances.fire}% | Frío ${c.defences.resistances.cold}% | Rayo ${c.defences.resistances.lightning}% | Caos ${c.defences.resistances.chaos}%`);
          lines.push(`- **DPS Principal (${c.mainSkillDps.name}):** ${c.mainSkillDps.totalDps.toLocaleString()} DPS total`);
          if (st.notes) lines.push(`\n**Notas de la etapa:** ${st.notes}`);

          lines.push(`\n### Gemas & Enlaces`);
          for (const g of c.gemEval.groups) {
            const sups = g.enabledSupports.map((s) => i18n.formatName(s, langMode)).join(" + ");
            lines.push(`- **${i18n.formatName(g.skillDef || g.group.skillId, langMode)}** (Nvl ${g.effectiveLevel}, ${g.effectiveQuality}% Cal.${g.spiritCost ? `, ${g.spiritCost} Espíritu` : ""}): ${sups || "Sin soportes"}`);
          }

          lines.push(`\n### Equipo & Prioridades`);
          for (const meta of itemEngine.SLOT_META) {
            const slotData = st.items.slots[meta.id];
            if (!slotData) continue;
            const res = c.itemCol.resolvedSlots[meta.id];
            const isUniq = Boolean(res && res.uniqueDef);
            const fixedPrios = isUniq ? itemEngine.getUniqueFixedPriorities(slotData, this.catalog, langMode) : [];
            const prios = isUniq
              ? fixedPrios.map((p) => `${p.badge} ${p.label}`).join(" · ")
              : (slotData.priorities || []).map((p) => `#${p.rank} ${p.label || p.statId}`).join(" > ");
            if (!res && !prios) continue;
            const itemLabel = res
              ? res.uniqueDef
                ? `[Único] ${i18n.formatName(res.uniqueDef, langMode)}`
                : i18n.formatName(res.baseDef, langMode)
              : "Sin ítem específico";
            const prioLabel = isUniq ? "Stats Fijos" : "Prioridades";
            lines.push(`- **${meta.labelEs}:** ${itemLabel}${prios ? ` | ${prioLabel}: ${prios}` : ""}`);
          }
          if (ev.validation.issues.length > 0) {
            lines.push(`\n### Avisos de Validación (${ev.validation.issues.length})`);
            for (const iss of ev.validation.issues) lines.push(`- 🔴 ${iss.detail}`);
          }
          lines.push("");
        }

        lines.push(`## Código Importable (v2)`);
        lines.push("```text");
        lines.push(this.toCode(buildObj));
        lines.push("```");
        return lines.join("\n");
      } finally {
        const restoreStage = buildObj.stages[savedIdx] || buildObj.stages[0];
        if (restoreStage) this.applyStageTreeToEngine(restoreStage);
      }
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { BuildPlannerAPI };
  global.Poe2BuildAPI = BuildPlannerAPI;
})(typeof window !== "undefined" ? window : globalThis);
