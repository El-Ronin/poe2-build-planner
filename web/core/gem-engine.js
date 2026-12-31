(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;

  let gemFilter = null;
  if (typeof module !== "undefined" && module.exports) {
    try {
      gemFilter = require("./gem-filter");
    } catch (_) {
      gemFilter = null;
    }
  } else if (global && global.Poe2GemFilter) {
    gemFilter = global.Poe2GemFilter;
  }

  function buildGemMeta(def, isSupport) {
    if (!def) {
      return {
        colors: [],
        orbClass: "gem-orb",
        attrLabel: "",
        branchInfo: null,
        damageTypes: [],
      };
    }
    if (gemFilter) {
      return {
        colors: gemFilter.getGemColors(def),
        orbClass: gemFilter.getGemOrbClass(def),
        attrLabel: gemFilter.getGemAttrLabel(def, "dual"),
        branchInfo: gemFilter.getGemBranchInfo(def, isSupport, "dual"),
        damageTypes: gemFilter.getGemDamageTypes(def),
      };
    }
    const c = def.color || "green";
    return {
      colors: [c],
      orbClass: `gem-orb orb-${c}`,
      attrLabel: "",
      branchInfo: null,
      damageTypes: [],
    };
  }

  function computeGemLevelRequirements(skillDef, effectiveLevel, isSupport = false) {
    const baseReq = Number(skillDef && skillDef.baseReqLevel) || 1;
    const lvl = Math.max(1, Number(effectiveLevel) || 1);
    const reqLevel = Math.min(90, Math.max(baseReq, Math.round(baseReq + (lvl - 1) * 3.8)));
    if (isSupport) {
      return { reqLevel, reqStr: 0, reqDex: 0, reqInt: 0 };
    }
    const w = (skillDef && skillDef.attrWeights) || { str: 0, dex: 0, int: 0 };
    const totalBudget = Math.round(8 + reqLevel * 2.15);
    return {
      reqLevel,
      reqStr: Math.round(totalBudget * (w.str || 0)),
      reqDex: Math.round(totalBudget * (w.dex || 0)),
      reqInt: Math.round(totalBudget * (w.int || 0)),
    };
  }

  function isSupportCompatible(skillTags, supportDef) {
    if (!supportDef) return { ok: true };
    const sTags = new Set((skillTags || []).map((t) => String(t).toLowerCase()));
    const req = supportDef.requiredTags || [];
    const exc = supportDef.excludedTags || [];

    for (const e of exc) {
      if (sTags.has(String(e).toLowerCase())) {
        return {
          ok: false,
          reason: `Incompatible: excluye etiqueta ${e}`,
        };
      }
    }
    if (req.length > 0) {
      const hasAny = req.some((r) => sTags.has(String(r).toLowerCase()));
      if (!hasAny) {
        return {
          ok: false,
          reason: `Requiere etiqueta: ${req.join(" / ")}`,
        };
      }
    }
    return { ok: true };
  }

  function discoverGrantedSkills(treeAgg, itemSummary = null, catalog = null, langMode = "dual") {
    let resolvedCatalog = catalog;
    let resolvedItemSummary = itemSummary;
    if (itemSummary && typeof itemSummary.getSkill === "function" && !catalog) {
      resolvedCatalog = itemSummary;
      resolvedItemSummary = null;
    }

    const cleanDescr = (raw) =>
      String(raw || "")
        .replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1")
        .replace(/\[([^\]]+)\]/g, "$1");

    const granted = [];
    if (treeAgg && Array.isArray(treeAgg.grantedSkills)) {
      for (const gs of treeAgg.grantedSkills) {
        const sk = gs.skill || {};
        const name = sk.typeLine || sk.baseType || "Granted Skill";
        const skillId = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
        const skillDef =
          resolvedCatalog && typeof resolvedCatalog.getSkill === "function"
            ? resolvedCatalog.getSkill(skillId)
            : null;
        granted.push({
          uid: `granted_tree_${gs.nid}`,
          skillName: name,
          displayName: skillDef && i18n ? i18n.formatName(skillDef, langMode) : name,
          skillId,
          skillDef,
          source: "granted",
          grantedBy: gs.nodeName || "Árbol / Ascendencia",
          descr: cleanDescr(sk.secDescrText || ""),
        });
      }
    }
    if (resolvedItemSummary && Array.isArray(resolvedItemSummary.grantedSkills)) {
      for (const gs of resolvedItemSummary.grantedSkills) {
        const skillId =
          gs.skillId ||
          String(gs.name || "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "");
        const skillDef =
          resolvedCatalog && typeof resolvedCatalog.getSkill === "function"
            ? resolvedCatalog.getSkill(skillId)
            : null;
        granted.push({
          uid: `granted_item_${gs.slotId}`,
          skillName: gs.name,
          displayName: skillDef && i18n ? i18n.formatName(skillDef, langMode) : gs.name,
          skillId,
          skillDef,
          source: "granted",
          grantedBy: gs.sourceName || gs.slotId,
          descr: cleanDescr(gs.descr || ""),
        });
      }
    }
    return granted;
  }

  function evaluateGems(stage, catalog, bonusContext = {}, setMode = "set1") {
    const groups = (stage && stage.gems && stage.gems.groups) || [];
    const plusLevelsByTag = bonusContext.plusLevelsByTag || {};
    const extraSkillSlots = bonusContext.extraSkillSlots || 0;
    const gemlingQualBonus = bonusContext.gemQualityBonus || 0;
    const reservationEfficiency = bonusContext.reservationEfficiency || 1.0;

    let spiritReservedSet1 = 0;
    let spiritReservedSet2 = 0;
    let supportAddedStr = 0;
    let supportAddedDex = 0;
    let supportAddedInt = 0;
    let redSupports = 0;
    let greenSupports = 0;
    let blueSupports = 0;
    let activeGemSlotsUsed = 0;

    const evaluatedGroups = [];

    for (let idx = 0; idx < groups.length; idx++) {
      const grp = groups[idx];
      const skillDef = catalog.getSkill(grp.skillId);
      if (grp.source !== "granted") activeGemSlotsUsed++;

      const tags = skillDef ? skillDef.tags || [] : [];
      let bonusLvl = 0;
      for (const t of tags) {
        const key = String(t).toLowerCase();
        if (plusLevelsByTag[key]) bonusLvl += plusLevelsByTag[key];
      }
      if (plusLevelsByTag.all) bonusLvl += plusLevelsByTag.all;

      const effectiveLevel = Math.min(40, (Number(grp.lvl) || 1) + bonusLvl);
      const effectiveQuality = Math.min(40, (Number(grp.qual) || 0) + gemlingQualBonus);
      const reqs = computeGemLevelRequirements(skillDef, Number(grp.lvl) || 1, false);

      let spiritCost = skillDef ? Number(skillDef.spiritCost) || 0 : 0;
      let spiritMult = 1.0;
      let flatExtraSpirit = 0;

      const supportsEval = [];
      const enabledSupports = [];

      const maxSockets = Math.max(1, Math.min(5, Number(grp.sockets) || 3));
      const supList = Array.isArray(grp.supports) ? grp.supports : [];

      for (let sIdx = 0; sIdx < supList.length; sIdx++) {
        const sRef = supList[sIdx];
        const supDef = catalog.getSupport(sRef.id);
        const compat = isSupportCompatible(tags, supDef);
        const active = grp.enabled !== false && sRef.enabled !== false && sIdx < maxSockets;

        if (active && supDef) {
          enabledSupports.push(supDef);
          if (supDef.color === "red") {
            if (!supDef.unverifiedMeta) redSupports++;
            supportAddedStr += supDef.attrAdded && typeof supDef.attrAdded.str === "number" ? supDef.attrAdded.str : 5;
          } else if (supDef.color === "green") {
            if (!supDef.unverifiedMeta) greenSupports++;
            supportAddedDex += supDef.attrAdded && typeof supDef.attrAdded.dex === "number" ? supDef.attrAdded.dex : 5;
          } else if (supDef.color === "blue") {
            if (!supDef.unverifiedMeta) blueSupports++;
            supportAddedInt += supDef.attrAdded && typeof supDef.attrAdded.int === "number" ? supDef.attrAdded.int : 5;
          }
          if (spiritCost > 0) {
            spiritMult *= Number(supDef.spiritMultiplier) || 1.0;
            flatExtraSpirit += Number(supDef.flatSpiritCost) || 0;
          }
        }

        const supMeta = buildGemMeta(supDef, true);
        supportsEval.push({
          index: sIdx,
          id: sRef.id,
          enabled: sRef.enabled !== false,
          overSocketLimit: sIdx >= maxSockets,
          supDef,
          compat,
          colors: supMeta.colors,
          orbClass: supMeta.orbClass,
          attrLabel: supMeta.attrLabel,
          branchInfo: supMeta.branchInfo,
          damageTypes: supMeta.damageTypes,
        });
      }

      const finalSpirit =
        spiritCost > 0 && grp.enabled !== false
          ? Math.round(((spiritCost * spiritMult) + flatExtraSpirit) / Math.max(0.1, reservationEfficiency))
          : 0;

      if (finalSpirit > 0) {
        if (grp.set === "set1") spiritReservedSet1 += finalSpirit;
        else if (grp.set === "set2") spiritReservedSet2 += finalSpirit;
        else {
          spiritReservedSet1 += finalSpirit;
          spiritReservedSet2 += finalSpirit;
        }
      }

      const activeInSet =
        grp.enabled !== false &&
        (grp.set === "both" || grp.set === setMode);

      const skillMeta = buildGemMeta(skillDef, false);
      evaluatedGroups.push({
        index: idx,
        group: grp,
        skillDef,
        displayName: skillDef ? i18n.formatName(skillDef, "dual") : grp.skillId || "Sin seleccionar",
        effectiveLevel,
        bonusLvl,
        effectiveQuality,
        reqs,
        spiritCost: finalSpirit,
        activeInSet,
        supportsEval,
        enabledSupports,
        colors: skillMeta.colors,
        orbClass: skillMeta.orbClass,
        attrLabel: skillMeta.attrLabel,
        branchInfo: skillMeta.branchInfo,
        damageTypes: skillMeta.damageTypes,
      });
    }

    return {
      groups: evaluatedGroups,
      activeGemSlotsUsed,
      maxGemSlots: 9 + extraSkillSlots,
      spiritReservedSet1,
      spiritReservedSet2,
      spiritReservedActive: setMode === "set2" ? spiritReservedSet2 : spiritReservedSet1,
      supportReqStr: supportAddedStr,
      supportReqDex: supportAddedDex,
      supportReqInt: supportAddedInt,
      supportColorCounts: { red: redSupports, green: greenSupports, blue: blueSupports },
    };
  }

  const api = {
    computeGemLevelRequirements,
    isSupportCompatible,
    discoverGrantedSkills,
    evaluateGems,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2GemEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
