(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;
  const itemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./item-engine")
      : global.Poe2ItemEngine;

  function validateStage(treeEngine, stage, catalog, calcResult, setMode = "set1") {
    const issues = [];
    const bySlot = new Map();
    const byGemGroup = new Map();
    const bySupport = new Map();

    const addIssue = (issue) => {
      issues.push(issue);
      if (issue.slotId) {
        if (!bySlot.has(issue.slotId)) bySlot.set(issue.slotId, []);
        bySlot.get(issue.slotId).push(issue);
      }
      if (issue.gemUid) {
        if (!byGemGroup.has(issue.gemUid)) byGemGroup.set(issue.gemUid, []);
        byGemGroup.get(issue.gemUid).push(issue);
      }
      if (issue.supportKey) {
        if (!bySupport.has(issue.supportKey)) bySupport.set(issue.supportKey, []);
        bySupport.get(issue.supportKey).push(issue);
      }
    };

    const lvl = Number(stage.l) || 100;
    const a = calcResult.attributes;
    const mech = calcResult.mechanics;
    const redAttrPct = mech.reducedAttrReqPct + calcResult.itemModifiersSummary.reducedAttrReqPct;
    const attrMult = Math.max(0.1, 1 - redAttrPct / 100);

    // 1. Passive Tree Budget
    const budget = treeEngine.getBudget();
    if (budget.totalUsed > budget.maxTotalPoints) {
      addIssue({
        id: "tree_over_passive",
        tab: "tree",
        shortLabel: `Pasivos ${budget.totalUsed}/${budget.maxTotalPoints}`,
        detail: `Puntos pasivos excedidos: ${budget.totalUsed} / ${budget.maxTotalPoints} disponibles para Nivel ${lvl} + ${budget.questPoints} misiones.`,
      });
    }
    if (budget.set1Spent > budget.maxWeaponSetPoints) {
      addIssue({
        id: "tree_over_set1",
        tab: "tree",
        shortLabel: `Set I ${budget.set1Spent}/${budget.maxWeaponSetPoints}`,
        detail: `Puntos de Set de Armas I excedidos: ${budget.set1Spent} / ${budget.maxWeaponSetPoints}.`,
      });
    }
    if (budget.set2Spent > budget.maxWeaponSetPoints) {
      addIssue({
        id: "tree_over_set2",
        tab: "tree",
        shortLabel: `Set II ${budget.set2Spent}/${budget.maxWeaponSetPoints}`,
        detail: `Puntos de Set de Armas II excedidos: ${budget.set2Spent} / ${budget.maxWeaponSetPoints}.`,
      });
    }
    if (budget.ascSpent > budget.maxAscendancyPoints) {
      addIssue({
        id: "tree_over_asc",
        tab: "tree",
        shortLabel: `Asc. ${budget.ascSpent}/${budget.maxAscendancyPoints}`,
        detail: `Puntos de Ascendencia excedidos: ${budget.ascSpent} / ${budget.maxAscendancyPoints}.`,
      });
    }

    // 2. Items & Equipment Rules
    const resolvedSlots = calcResult.itemCol.resolvedSlots;
    let maxItemStrReq = 0;
    let maxItemDexReq = 0;
    let maxItemIntReq = 0;

    for (const meta of itemEngine.SLOT_META) {
      const slotId = meta.id;
      const res = resolvedSlots[slotId];
      if (!res) continue;

      const label = meta.labelEs;
      const isMartial = res.isMartialWeapon;
      const giantsMult = mech.giantsBlood && isMartial ? 3 : 1;

      const reqStr = Math.ceil(res.reqStr * attrMult * giantsMult);
      const reqDex = Math.ceil(res.reqDex * attrMult * giantsMult);
      const reqInt = Math.ceil(res.reqInt * attrMult * giantsMult);

      maxItemStrReq = Math.max(maxItemStrReq, reqStr);
      maxItemDexReq = Math.max(maxItemDexReq, reqDex);
      maxItemIntReq = Math.max(maxItemIntReq, reqInt);

      if (lvl < res.reqLevel) {
        addIssue({
          id: `item_lvl_${slotId}`,
          tab: "items",
          slotId,
          shortLabel: `Nivel ${lvl}/${res.reqLevel}`,
          detail: `Este ítem (${label}) no se puede utilizar: Nivel ${lvl} / ${res.reqLevel} requerido.`,
        });
      }
      if (a.totalStr < reqStr) {
        addIssue({
          id: `item_str_${slotId}`,
          tab: "items",
          slotId,
          shortLabel: `Fuerza ${a.totalStr}/${reqStr}`,
          detail: `Este ítem (${label}) no se puede utilizar: Fuerza ${a.totalStr} / ${reqStr} (faltan ${reqStr - a.totalStr}${giantsMult === 3 ? ", ×3 por Giant's Blood" : ""}).`,
        });
      }
      if (a.totalDex < reqDex) {
        addIssue({
          id: `item_dex_${slotId}`,
          tab: "items",
          slotId,
          shortLabel: `Destreza ${a.totalDex}/${reqDex}`,
          detail: `Este ítem (${label}) no se puede utilizar: Destreza ${a.totalDex} / ${reqDex} (faltan ${reqDex - a.totalDex}${giantsMult === 3 ? ", ×3 por Giant's Blood" : ""}).`,
        });
      }
      if (a.totalInt < reqInt) {
        addIssue({
          id: `item_int_${slotId}`,
          tab: "items",
          slotId,
          shortLabel: `Inteligencia ${a.totalInt}/${reqInt}`,
          detail: `Este ítem (${label}) no se puede utilizar: Inteligencia ${a.totalInt} / ${reqInt} (faltan ${reqInt - a.totalInt}${giantsMult === 3 ? ", ×3 por Giant's Blood" : ""}).`,
        });
      }

      // Affix count & legality checks
      const spec = res.spec;
      if (spec.rarity === "magic") {
        if ((spec.prefixes || []).length > 1) {
          addIssue({
            id: `item_mag_pre_${slotId}`,
            tab: "items",
            slotId,
            shortLabel: `Prefijos ${spec.prefixes.length}/1`,
            detail: `${label} (Mágico) excede el máximo de 1 Prefijo (${spec.prefixes.length}/1).`,
          });
        }
        if ((spec.suffixes || []).length > 1) {
          addIssue({
            id: `item_mag_suf_${slotId}`,
            tab: "items",
            slotId,
            shortLabel: `Sufijos ${spec.suffixes.length}/1`,
            detail: `${label} (Mágico) excede el máximo de 1 Sufijo (${spec.suffixes.length}/1).`,
          });
        }
      } else if (spec.rarity === "rare") {
        if ((spec.prefixes || []).length > 3) {
          addIssue({
            id: `item_rare_pre_${slotId}`,
            tab: "items",
            slotId,
            shortLabel: `Prefijos ${spec.prefixes.length}/3`,
            detail: `${label} (Raro) excede el máximo de 3 Prefijos (${spec.prefixes.length}/3).`,
          });
        }
        if ((spec.suffixes || []).length > 3) {
          addIssue({
            id: `item_rare_suf_${slotId}`,
            tab: "items",
            slotId,
            shortLabel: `Sufijos ${spec.suffixes.length}/3`,
            detail: `${label} (Raro) excede el máximo de 3 Sufijos (${spec.suffixes.length}/3).`,
          });
        }
      }

      // Affix base legality (only magic/rare items carry crafted prefixes/suffixes)
      if (spec.rarity !== "normal" && spec.rarity !== "unique") {
        for (const mod of [...(spec.prefixes || []), ...(spec.suffixes || [])]) {
          const af = catalog.getAffix(mod.statId);
          if (af && Array.isArray(af.allowedCategories) && !af.allowedCategories.includes(res.category)) {
            addIssue({
              id: `item_illegal_affix_${slotId}_${mod.statId}`,
              tab: "items",
              slotId,
              shortLabel: `Afijo ilegal`,
              detail: `${label}: "${i18n.formatName(af, "dual")}" no puede salir en la categoría ${res.category}.`,
            });
          }
        }
      }

      // Rune socket limit
      if ((spec.runes || []).length > res.maxRuneSockets) {
        addIssue({
          id: `item_runes_${slotId}`,
          tab: "items",
          slotId,
          shortLabel: `Runas ${spec.runes.length}/${res.maxRuneSockets}`,
          detail: `${label}: Runas engarzadas (${spec.runes.length}) superan los huecos de la base (${res.maxRuneSockets}).`,
        });
      }
    }

    // Two-handed + Offhand checks for Set I & Set II
    for (const setNum of ["1", "2"]) {
      const mainR = resolvedSlots[`weapon${setNum}_main`];
      const offR = resolvedSlots[`weapon${setNum}_off`];
      if (mainR && mainR.handedness === "2h" && offR) {
        const isBowQuiver = mainR.category === "bow" && offR.category === "quiver";
        const isGiantsBloodOk =
          mech.giantsBlood && ["axe_2h", "mace_2h", "sword_2h"].includes(mainR.category);
        const isLordWildsOk =
          mech.lordOfTheWilds && mainR.category === "talisman" && offR.category === "sceptre" && !offR.uniqueDef;
        if (!isBowQuiver && !isGiantsBloodOk && !isLordWildsOk) {
          addIssue({
            id: `offhand_2h_set${setNum}`,
            tab: "items",
            slotId: `weapon${setNum}_off`,
            shortLabel: `Mano sec. inválida`,
            detail: `Set ${setNum}: No puedes equipar mano secundaria con arma a 2 manos (${i18n.formatName(mainR.baseDef, "dual")}) sin Giant's Blood o Arco+Carcaj.`,
          });
        }
      }
    }

    // Ring 3 check (Ritualist Unfurled Finger)
    if (resolvedSlots.ring3 && !mech.unfurledFinger) {
      addIssue({
        id: "ring3_unfurled",
        tab: "items",
        slotId: "ring3",
        shortLabel: "Requiere Unfurled Finger",
        detail: "El 3.er Anillo no se puede utilizar sin el nodo de Ascendencia Ritualist 'Unfurled Finger' (+1 Ring Slot).",
      });
    }

    // Belt Charm Slots check
    const beltRes = resolvedSlots.belt;
    let maxCharmSlots = beltRes ? beltRes.baseCharmSlots || 1 : 1;
    if (beltRes) {
      for (const m of beltRes.globalMods) {
        if (m.statId === "charm_slots") maxCharmSlots = Math.max(maxCharmSlots, Number(m.val) || 1);
      }
    }
    if (mech.intricateSigils) maxCharmSlots += 1;
    maxCharmSlots = Math.min(3, maxCharmSlots);

    ["charm1", "charm2", "charm3"].forEach((cid, idx) => {
      if (resolvedSlots[cid] && idx + 1 > maxCharmSlots) {
        addIssue({
          id: `charm_cap_${cid}`,
          tab: "items",
          slotId: cid,
          shortLabel: `Charms ${idx + 1}/${maxCharmSlots}`,
          detail: `Talismán ${idx + 1} excede las ranuras disponibles del cinturón (${maxCharmSlots} ranura(s)).`,
        });
      }
    });

    // Tree Jewel Socket count check
    const treeJewelsCount = (stage.items && stage.items.jewels ? stage.items.jewels : []).length;
    const allocatedSockets = calcResult.treeAgg.jewelSockets.length;
    if (treeJewelsCount > allocatedSockets) {
      addIssue({
        id: "jewel_sockets_over",
        tab: "tree",
        shortLabel: `Joyas ${treeJewelsCount}/${allocatedSockets}`,
        detail: `Tienes ${treeJewelsCount} Joya(s) configuradas pero solo ${allocatedSockets} hueco(s) de joya asignados en el Árbol.`,
      });
    }

    // 3. Gems, Supports, Spirit & Weapon Compatibility
    const gEval = calcResult.gemEval;
    if (gEval.activeGemSlotsUsed > gEval.maxGemSlots) {
      addIssue({
        id: "gem_slots_over",
        tab: "gems",
        shortLabel: `Ranuras ${gEval.activeGemSlotsUsed}/${gEval.maxGemSlots}`,
        detail: `Habilidades equipadas (${gEval.activeGemSlotsUsed}) superan las ranuras disponibles (${gEval.maxGemSlots}).`,
      });
    }

    // Spirit budgets per set
    if (calcResult.spirit.reservedSet1 > calcResult.spirit.max) {
      addIssue({
        id: "spirit_over_set1",
        tab: "gems",
        shortLabel: `Espíritu Set I ${calcResult.spirit.reservedSet1}/${calcResult.spirit.max}`,
        detail: `Espíritu insuficiente en Set I: ${calcResult.spirit.reservedSet1} / ${calcResult.spirit.max} (faltan ${calcResult.spirit.reservedSet1 - calcResult.spirit.max}).`,
      });
    }
    if (calcResult.spirit.reservedSet2 > calcResult.spirit.max) {
      addIssue({
        id: "spirit_over_set2",
        tab: "gems",
        shortLabel: `Espíritu Set II ${calcResult.spirit.reservedSet2}/${calcResult.spirit.max}`,
        detail: `Espíritu insuficiente en Set II: ${calcResult.spirit.reservedSet2} / ${calcResult.spirit.max} (faltan ${calcResult.spirit.reservedSet2 - calcResult.spirit.max}).`,
      });
    }

    // Support flat attribute addition checks (+5 STR/DEX/INT per colored support)
    let maxGemStrReq = gEval.supportReqStr;
    let maxGemDexReq = gEval.supportReqDex;
    let maxGemIntReq = gEval.supportReqInt;

    const highestAttr = Math.max(a.totalStr, a.totalDex, a.totalInt);
    const checkAttr = (have, req) => (mech.adaptiveCapability ? highestAttr >= req : have >= req);

    if (!checkAttr(a.totalStr, gEval.supportReqStr)) {
      addIssue({
        id: "supports_str_req",
        tab: "gems",
        shortLabel: `Fuerza Gemas ${a.totalStr}/${gEval.supportReqStr}`,
        detail: `Gemas de asistencia Rojas requieren Fuerza ${a.totalStr} / ${gEval.supportReqStr}.`,
      });
    }
    if (!checkAttr(a.totalDex, gEval.supportReqDex)) {
      addIssue({
        id: "supports_dex_req",
        tab: "gems",
        shortLabel: `Destreza Gemas ${a.totalDex}/${gEval.supportReqDex}`,
        detail: `Gemas de asistencia Verdes requieren Destreza ${a.totalDex} / ${gEval.supportReqDex}.`,
      });
    }
    if (!checkAttr(a.totalInt, gEval.supportReqInt)) {
      addIssue({
        id: "supports_int_req",
        tab: "gems",
        shortLabel: `Inteligencia Gemas ${a.totalInt}/${gEval.supportReqInt}`,
        detail: `Gemas de asistencia Azules requieren Inteligencia ${a.totalInt} / ${gEval.supportReqInt}.`,
      });
    }

    const wep1Main = resolvedSlots.weapon1_main;
    const wep1Off = resolvedSlots.weapon1_off;
    const wep2Main = resolvedSlots.weapon2_main;
    const wep2Off = resolvedSlots.weapon2_off;

    for (const grpRes of gEval.groups) {
      const grp = grpRes.group;
      const sk = grpRes.skillDef;
      if (!sk) continue;

      const r = grpRes.reqs;
      const effReqStr = Math.ceil(r.reqStr * attrMult);
      const effReqDex = Math.ceil(r.reqDex * attrMult);
      const effReqInt = Math.ceil(r.reqInt * attrMult);
      maxGemStrReq = Math.max(maxGemStrReq, effReqStr);
      maxGemDexReq = Math.max(maxGemDexReq, effReqDex);
      maxGemIntReq = Math.max(maxGemIntReq, effReqInt);

      if (lvl < r.reqLevel) {
        addIssue({
          id: `gem_lvl_${grp.uid}`,
          tab: "gems",
          gemUid: grp.uid,
          shortLabel: `Nivel ${lvl}/${r.reqLevel}`,
          detail: `${grpRes.displayName}: requiere Nivel de personaje ${lvl} / ${r.reqLevel}.`,
        });
      }
      if (!checkAttr(a.totalStr, effReqStr)) {
        addIssue({
          id: `gem_str_${grp.uid}`,
          tab: "gems",
          gemUid: grp.uid,
          shortLabel: `STR ${a.totalStr}/${effReqStr}`,
          detail: `${grpRes.displayName}: no se puede utilizar — Fuerza ${a.totalStr} / ${effReqStr}.`,
        });
      }
      if (!checkAttr(a.totalDex, effReqDex)) {
        addIssue({
          id: `gem_dex_${grp.uid}`,
          tab: "gems",
          gemUid: grp.uid,
          shortLabel: `DEX ${a.totalDex}/${effReqDex}`,
          detail: `${grpRes.displayName}: no se puede utilizar — Destreza ${a.totalDex} / ${effReqDex}.`,
        });
      }
      if (!checkAttr(a.totalInt, effReqInt)) {
        addIssue({
          id: `gem_int_${grp.uid}`,
          tab: "gems",
          gemUid: grp.uid,
          shortLabel: `INT ${a.totalInt}/${effReqInt}`,
          detail: `${grpRes.displayName}: no se puede utilizar — Inteligencia ${a.totalInt} / ${effReqInt}.`,
        });
      }

      // Weapon requirement check (inspect both main and offhand; for "both", OK if at least one set matches)
      if (Array.isArray(sk.weaponReq) && sk.weaponReq.length > 0 && grp.enabled !== false) {
        const checkSet = (mainW, offW) => {
          const cats = [];
          if (mainW && mainW.category) cats.push(mainW.category);
          if (offW && offW.category) cats.push(offW.category);
          const ok = cats.some((c) => sk.weaponReq.includes(c));
          return { ok, cats, hasAny: cats.length > 0 };
        };
        const s1 = checkSet(wep1Main, wep1Off);
        const s2 = checkSet(wep2Main, wep2Off);

        if (grp.set === "both") {
          const setOk = s1.ok || s2.ok;
          if (!setOk) {
            const detailCats = s1.hasAny ? s1.cats.join(" / ") : s2.hasAny ? s2.cats.join(" / ") : "";
            addIssue({
              id: `gem_wep_${grp.uid}_s1`,
              tab: "gems",
              gemUid: grp.uid,
              shortLabel: `Arma incompatible`,
              detail: `${grpRes.displayName} no se puede usar en Set I ni Set II: requiere [${sk.weaponReq.join(" / ")}]${detailCats ? ` (equipado: ${detailCats})` : " (sin arma equipada)"}.`,
            });
          }
        } else {
          const sNum = grp.set === "set2" ? "2" : "1";
          const stCheck = sNum === "2" ? s2 : s1;
          if (!stCheck.ok) {
            const eqLabel = stCheck.hasAny ? ` (equipado: ${stCheck.cats.join(" / ")})` : " (sin arma equipada)";
            addIssue({
              id: `gem_wep_${grp.uid}_s${sNum}`,
              tab: "gems",
              gemUid: grp.uid,
              shortLabel: `Arma Set ${sNum}`,
              detail: `${grpRes.displayName} no se puede usar en Set ${sNum}: requiere [${sk.weaponReq.join(" / ")}]${eqLabel}.`,
            });
          }
        }
      }

      // Supports inside group
      const seenFamilies = new Set();
      for (const sEv of grpRes.supportsEval) {
        const supportKey = `${grp.uid}:${sEv.index}`;
        if (sEv.overSocketLimit && sEv.enabled) {
          addIssue({
            id: `sup_socket_${supportKey}`,
            tab: "gems",
            gemUid: grp.uid,
            supportKey,
            shortLabel: `Hueco excedido`,
            detail: `Soporte #${sEv.index + 1} excede los ${grp.sockets} huecos actuales de la gema.`,
          });
        }
        if (sEv.supDef && sEv.enabled) {
          if (!sEv.compat.ok) {
            addIssue({
              id: `sup_compat_${supportKey}`,
              tab: "gems",
              gemUid: grp.uid,
              supportKey,
              shortLabel: `Incompatible`,
              detail: `${i18n.formatName(sEv.supDef, "dual")} no aplica a ${grpRes.displayName}: ${sEv.compat.reason}.`,
            });
          }
          if (seenFamilies.has(sEv.supDef.familyId)) {
            addIssue({
              id: `sup_dup_${supportKey}`,
              tab: "gems",
              gemUid: grp.uid,
              supportKey,
              shortLabel: `Soporte duplicado`,
              detail: `No puedes enlazar dos gemas de la misma familia (${i18n.formatName(sEv.supDef, "dual")}) en la misma habilidad.`,
            });
          }
          seenFamilies.add(sEv.supDef.familyId);
        }
      }
    }

    // 4. Elemental Resistance Cap Notice (Endgame level >= 65)
    if (lvl >= 65) {
      const res = calcResult.defences.resistances;
      for (const [key, label] of [
        ["rawFire", "Fuego"],
        ["rawCold", "Frío"],
        ["rawLight", "Rayo"],
      ]) {
        if (res[key] < 75) {
          addIssue({
            id: `res_uncapped_${key}`,
            tab: "stats",
            shortLabel: `Res. ${label} ${res[key]}%/75%`,
            detail: `Resistencia a ${label} por debajo del cap en Endgame: ${res[key]}% / 75%.`,
          });
        }
      }
    }

    const byTab = { tree: 0, gems: 0, items: 0, stats: 0, overview: issues.length };
    for (const iss of issues) {
      if (byTab[iss.tab] !== undefined) byTab[iss.tab]++;
    }

    return {
      issues,
      bySlot,
      byGemGroup,
      bySupport,
      byTab,
      requiredAttributes: {
        str: Math.max(maxItemStrReq, maxGemStrReq),
        dex: Math.max(maxItemDexReq, maxGemDexReq),
        int: Math.max(maxItemIntReq, maxGemIntReq),
      },
    };
  }

  const api = { validateStage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2ValidatorEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
