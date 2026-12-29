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
  const gemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./gem-engine")
      : global.Poe2GemEngine;
  const itemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./item-engine")
      : global.Poe2ItemEngine;

  const AI_GOAL_LABELS = {
    full_build: "Optimizar build completa (árbol, gemas, ítems y rotaciones)",
    optimize_tree: "Analizar y optimizar rutas del árbol para ahorrar puntos",
    defense: "Mejorar supervivencia, defensas y resistencias",
    dps: "Maximizar DPS y sinergias ofensivas",
    leveling: "Sugerir orden de progresión por etapas (Actos → Endgame)",
  };

  const ROMAN_TIER = { 1: "I", 2: "II", 3: "III" };

  const ATTR_OVERRIDE_LABELS = {
    "26297": "+5 STR",
    "14927": "+5 DEX",
    "57022": "+5 INT",
    "46793": "Daño (Traveller's Wisdom)",
    "44242": "Defensas (Traveller's Wisdom)",
    "5375": "Coste (Traveller's Wisdom)",
  };

  function cleanTreeStat(raw) {
    return String(raw || "")
      .replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1")
      .replace(/\[([^\]]+)\]/g, "$1")
      .replace(/<underline>\{([^}]+)\}/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function summarizeNodeStats(entry) {
    if (!entry || !Array.isArray(entry.stats)) return "";
    const parts = [];
    for (const block of entry.stats) {
      for (const line of String(block).split("\n")) {
        const cleaned = cleanTreeStat(line);
        if (cleaned) parts.push(cleaned);
      }
    }
    return parts.join(" · ");
  }

  function formatSetTag(setVal) {
    if (setVal === "set1") return "Set I";
    if (setVal === "set2") return "Set II";
    return "Ambos";
  }

  function formatRarityLabel(rarity) {
    if (rarity === "unique") return "Único";
    if (rarity === "magic") return "Mágico";
    if (rarity === "normal") return "Normal";
    return "Raro";
  }

  function buildV2SpecBlock() {
    return (
      "## Especificación Técnica Código v:2 (Para que la IA devuelva una build importable)\n" +
      "Responde con un JSON válido codificado en Base64URL (`v:2`) con la estructura:\n" +
      "`{ v:2, activeStage:0, meta:{n,sk,g,nt}, combatCfg:{enemyType,witherStacks,necroticStacks}, stages:[{ id, name, l, q, am, spBase, notes, tree:{c,a,m,s1,s2,as,ac,vc,an}, gems:{mainSkillIdx, groups:[{skillId,lvl,qual,sockets,set,enabled,supports:[{id,enabled}]}]}, items:{slots:{weapon1_main:{mode:'dual', specific:{rarity,baseId,uniqueId,prefixes:[{statId,val}],suffixes:[{statId,val}],runes:[]}, priorities:[{rank,statId,label,estVal}]}}, jewels:[]} }] }`"
    );
  }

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

    _snapshotTreeState() {
      const s = this.treeEngine.state;
      return {
        classIndex: s.classIndex,
        ascendancyId: s.ascendancyId,
        level: s.level,
        questPoints: s.questPoints,
        maxAscendancyPoints: s.maxAscendancyPoints,
        mainAllocated: new Set(s.mainAllocated),
        set1Allocated: new Set(s.set1Allocated),
        set2Allocated: new Set(s.set2Allocated),
        ascAllocated: new Set(s.ascAllocated),
        attrChoices: Object.assign({}, s.attrChoices),
        variantChoices: Object.assign({}, s.variantChoices),
        anointedNodeId: s.anointedNodeId,
      };
    }

    _restoreTreeState(snap) {
      if (!snap) return;
      const s = this.treeEngine.state;
      s.classIndex = snap.classIndex;
      s.ascendancyId = snap.ascendancyId;
      s.level = snap.level;
      s.questPoints = snap.questPoints;
      s.maxAscendancyPoints = snap.maxAscendancyPoints;
      s.mainAllocated = snap.mainAllocated;
      s.set1Allocated = snap.set1Allocated;
      s.set2Allocated = snap.set2Allocated;
      s.ascAllocated = snap.ascAllocated;
      s.attrChoices = snap.attrChoices;
      s.variantChoices = snap.variantChoices;
      s.anointedNodeId = snap.anointedNodeId;
      if (typeof this.treeEngine.bumpRev === "function") this.treeEngine.bumpRev();
    }

    _formatAiStage(buildObj, stageIdx, langMode) {
      const ev1 = this.evaluateStage(buildObj, stageIdx, "set1");
      const st = ev1.stage;
      const c1 = ev1.calc;
      const v1 = ev1.validation;
      const cls = this.treeEngine.getActiveClass();
      const asc = this.treeEngine.getActiveAscendancy();
      const b = this.treeEngine.getBudget();

      // Evaluate Set II on the same synced stage to capture Set II notables, stats & issues
      const c2 = calc.calculateStageWithRules(this.treeEngine, st, this.catalog, buildObj.combatCfg, "set2");
      const v2 = validator.validateStage(this.treeEngine, st, this.catalog, c2, "set2");

      const lines = [];
      lines.push(`## Etapa ${stageIdx + 1}: ${st.name}`);
      lines.push("");

      // 1. Contexto y Notas de Etapa
      lines.push(`### 1. Contexto de la Etapa`);
      lines.push(`- **Clase / Ascendencia:** ${cls.name} — ${asc ? asc.name : "Base"} (${b.ascSpent}/${b.maxAscendancyPoints})`);
      lines.push(`- **Nivel:** ${st.l} · **Misiones:** ${b.questPoints}/24 · **Espíritu base:** ${st.spBase ?? 0}`);
      if (st.notes) lines.push(`- **Notas de la etapa:** ${st.notes.trim()}`);
      lines.push("");

      // 2. Resumen Numérico (Set I y, si difiere, Set II)
      const r1 = c1.defences.resistances;
      const m1 = c1.mainSkillDps || {};
      const req = v1.requiredAttributes || { str: 0, dex: 0, int: 0 };
      const dotTotal1 = (m1.normalPoisonDps || 0) + (m1.necroticTotalDps || 0);
      const formatRes = (eff, raw, cap) => `${eff}%/${cap}%${raw !== eff ? ` (raw ${raw}%)` : ""}`;

      lines.push(`### 2. Resumen Numérico (Set I${c1.mainSkillDps ? " · Principal" : ""})`);
      lines.push(`- **Puntos:** Pasivos ${b.totalUsed}/${b.maxTotalPoints} (Normal ${b.mainSpent}, Set I ${b.set1Spent}/${b.maxWeaponSetPoints}, Set II ${b.set2Spent}/${b.maxWeaponSetPoints}) · Ascendencia ${b.ascSpent}/${b.maxAscendancyPoints}`);
      lines.push(`- **Atributos Totales:** STR ${c1.attributes.totalStr} (req máx ${req.str}) | DEX ${c1.attributes.totalDex} (req máx ${req.dex}) | INT ${c1.attributes.totalInt} (req máx ${req.int})`);
      lines.push(`- **Defensas:** Vida ${c1.defences.maxLife} | ES ${c1.defences.maxEs} | Maná ${c1.defences.maxMana} | Armadura ${c1.defences.armour} | Evasión ${c1.defences.evasion} | Bloqueo ${c1.defences.block}% | EHP ${c1.defences.ehp.toLocaleString()} | Vel. Mov. +${c1.defences.moveSpeedPct}%`);
      lines.push(`- **Resistencias:** Fuego ${formatRes(r1.fire, r1.rawFire, r1.maxFire)} | Frío ${formatRes(r1.cold, r1.rawCold, r1.maxCold)} | Rayo ${formatRes(r1.lightning, r1.rawLight, r1.maxLight)} | Caos ${formatRes(r1.chaos, r1.rawChaos, r1.maxChaos)}`);
      lines.push(`- **Espíritu:** Set I ${c1.spirit.reservedSet1}/${c1.spirit.max} (libre ${c1.spirit.max - c1.spirit.reservedSet1})${c1.spirit.reservedSet2 !== c1.spirit.reservedSet1 ? ` | Set II ${c1.spirit.reservedSet2}/${c1.spirit.max} (libre ${c1.spirit.max - c1.spirit.reservedSet2})` : ""}`);
      if (m1.totalDps > 0 || m1.name) {
        const dpsParts = [`Total ${(m1.totalDps || 0).toLocaleString()} DPS`, `Golpe ${(m1.hitDps || 0).toLocaleString()}`];
        if (m1.effectiveAps) dpsParts.push(`${m1.effectiveAps} APS`);
        if (m1.effCritChance !== undefined && !m1.isBuff) dpsParts.push(`Crit ${m1.effCritChance}% (${m1.critBonusPct || 200}%)`);
        if (dotTotal1 > 0) {
          const poisonDesc = m1.necroticTotalDps > 0
            ? `Veneno/DoT ${dotTotal1.toLocaleString()} (Necrótico ×${m1.necroticStacksUsed || 0}, dur ${m1.poisonDuration || 0}s, +${m1.fasterPoisonTotal || 0}% faster)`
            : `Veneno/DoT ${dotTotal1.toLocaleString()} (dur ${m1.poisonDuration || 0}s, +${m1.fasterPoisonTotal || 0}% faster)`;
          dpsParts.push(poisonDesc);
        }
        lines.push(`- **DPS Principal (${m1.name || "—"}):** ${dpsParts.join(" · ")}`);
      }

      const m2 = c2.mainSkillDps || {};
      const r2 = c2.defences.resistances;
      const set2Differs =
        (m2.totalDps || 0) !== (m1.totalDps || 0) ||
        c2.attributes.totalStr !== c1.attributes.totalStr ||
        c2.attributes.totalDex !== c1.attributes.totalDex ||
        c2.attributes.totalInt !== c1.attributes.totalInt ||
        c2.defences.maxLife !== c1.defences.maxLife ||
        c2.defences.maxEs !== c1.defences.maxEs ||
        c2.defences.armour !== c1.defences.armour ||
        c2.defences.evasion !== c1.defences.evasion ||
        c2.spirit.reservedSet2 !== c1.spirit.reservedSet1 ||
        b.set2Spent > 0 ||
        r2.rawFire !== r1.rawFire ||
        r2.rawCold !== r1.rawCold ||
        r2.rawLight !== r1.rawLight ||
        r2.rawChaos !== r1.rawChaos;

      if (set2Differs) {
        const dotTotal2 = (m2.normalPoisonDps || 0) + (m2.necroticTotalDps || 0);
        lines.push(
          `- **Diferencias Set II:** DPS ${(m2.totalDps || 0).toLocaleString()} (Golpe ${(m2.hitDps || 0).toLocaleString()}${dotTotal2 > 0 ? `, DoT ${dotTotal2.toLocaleString()}` : ""}) | STR ${c2.attributes.totalStr} / DEX ${c2.attributes.totalDex} / INT ${c2.attributes.totalInt} | Vida ${c2.defences.maxLife} / ES ${c2.defences.maxEs} / Arm ${c2.defences.armour} / Ev ${c2.defences.evasion} | Esp ${c2.spirit.reservedSet2}/${c2.spirit.max}`
        );
      }
      lines.push("");

      // 3. Árbol Pasivo & Ascendencia
      const tState = this.treeEngine.state;
      const agg1 = c1.treeAgg;
      const agg2 = c2.treeAgg;
      lines.push(`### 3. Árbol Pasivo & Ascendencia`);

      // Ascendencia asignada
      const ascEntries = agg1.ascNodes || [];
      if (ascEntries.length > 0) {
        lines.push(`- **Ascendencia asignada (${ascEntries.length}):**`);
        for (const e of ascEntries) {
          let extra = "";
          if (e.node._chosenVariant) {
            const v = e.node._chosenVariant;
            if (v.grantedSkill && (v.grantedSkill.typeLine || v.grantedSkill.baseType)) {
              extra = ` [Variante: Otorga "${v.grantedSkill.typeLine || v.grantedSkill.baseType}"]`;
            } else if (Array.isArray(v.stats) && v.stats.length > 0) {
              extra = ` [Variante: ${v.stats.map(cleanTreeStat).join(" / ")}]`;
            }
          }
          const stTxt = summarizeNodeStats(e);
          lines.push(`  - **${e.node.name}**${extra}${stTxt ? ` — ${stTxt}` : ""}`);
        }
      } else {
        lines.push(`- **Ascendencia asignada:** Ninguno`);
      }

      // Keystones asignadas
      const ksEntries = agg1.keystones || [];
      if (ksEntries.length > 0) {
        lines.push(`- **Keystones asignadas (${ksEntries.length}):**`);
        for (const e of ksEntries) {
          const stTxt = summarizeNodeStats(e);
          lines.push(`  - **${e.node.name}**${stTxt ? ` — ${stTxt}` : ""}`);
        }
      }

      // Notables asignados (Normal, Set I, Set II, Instilado (Amuleto))
      const notableByNid = new Map();
      const pushNotable = (e, label) => {
        if (!e || !e.nid) return;
        const key = String(e.nid);
        if (!notableByNid.has(key)) {
          notableByNid.set(key, { entry: e, label });
        }
      };
      for (const e of agg1.notables || []) {
        const lbl = e.sourceType === "Instilado" ? "Instilado (Amuleto)" : e.sourceType || "Normal";
        pushNotable(e, lbl);
      }
      for (const e of agg2.notables || []) {
        if (e.sourceType === "Set II") pushNotable(e, "Set II");
      }
      if (agg1.anointedEntry) {
        const key = String(agg1.anointedEntry.nid);
        if (notableByNid.has(key)) {
          const existing = notableByNid.get(key);
          if (!existing.label.includes("Instilado")) existing.label += " + Instilado (Amuleto)";
        } else {
          pushNotable(agg1.anointedEntry, "Instilado (Amuleto)");
        }
      }

      const notableList = Array.from(notableByNid.values());
      if (notableList.length > 0) {
        lines.push(`- **Notables asignados (${notableList.length}):**`);
        for (const { entry, label } of notableList) {
          const stTxt = summarizeNodeStats(entry);
          lines.push(`  - **${entry.node.name}** [${label}]${stTxt ? ` — ${stTxt}` : ""}`);
        }
      }

      // Distribución resumida de nodos genéricos de atributo
      const attrCounts = new Map();
      const allocatedAll = new Set([
        ...tState.mainAllocated,
        ...tState.set1Allocated,
        ...tState.set2Allocated,
      ]);
      for (const nid of allocatedAll) {
        const baseNode = this.treeEngine.nodes[nid];
        if (!baseNode || !baseNode.isGenericAttribute) continue;
        const ovId = String(tState.attrChoices[nid] || "");
        const label =
          ATTR_OVERRIDE_LABELS[ovId] ||
          (this.treeEngine.skillOverrides[ovId] && cleanTreeStat((this.treeEngine.skillOverrides[ovId].stats || [])[0])) ||
          "+5 Atributo";
        attrCounts.set(label, (attrCounts.get(label) || 0) + 1);
      }
      const attrOrder = ["+5 STR", "+5 DEX", "+5 INT"];
      const attrSummaryParts = Array.from(attrCounts.entries())
        .sort((a, b) => {
          const ia = attrOrder.indexOf(a[0]);
          const ib = attrOrder.indexOf(b[0]);
          if (ia !== -1 && ib !== -1) return ia - ib;
          if (ia !== -1) return -1;
          if (ib !== -1) return 1;
          return a[0].localeCompare(b[0]);
        })
        .map(([lbl, cnt]) => `${lbl} x${cnt}`);
      lines.push(`- **Atributos en nodos genéricos:** ${attrSummaryParts.length ? attrSummaryParts.join(", ") : "Ninguno"}`);

      // Resumen de totales pasivos clave
      const jewelSocketCount = (agg1.jewelSockets || []).length;
      const travelCount = Math.max(
        0,
        (agg1.totalActiveNodes || 0) - ksEntries.length - ascEntries.length - notableList.filter((x) => x.label !== "Instilado (Amuleto)" && x.label !== "Set II").length - jewelSocketCount
      );
      lines.push(
        `- **Totales pasivos:** ${agg1.totalActiveNodes || 0} nodos activos (${travelCount} pequeños/viaje, ${notableList.filter((x) => x.label !== "Instilado (Amuleto)").length} notables, ${ksEntries.length} keystones, ${jewelSocketCount} huecos de joya) · Eficiencia ${agg1.efficiency || 0}% · Normal ${b.mainSpent} / Set I ${b.set1Spent} / Set II ${b.set2Spent}`
      );
      lines.push("");

      // 4. Gemas, Enlaces & Habilidades Otorgadas
      lines.push(`### 4. Gemas, Enlaces & Habilidades Otorgadas`);
      const mainIdx = Math.min(Math.max(0, Number(st.gems && st.gems.mainSkillIdx) || 0), Math.max(0, c1.gemEval.groups.length - 1));
      if (c1.gemEval.groups.length === 0) {
        lines.push(`- Sin gemas equipadas.`);
      } else {
        for (let gIdx = 0; gIdx < c1.gemEval.groups.length; gIdx++) {
          const g = c1.gemEval.groups[gIdx];
          const grp = g.group;
          const isMain = gIdx === mainIdx;
          const isDisabled = grp.enabled === false;
          const skName = i18n.formatName(g.skillDef || grp.skillId, langMode);
          const lvlLabel = g.bonusLvl ? `Nvl ${grp.lvl}→${g.effectiveLevel}` : `Nvl ${g.effectiveLevel}`;
          const metaParts = [
            lvlLabel,
            `${g.effectiveQuality}% Cal.`,
            `Set: ${formatSetTag(grp.set)}`,
            `${grp.sockets || 3} huecos`,
          ];
          if (g.spiritCost) metaParts.push(`${g.spiritCost} Espíritu`);
          metaParts.push(isDisabled ? "DESACTIVADA" : "Activa");

          const sups = (g.supportsEval || [])
            .filter((s) => s.supDef || s.id)
            .map((s) => {
              const sName = s.supDef ? i18n.formatName(s.supDef, langMode) : s.id;
              const tierStr = s.supDef && s.supDef.tier ? ` [Grado ${ROMAN_TIER[s.supDef.tier] || s.supDef.tier}]` : "";
              const flags = [];
              if (!s.enabled) flags.push("OFF");
              if (s.overSocketLimit) flags.push("fuera de huecos");
              if (s.compat && !s.compat.ok) flags.push("incompat.");
              return `${sName}${tierStr}${flags.length ? ` (${flags.join(", ")})` : ""}`;
            })
            .join(" + ");

          const mainBadge = isMain ? "★ [HABILIDAD PRINCIPAL] " : "";
          lines.push(`- ${mainBadge}**${skName}** (${metaParts.join(", ")}): ${sups || "Sin soportes"}`);
        }
      }

      const granted = gemEngine.discoverGrantedSkills(agg1, null, this.catalog, langMode);
      if (granted.length > 0) {
        lines.push(`- **Habilidades Otorgadas Automáticamente (${granted.length}):**`);
        for (const gs of granted) {
          const gLabel = gs.displayName || gs.skillName;
          const idTag = gs.skillDef ? ` (\`${gs.skillId}\`)` : "";
          lines.push(`  - **${gLabel}**${idTag} ← ${gs.grantedBy}`);
        }
      }
      lines.push("");

      // 5. Equipamiento Completo (Ítem Específico + Prioridades)
      lines.push(`### 5. Equipamiento Completo`);
      let equippedCount = 0;
      for (const meta of itemEngine.SLOT_META) {
        const slotData = st.items && st.items.slots ? st.items.slots[meta.id] : null;
        if (!slotData) continue;
        const res = c1.itemCol.resolvedSlots[meta.id];
        const isUniq = Boolean(res && res.uniqueDef);
        const rawPrios = isUniq ? [] : slotData.priorities || [];
        if (!res && rawPrios.length === 0) continue;
        equippedCount++;

        const slotTitle = langMode === "en" ? meta.labelEn : meta.labelEs;
        if (res) {
          const spec = res.spec || {};
          const rarityLbl = formatRarityLabel(spec.rarity);
          const itemName = isUniq
            ? i18n.formatName(res.uniqueDef, langMode)
            : i18n.formatName(res.baseDef, langMode);
          const corruptedTag = spec.corrupted ? " [CORRUPTO]" : "";

          const calcParts = [];
          if (res.weaponCalc) {
            calcParts.push(`Daño fís ${res.weaponCalc.physMin}–${res.weaponCalc.physMax}, ${res.weaponCalc.aps} APS, ${res.weaponCalc.critChance}% Crit, ${res.weaponCalc.totalDps} DPS local`);
          }
          if (res.armourCalc) {
            const dParts = [];
            if (res.armourCalc.armour) dParts.push(`Arm ${res.armourCalc.armour}`);
            if (res.armourCalc.evasion) dParts.push(`Ev ${res.armourCalc.evasion}`);
            if (res.armourCalc.es) dParts.push(`ES ${res.armourCalc.es}`);
            if (res.armourCalc.block) dParts.push(`Bloq ${res.armourCalc.block}%`);
            if (res.armourCalc.spirit) dParts.push(`+${res.armourCalc.spirit} Esp`);
            if (dParts.length) calcParts.push(dParts.join(", "));
          }

          lines.push(`- **${slotTitle}:** [${rarityLbl}] **${itemName}**${corruptedTag}${calcParts.length ? ` — ${calcParts.join(" · ")}` : ""}`);

          // Implicits (deduplicated)
          const seenImp = new Set();
          const impTexts = [];
          const pushImp = (mod) => {
            if (!mod) return;
            const key = `${mod.statId || ""}|${JSON.stringify(mod.val ?? null)}`;
            if (seenImp.has(key)) return;
            seenImp.add(key);
            const txt = itemEngine.formatModText(mod, this.catalog, langMode);
            if (txt) impTexts.push(txt);
          };
          if (res.baseDef && res.baseDef.implicit) pushImp(res.baseDef.implicit);
          for (const m of spec.implicits || []) pushImp(m);
          if (impTexts.length) lines.push(`  - Implícito: ${impTexts.join(" | ")}`);

          if (isUniq) {
            const fixedPrios = itemEngine.getUniqueFixedPriorities(slotData, this.catalog, langMode).filter((p) => p.source !== "implicit");
            if (fixedPrios.length) {
              const prioLabel = langMode === "en" ? "Fixed Stats" : "Stats Fijos";
              lines.push(`  - ${prioLabel}: ${fixedPrios.map((p) => `${p.badge} ${p.label}`).join(" | ")}`);
            }
          } else {
            const preTexts = (spec.prefixes || []).map((m) => itemEngine.formatModText(m, this.catalog, langMode)).filter(Boolean);
            const sufTexts = (spec.suffixes || []).map((m) => itemEngine.formatModText(m, this.catalog, langMode)).filter(Boolean);
            if (preTexts.length) lines.push(`  - Prefijos: ${preTexts.join(" | ")}`);
            if (sufTexts.length) lines.push(`  - Sufijos: ${sufTexts.join(" | ")}`);
          }

          const isWep = Boolean(res.baseDef && res.baseDef.slotGroup === "weapon");
          const runeTexts = (spec.runes || [])
            .map((rid) => {
              const r = this.catalog.getRune(rid);
              if (!r) return rid;
              const desc = isWep
                ? langMode === "en" ? r.weaponDescEn || r.weaponDescEs : r.weaponDescEs || r.weaponDescEn
                : langMode === "en" ? r.armourDescEn || r.armourDescEs : r.armourDescEs || r.armourDescEn;
              return `${i18n.formatName(r, langMode)}${desc ? ` (${desc})` : ""}`;
            })
            .filter(Boolean);
          if (runeTexts.length) lines.push(`  - Runas: ${runeTexts.join(" | ")}`);

          if (!isUniq && rawPrios.length) {
            const pText = rawPrios.map((p) => `#${p.rank} ${p.label || p.statId}${p.estVal !== null && p.estVal !== undefined ? ` (est. ${p.estVal})` : ""}`).join(" > ");
            lines.push(`  - Prioridades: ${pText}`);
          }
        } else {
          const pText = rawPrios.map((p) => `#${p.rank} ${p.label || p.statId}${p.estVal !== null && p.estVal !== undefined ? ` (est. ${p.estVal})` : ""}`).join(" > ");
          lines.push(`- **${slotTitle}:** Sin ítem específico | Prioridades: ${pText}`);
        }
      }
      if (equippedCount === 0) lines.push(`- Sin ítems ni prioridades configuradas.`);
      lines.push("");

      // 6. Joyas del Árbol
      const jewels = (st.items && st.items.jewels) || [];
      lines.push(`### 6. Joyas del Árbol (${jewels.length} / ${jewelSocketCount} huecos asignados)`);
      if (jewels.length === 0) {
        lines.push(`- Sin joyas configuradas.`);
      } else {
        jewels.forEach((j, jIdx) => {
          const rarityLbl = formatRarityLabel(j.rarity);
          const uniqueDef = j.rarity === "unique" && j.uniqueId ? this.catalog.getUniqueItem(j.uniqueId) : null;
          const baseDef = j.baseId ? this.catalog.getBaseItem(j.baseId) : null;
          const jName = uniqueDef
            ? i18n.formatName(uniqueDef, langMode)
            : baseDef
            ? i18n.formatName(baseDef, langMode)
            : j.baseId || "Joya";
          const nodeLabel = j.nodeId ? ` · Nodo ${j.nodeId}` : "";
          const modPool = uniqueDef ? uniqueDef.mods || [] : j.mods || [];
          const modTexts = modPool.map((m) => itemEngine.formatModText(m, this.catalog, langMode)).filter(Boolean);
          lines.push(`- **Joya #${jIdx + 1}:** [${rarityLbl}] ${jName}${nodeLabel}${modTexts.length ? ` — ${modTexts.join(" | ")}` : ""}`);
        });
      }
      lines.push("");

      // 7. Diagnóstico / Avisos Activos
      const mergedIssues = [];
      const seenIss = new Set();
      for (const iss of [...v1.issues, ...v2.issues]) {
        if (!iss || seenIss.has(iss.id)) continue;
        seenIss.add(iss.id);
        mergedIssues.push(iss);
      }
      lines.push(`### 7. Diagnóstico / Avisos Activos (${mergedIssues.length})`);
      if (mergedIssues.length === 0) {
        lines.push(`- ✅ Sin avisos activos: requisitos, espíritu, armas, afijos y resistencias válidos.`);
      } else {
        for (const iss of mergedIssues) lines.push(`- 🔴 ${iss.detail}`);
      }
      lines.push("");

      return lines.join("\n");
    }

    exportAiReadableBuild(buildObj, options = {}) {
      const opts = typeof options === "string" ? { langMode: options } : options || {};
      const langMode = opts.langMode || "dual";
      const scope = opts.scope === "all" ? "all" : "active";
      const includeCode = Boolean(opts.includeCode);
      const includeV2Spec = Boolean(opts.includeV2Spec);

      const snapshot = this._snapshotTreeState();
      const lines = [];
      const meta = buildObj.meta || {};
      const cfg = buildObj.combatCfg || {};

      lines.push(`# ${meta.n || "Path of Exile 2 Build"}`);
      lines.push(`- **Objetivo (${meta.g || "full_build"}):** ${AI_GOAL_LABELS[meta.g] || meta.g || "Análisis general"}`);
      if (meta.sk) lines.push(`- **Habilidades clave / Arma:** ${meta.sk}`);
      if (meta.nt) lines.push(`- **Notas generales:** ${meta.nt}`);
      lines.push(
        `- **Configuración de combate:** enemigo=\`${cfg.enemyType || "boss"}\`, witherStacks=${cfg.witherStacks ?? 0}, necroticStacks=${cfg.necroticStacks ?? 0}, enemyPoisoned=${cfg.enemyPoisoned !== false}, enemyAilmentCount=${cfg.enemyAilmentCount ?? 0}, lowLife=${Boolean(cfg.lowLife)}, includeUnmetItems=${cfg.includeUnmetItems !== false}`
      );
      lines.push("");

      try {
        const activeIdx = Math.max(0, Math.min(buildObj.stages.length - 1, Number(buildObj.activeStage) || 0));
        const stageIndices = scope === "all" ? buildObj.stages.map((_, i) => i) : [activeIdx];
        for (const i of stageIndices) {
          lines.push(this._formatAiStage(buildObj, i, langMode));
        }

        // 8. Bloque final opcional
        if (includeCode) {
          lines.push(`## Código Importable (v2)`);
          lines.push("```text");
          lines.push(this.toCode(buildObj));
          lines.push("```");
          lines.push("");
        }
        if (includeV2Spec) {
          lines.push(buildV2SpecBlock());
          lines.push("");
        }
        return lines.join("\n").trimEnd();
      } finally {
        this._restoreTreeState(snapshot);
      }
    }

    exportMarkdownGuide(buildObj, langMode = "dual") {
      return this.exportAiReadableBuild(buildObj, {
        langMode,
        scope: "all",
        includeCode: true,
        includeV2Spec: false,
      });
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { BuildPlannerAPI };
  global.Poe2BuildAPI = BuildPlannerAPI;
})(typeof window !== "undefined" ? window : globalThis);
