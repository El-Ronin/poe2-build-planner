(function (global) {
  "use strict";

  const gemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./gem-engine")
      : global.Poe2GemEngine;
  const itemEngine =
    typeof module !== "undefined" && module.exports
      ? require("./item-engine")
      : global.Poe2ItemEngine;

  function parseTreeMechanics(treeAgg, heraldActive) {
    const out = {
      flatStr: 0,
      flatDex: 0,
      flatInt: 0,
      pctIncAttr: 0,
      lessAttrMult: 1.0,
      doubleInherentAttr: false,
      giantsBlood: false,
      adaptiveCapability: false,
      chaosInoculation: false,
      eldritchBattery: false,
      ironReflexes: false,
      resoluteTechnique: false,
      bloodMagic: false,
      avatarOfFire: false,
      lethalVenom: false,
      mysticAttunement: false,
      unfurledFinger: false,
      intricateSigils: false,
      lordOfTheWilds: false,
      reducedAttrReqPct: 0,
      gemQualityBonus: 0,
      flatLife: 0,
      pctLife: 0,
      flatMana: 0,
      pctMana: 0,
      pctEs: 0,
      pctEvasion: 0,
      pctArmour: 0,
      flatSpirit: 0,
      pctSpirit: 0,
      fireRes: 0,
      coldRes: 0,
      lightningRes: 0,
      chaosRes: 0,
      maxFireRes: 0,
      maxColdRes: 0,
      maxLightningRes: 0,
      moveSpeedPct: 0,
      attackSpeedPct: 0,
      castSpeedPct: 0,
      skillSpeedPct: 0,
      poisonFasterPct: 0,
      damagingAilmentsFasterPct: 0,
      poisonMagPct: 0,
      damagingAilmentMagPct: 0,
      ailmentMagPct: 0,
      ailmentDurationPct: 0,
      extraPoisonStacks: 0,
      lowToleranceFirstHitMag: 0,
      chaosDmgPct: 0,
      physDmgPct: 0,
      eleDmgPct: 0,
      fireDmgPct: 0,
      coldDmgPct: 0,
      lightDmgPct: 0,
      attackDmgPct: 0,
      meleeDmgPct: 0,
      projDmgPct: 0,
      spellDmgPct: 0,
      ailmentHitDmgPct: 0,
      extraChaosPct: 0,
      critChancePct: 0,
      critDmgBonus: 0,
      moreRareUniqueDmg: 1.0,
      agonisingCalamityActive: false,
      hasInstilledVenom: false,
      integratedEfficiency: false,
      thaumaturgicalInfusion: false,
    };

    if (!treeAgg) return out;

    const activeNodeNames = new Set([
      ...(treeAgg.keystones || []).map((e) => e.node.name),
      ...(treeAgg.notables || []).map((e) => e.node.name),
      ...(treeAgg.ascNodes || []).map((e) => e.node.name),
      ...(treeAgg.anointedEntry ? [treeAgg.anointedEntry.node.name] : []),
    ]);

    if (activeNodeNames.has("Giant's Blood")) out.giantsBlood = true;
    if (activeNodeNames.has("Adaptive Capability")) out.adaptiveCapability = true;
    if (activeNodeNames.has("Chaos Inoculation")) out.chaosInoculation = true;
    if (activeNodeNames.has("Eldritch Battery")) out.eldritchBattery = true;
    if (activeNodeNames.has("Iron Reflexes")) out.ironReflexes = true;
    if (activeNodeNames.has("Resolute Technique")) out.resoluteTechnique = true;
    if (activeNodeNames.has("Blood Magic")) out.bloodMagic = true;
    if (activeNodeNames.has("Avatar of Fire")) out.avatarOfFire = true;
    if (activeNodeNames.has("Lethal Venom")) out.lethalVenom = true;
    if (activeNodeNames.has("Mystic Attunement")) out.mysticAttunement = true;
    if (activeNodeNames.has("Unfurled Finger")) out.unfurledFinger = true;
    if (activeNodeNames.has("Intricate Sigils")) out.intricateSigils = true;
    if (activeNodeNames.has("Lord of the Wilds")) out.lordOfTheWilds = true;
    if (activeNodeNames.has("Enhanced Effectiveness")) {
      out.lessAttrMult *= 0.8;
      out.doubleInherentAttr = true;
    }
    if (activeNodeNames.has("Instilled Venom")) out.hasInstilledVenom = true;
    if (activeNodeNames.has("Integrated Efficiency")) out.integratedEfficiency = true;
    if (activeNodeNames.has("Thaumaturgical Infusion")) out.thaumaturgicalInfusion = true;

    for (const s of treeAgg.allStats || []) {
      const txt = s.text;
      let m;
      if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+reduced Attribute Requirements/i))) {
        out.reducedAttrReqPct += Number(m[1]);
      } else if ((m = txt.match(/^\+(\d+)%\s+to Quality of all Skills/i))) {
        out.gemQualityBonus += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased maximum Life$/i))) {
        out.pctLife += Number(m[1]);
      } else if ((m = txt.match(/^\+(\d+)\s+to maximum Life$/i))) {
        out.flatLife += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased maximum Mana$/i))) {
        out.pctMana += Number(m[1]);
      } else if ((m = txt.match(/^\+(\d+)\s+to maximum Mana$/i))) {
        out.flatMana += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased maximum Energy Shield$/i))) {
        out.pctEs += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Evasion Rating$/i))) {
        out.pctEvasion += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Armour$/i))) {
        out.pctArmour += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Evasion and Energy Shield$/i))) {
        out.pctEvasion += Number(m[1]);
        out.pctEs += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Defences$/i))) {
        out.pctArmour += Number(m[1]);
        out.pctEvasion += Number(m[1]);
        out.pctEs += Number(m[1]);
      } else if ((m = txt.match(/^\+(\d+)\s+to Spirit$/i))) {
        out.flatSpirit += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+reduced Spirit$/i))) {
        out.pctSpirit -= Number(m[1]);
      } else if ((m = txt.match(/^\+?(-?\d+)%\s+to Fire Resistance$/i))) {
        out.fireRes += Number(m[1]);
      } else if ((m = txt.match(/^\+?(-?\d+)%\s+to Cold Resistance$/i))) {
        out.coldRes += Number(m[1]);
      } else if ((m = txt.match(/^\+?(-?\d+)%\s+to Lightning Resistance$/i))) {
        out.lightningRes += Number(m[1]);
      } else if ((m = txt.match(/^\+?(-?\d+)%\s+to Chaos Resistance$/i))) {
        out.chaosRes += Number(m[1]);
      } else if ((m = txt.match(/^\+?(-?\d+)%\s+to all Elemental Resistances$/i))) {
        const v = Number(m[1]);
        out.fireRes += v;
        out.coldRes += v;
        out.lightningRes += v;
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Movement Speed$/i))) {
        out.moveSpeedPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Attack Speed$/i))) {
        out.attackSpeedPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Cast Speed$/i))) {
        out.castSpeedPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Skill Speed$/i))) {
        out.skillSpeedPct += Number(m[1]);
      } else if ((m = txt.match(/^Poisons you inflict deal Damage (\d+(?:\.\d+)?)% faster$/i))) {
        out.poisonFasterPct += Number(m[1]);
      } else if ((m = txt.match(/^Damaging Ailments deal damage (\d+(?:\.\d+)?)% faster$/i))) {
        out.damagingAilmentsFasterPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Magnitude of Poison you inflict$/i))) {
        out.poisonMagPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Magnitude of Damaging Ailments you inflict$/i))) {
        out.damagingAilmentMagPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Magnitude of Ailments you inflict$/i))) {
        out.ailmentMagPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+reduced Poison Duration$/i))) {
        out.ailmentDurationPct -= Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Poison Duration$/i))) {
        out.ailmentDurationPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Chaos Damage$/i))) {
        out.chaosDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Chaos Damage while affected by (?:a )?Herald/i)) && heraldActive) {
        out.chaosDmgPct += Number(m[1]);
        out.agonisingCalamityActive = true;
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Damage while affected by a Herald$/i)) && heraldActive) {
        out.physDmgPct += Number(m[1]);
        out.chaosDmgPct += Number(m[1]);
        out.eleDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Physical Damage$/i))) {
        out.physDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Elemental Damage$/i))) {
        out.eleDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Attack Damage$/i))) {
        out.attackDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Spell Damage$/i))) {
        out.spellDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Damage with Hits against Enemies affected by Ailments/i))) {
        out.ailmentHitDmgPct += Number(m[1]);
      } else if ((m = txt.match(/^Gain (\d+(?:\.\d+)?)% of Damage as Extra Chaos Damage/i))) {
        out.extraChaosPct += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Critical Hit Chance$/i))) {
        out.critChancePct += Number(m[1]);
      } else if ((m = txt.match(/^\+(\d+)%\s+to Critical Damage Bonus$/i))) {
        out.critDmgBonus += Number(m[1]);
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+more Damage against Rare and Unique enemies/i))) {
        out.moreRareUniqueDmg *= 1 + Number(m[1]) / 100;
      } else if ((m = txt.match(/^(\d+(?:\.\d+)?)%\s+increased Magnitude of Poison you inflict on targets not already Poisoned/i))) {
        out.lowToleranceFirstHitMag += Number(m[1]);
      }
    }

    // Also inspect raw node lines for stats with multiple numbers that aggregateStats didn't match with single regex
    for (const e of [...(treeAgg.notables || []), ...(treeAgg.ascNodes || []), ...(treeAgg.keystones || [])]) {
      for (const raw of e.stats || []) {
        const clean = String(raw).replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1").replace(/\[([^\]]+)\]/g, "$1");
        if (/increased Chaos Damage while affected by a Herald/i.test(clean) && heraldActive && !out.agonisingCalamityActive) {
          const m = clean.match(/(\d+(?:\.\d+)?)%/);
          if (m) {
            out.chaosDmgPct += Number(m[1]);
            out.agonisingCalamityActive = true;
          }
        }
        if (/increased Attack Damage while on Low Life/i.test(clean)) {
          // Killer Instinct: +40% Attack Damage while on Full Life or +60% etc.
        }
        if (/increased Magnitude of Poison you inflict on targets not already/i.test(clean) && !out.lowToleranceFirstHitMag) {
          const m = clean.match(/(\d+(?:\.\d+)?)%/);
          if (m) out.lowToleranceFirstHitMag = Number(m[1]);
        }
      }
    }

    return out;
  }

  function calculateStage(treeEngine, stage, catalog, combatCfg = {}, setMode = "set1", skipSlotIds = new Set()) {
    const treeAgg = treeEngine.aggregateStats(setMode);
    const groups = (stage && stage.gems && stage.gems.groups) || [];
    const heraldActive = groups.some(
      (g) => g.enabled !== false && String(g.skillId).startsWith("herald_")
    );

    const tm = parseTreeMechanics(treeAgg, heraldActive);

    // Inspect belt for Ingenuity ring bonus
    const beltSlot = stage && stage.items && stage.items.slots && stage.items.slots.belt;
    const beltResolved = itemEngine.resolveSpecificItem(beltSlot, catalog);
    let ringBonusMult = 1.0;
    if (beltResolved) {
      for (const m of beltResolved.globalMods) {
        if (m.statId === "ring_bonus_pct") ringBonusMult += (Number(m.val) || 0) / 100;
      }
    }

    const itemCol = itemEngine.collectActiveItemModifiers(stage, catalog, setMode, {
      skipSlotIds,
      jewelryBonusMult: tm.mysticAttunement ? 1.25 : 1.0,
      ringBonusMult,
    });

    // Aggregate item modifiers
    const im = {
      str: 0,
      dex: 0,
      int: 0,
      allAttr: 0,
      flatLife: 0,
      maxLifePct: 0,
      flatMana: 0,
      flatSpirit: 0,
      fireRes: 0,
      coldRes: 0,
      lightningRes: 0,
      chaosRes: 0,
      moveSpeedPct: 0,
      atkSpdPct: 0,
      castSpdPct: 0,
      chaosDmgPct: 0,
      spellDmgPct: 0,
      atkDmgPct: 0,
      wedPct: 0,
      extraChaosPct: 0,
      critDmgBonus: 0,
      poisonFasterPct: 0,
      poisonMagPct: 0,
      reducedAttrReqPct: 0,
      extraSkillSlots: 0,
      extraPoisonStacks: 0,
      allDmgContributesPoison: false,
      lifeToEsPct: 0,
      esPct: 0,
      evasionPct: 0,
      flatPhysToAtk: [0, 0],
      flatChaosToAtk: [0, 0],
      plusLevelsByTag: {},
      localArmourTotal: 0,
      localEvasionTotal: 0,
      localEsTotal: 0,
      localBlock: 0,
    };

    for (const [sid, res] of Object.entries(itemCol.resolvedSlots)) {
      if (!res || !itemEngine.isSlotActiveForSet(sid, setMode)) continue;
      if (skipSlotIds.has(sid)) continue;
      if (res.armourCalc) {
        im.localArmourTotal += res.armourCalc.armour || 0;
        im.localEvasionTotal += res.armourCalc.evasion || 0;
        im.localEsTotal += res.armourCalc.es || 0;
        im.localBlock = Math.max(im.localBlock, res.armourCalc.block || 0);
      }
    }

    for (const m of itemCol.modifiers) {
      const v = m.val;
      switch (m.statId) {
        case "str": im.str += Number(v) || 0; break;
        case "dex": im.dex += Number(v) || 0; break;
        case "int": im.int += Number(v) || 0; break;
        case "all_attr": im.allAttr += Number(v) || 0; break;
        case "flat_life": im.flatLife += Number(v) || 0; break;
        case "max_life_pct": im.maxLifePct += Number(v) || 0; break;
        case "flat_mana": im.flatMana += Number(v) || 0; break;
        case "flat_spirit": im.flatSpirit += Number(v) || 0; break;
        case "fire_res": im.fireRes += Number(v) || 0; break;
        case "cold_res": im.coldRes += Number(v) || 0; break;
        case "lightning_res": im.lightningRes += Number(v) || 0; break;
        case "chaos_res": im.chaosRes += Number(v) || 0; break;
        case "all_ele_res":
          im.fireRes += Number(v) || 0;
          im.coldRes += Number(v) || 0;
          im.lightningRes += Number(v) || 0;
          break;
        case "move_speed": im.moveSpeedPct += Number(v) || 0; break;
        case "atk_spd": im.atkSpdPct += Number(v) || 0; break;
        case "cast_spd": im.castSpdPct += Number(v) || 0; break;
        case "chaos_dmg_pct": im.chaosDmgPct += Number(v) || 0; break;
        case "spell_dmg_pct": im.spellDmgPct += Number(v) || 0; break;
        case "atk_dmg_pct": im.atkDmgPct += Number(v) || 0; break;
        case "wed_pct": im.wedPct += Number(v) || 0; break;
        case "extra_chaos_pct": im.extraChaosPct += Number(v) || 0; break;
        case "crit_dmg_bonus": im.critDmgBonus += Number(v) || 0; break;
        case "poison_faster": im.poisonFasterPct += Number(v) || 0; break;
        case "poison_mag": im.poisonMagPct += Number(v) || 0; break;
        case "reduced_attr_req": im.reducedAttrReqPct += Number(v) || 0; break;
        case "extra_skill_slot": im.extraSkillSlots += Number(v) || 0; break;
        case "extra_poison_stacks": im.extraPoisonStacks += Number(v) || 0; break;
        case "all_dmg_poison": im.allDmgContributesPoison = true; break;
        case "life_to_es_pct": im.lifeToEsPct += Number(v) || 0; break;
        case "es_pct": im.esPct += Number(v) || 0; break;
        case "evasion_pct": im.evasionPct += Number(v) || 0; break;
        case "flat_phys_to_attacks":
          if (Array.isArray(v)) {
            im.flatPhysToAtk[0] += Number(v[0]) || 0;
            im.flatPhysToAtk[1] += Number(v[1]) || 0;
          }
          break;
        case "flat_chaos_to_attacks":
          if (Array.isArray(v)) {
            im.flatChaosToAtk[0] += Number(v[0]) || 0;
            im.flatChaosToAtk[1] += Number(v[1]) || 0;
          }
          break;
        case "plus_melee_lvl": im.plusLevelsByTag.melee = (im.plusLevelsByTag.melee || 0) + (Number(v) || 0); break;
        case "plus_proj_lvl": im.plusLevelsByTag.projectile = (im.plusLevelsByTag.projectile || 0) + (Number(v) || 0); break;
        case "plus_chaos_lvl": im.plusLevelsByTag.chaos = (im.plusLevelsByTag.chaos || 0) + (Number(v) || 0); break;
        case "plus_spell_lvl": im.plusLevelsByTag.spell = (im.plusLevelsByTag.spell || 0) + (Number(v) || 0); break;
        case "plus_minion_lvl": im.plusLevelsByTag.minion = (im.plusLevelsByTag.minion || 0) + (Number(v) || 0); break;
      }
    }

    // Total Attributes (Tree + Items)
    const ta = treeAgg.attributes;
    const totalStr = Math.floor((ta.baseStr + ta.flatStr + im.str + im.allAttr) * (1 + ta.pctStr / 100) * tm.lessAttrMult);
    const totalDex = Math.floor((ta.baseDex + ta.flatDex + im.dex + im.allAttr) * (1 + ta.pctDex / 100) * tm.lessAttrMult);
    const totalInt = Math.floor((ta.baseInt + ta.flatInt + im.int + im.allAttr) * (1 + ta.pctInt / 100) * tm.lessAttrMult);

    const lifePerStr = tm.giantsBlood ? 1 : tm.doubleInherentAttr ? 4 : 2;
    const accPerDex = tm.doubleInherentAttr ? 10 : 5;
    const manaPerInt = tm.doubleInherentAttr ? 4 : 2;

    const inherentLife = totalStr * lifePerStr;
    const inherentAccuracy = totalDex * accPerDex;
    const inherentMana = totalInt * manaPerInt;

    // Evaluate Gems with +Levels
    const reservationEfficiency = tm.lordOfTheWilds ? 0.5 : 1.0;
    const gemEval = gemEngine.evaluateGems(
      stage,
      catalog,
      {
        plusLevelsByTag: im.plusLevelsByTag,
        extraSkillSlots: im.extraSkillSlots,
        gemQualityBonus: tm.gemQualityBonus,
        reservationEfficiency,
      },
      setMode
    );

    // Spirit total
    const spiritMult = (1 + tm.pctSpirit / 100) * (tm.lordOfTheWilds ? 0.5 : 1.0);
    const maxSpirit = Math.max(0, Math.floor(((Number(stage.spBase) || 0) + tm.flatSpirit + im.flatSpirit) * spiritMult));

    // Defences
    const level = Number(stage.l) || 100;
    const baseCharLife = 16 + level * 12;
    const rawLife = (baseCharLife + inherentLife + tm.flatLife + im.flatLife) * (1 + (tm.pctLife + im.maxLifePct) / 100);
    const maxLife = tm.chaosInoculation ? 1 : Math.max(1, Math.round(rawLife * (1 - im.lifeToEsPct / 100)));
    const convertedEsFromLife = tm.chaosInoculation ? 0 : Math.round(rawLife * (im.lifeToEsPct / 100));

    const baseCharMana = 30 + level * 4;
    let maxMana = tm.bloodMagic ? 0 : Math.round((baseCharMana + inherentMana + tm.flatMana + im.flatMana) * (1 + tm.pctMana / 100));

    const totalEsRaw = Math.round((im.localEsTotal + convertedEsFromLife) * (1 + (tm.pctEs + im.esPct) / 100));
    const maxEs = tm.eldritchBattery ? 0 : totalEsRaw;
    if (tm.eldritchBattery && !tm.bloodMagic) {
      maxMana += totalEsRaw;
    }

    const totalEvasionRaw = Math.round(im.localEvasionTotal * (1 + (tm.pctEvasion + im.evasionPct) / 100));
    const evasion = tm.ironReflexes ? 0 : totalEvasionRaw;
    const armour = Math.round(im.localArmourTotal * (1 + tm.pctArmour / 100)) + (tm.ironReflexes ? totalEvasionRaw : 0);

    // Resistances (including Thaumaturgical Infusion)
    const maxFireRes = 75 + tm.maxFireRes + (tm.thaumaturgicalInfusion ? Math.floor(gemEval.supportColorCounts.red / 3) : 0);
    const maxColdRes = 75 + tm.maxColdRes + (tm.thaumaturgicalInfusion ? Math.floor(gemEval.supportColorCounts.blue / 3) : 0);
    const maxLightningRes = 75 + tm.maxLightningRes + (tm.thaumaturgicalInfusion ? Math.floor(gemEval.supportColorCounts.green / 3) : 0);
    const maxChaosRes = 75;

    const rawFireRes = tm.fireRes + im.fireRes;
    const rawColdRes = tm.coldRes + im.coldRes;
    const rawLightRes = tm.lightningRes + im.lightningRes;
    const rawChaosRes = tm.chaosInoculation ? 100 : tm.chaosRes + im.chaosRes;

    const effFireRes = Math.min(maxFireRes, rawFireRes);
    const effColdRes = Math.min(maxColdRes, rawColdRes);
    const effLightRes = Math.min(maxLightningRes, rawLightRes);
    const effChaosRes = tm.chaosInoculation ? 100 : Math.min(maxChaosRes, rawChaosRes);

    const avgEleMult =
      ((1 - effFireRes / 100) + (1 - effColdRes / 100) + (1 - effLightRes / 100)) / 3;
    const ehp = Math.round((maxLife + maxEs) / Math.max(0.15, avgEleMult));

    // Active Weapons for DPS (main + offhand if offhand is a weapon)
    const mainWepSlot = setMode === "set2" ? "weapon2_main" : "weapon1_main";
    const offWepSlot = setMode === "set2" ? "weapon2_off" : "weapon1_off";
    const mainWep = itemCol.resolvedSlots[mainWepSlot];
    const offWepRaw = itemCol.resolvedSlots[offWepSlot];
    const offWep = offWepRaw && offWepRaw.baseDef && offWepRaw.baseDef.slotGroup === "weapon" && offWepRaw.weaponCalc ? offWepRaw : null;
    const defaultWepCalc = {
      physMin: 12,
      physMax: 24,
      fireMin: 0,
      fireMax: 0,
      coldMin: 0,
      coldMax: 0,
      lightMin: 0,
      lightMax: 0,
      chaosMin: 0,
      chaosMax: 0,
      aps: 1.2,
      critChance: 5.0,
    };

    const pickWeaponCalc = (sk) => {
      const req = Array.isArray(sk && sk.weaponReq) ? sk.weaponReq : [];
      const hasMainCalc = Boolean(mainWep && mainWep.weaponCalc);
      const hasOffCalc = Boolean(offWep && offWep.weaponCalc);
      const mainMatches = hasMainCalc && (req.length === 0 || req.includes(mainWep.category));
      const offMatches = hasOffCalc && (req.length === 0 || req.includes(offWep.category));

      if (mainMatches && offMatches) {
        const a = mainWep.weaponCalc;
        const b = offWep.weaponCalc;
        return {
          physMin: (a.physMin + b.physMin) / 2,
          physMax: (a.physMax + b.physMax) / 2,
          fireMin: (a.fireMin + b.fireMin) / 2,
          fireMax: (a.fireMax + b.fireMax) / 2,
          coldMin: (a.coldMin + b.coldMin) / 2,
          coldMax: (a.coldMax + b.coldMax) / 2,
          lightMin: (a.lightMin + b.lightMin) / 2,
          lightMax: (a.lightMax + b.lightMax) / 2,
          chaosMin: (a.chaosMin + b.chaosMin) / 2,
          chaosMax: (a.chaosMax + b.chaosMax) / 2,
          aps: (a.aps + b.aps) / 2,
          critChance: (a.critChance + b.critChance) / 2,
        };
      }
      if (offMatches && !mainMatches) return offWep.weaponCalc;
      if (hasMainCalc) return mainWep.weaponCalc;
      if (hasOffCalc) return offWep.weaponCalc;
      return defaultWepCalc;
    };

    // Skill DPS calculations
    const skillsDps = [];
    const fasterPoisonTotal = tm.poisonFasterPct + tm.damagingAilmentsFasterPct + im.poisonFasterPct;
    const poisonMagTotal = tm.poisonMagPct + tm.damagingAilmentMagPct + tm.ailmentMagPct + im.poisonMagPct;

    for (const gEval of gemEval.groups) {
      const sk = gEval.skillDef;
      if (!sk || (!sk.attackData && !sk.spellData)) {
        skillsDps.push({
          uid: gEval.group.uid,
          name: gEval.displayName,
          spiritCost: gEval.spiritCost,
          isBuff: true,
          hitDps: 0,
          poisonDps: 0,
          necroticTotalDps: 0,
          totalDps: 0,
        });
        continue;
      }

      const tags = (sk.tags || []).map((t) => t.toLowerCase());
      const isAttack = tags.includes("attack");
      const isMelee = tags.includes("melee");
      const isProj = tags.includes("projectile");
      const isSpell = tags.includes("spell");
      const isPoisonSkill = tags.includes("poison") || (sk.attackData && sk.attackData.poisonChance > 0);

      let basePhys = 0;
      let baseFire = 0;
      let baseCold = 0;
      let baseLight = 0;
      let baseChaos = 0;
      let baseRate = 1.2;
      let baseCrit = 7.0;

      if (isAttack && sk.attackData) {
        const wepCalc = pickWeaponCalc(sk);
        const tRatio = Math.max(0, Math.min(1, (gEval.effectiveLevel - 1) / 19));
        const pct =
          sk.attackData.attackDamagePctAt1 +
          (sk.attackData.attackDamagePctAt20 - sk.attackData.attackDamagePctAt1) * tRatio;
        const scale = pct / 100;

        basePhys = ((wepCalc.physMin + wepCalc.physMax) / 2 + (im.flatPhysToAtk[0] + im.flatPhysToAtk[1]) / 2) * scale;
        baseFire = ((wepCalc.fireMin + wepCalc.fireMax) / 2) * scale;
        baseCold = ((wepCalc.coldMin + wepCalc.coldMax) / 2) * scale;
        baseLight = ((wepCalc.lightMin + wepCalc.lightMax) / 2) * scale;
        baseChaos = ((wepCalc.chaosMin + wepCalc.chaosMax) / 2 + (im.flatChaosToAtk[0] + im.flatChaosToAtk[1]) / 2) * scale;

        const conv = sk.attackData.conversion || {};
        const convChaos = basePhys * ((conv.physToChaos || 0) / 100);
        const convFire = basePhys * ((conv.physToFire || 0) / 100);
        const convCold = basePhys * ((conv.physToCold || 0) / 100);
        const convLight = basePhys * ((conv.physToLightning || 0) / 100);
        const totalConvPct = Math.min(100, (conv.physToChaos || 0) + (conv.physToFire || 0) + (conv.physToCold || 0) + (conv.physToLightning || 0));
        basePhys = basePhys * (1 - totalConvPct / 100);
        baseChaos += convChaos;
        baseFire += convFire;
        baseCold += convCold;
        baseLight += convLight;

        baseRate = wepCalc.aps * (sk.attackData.apsMultiplier || 1.0);
        baseCrit = wepCalc.critChance;
      } else if (sk.spellData) {
        const tRatio = Math.max(0, (gEval.effectiveLevel - 1) / 19);
        const avgSpell =
          ((sk.spellData.minAt1 + sk.spellData.maxAt1) / 2) +
          (((sk.spellData.minAt20 + sk.spellData.maxAt20) / 2) - ((sk.spellData.minAt1 + sk.spellData.maxAt1) / 2)) *
            Math.pow(tRatio, 1.35);
        if (sk.spellData.dmgType === "fire") baseFire = avgSpell;
        else if (sk.spellData.dmgType === "cold") baseCold = avgSpell;
        else if (sk.spellData.dmgType === "lightning") baseLight = avgSpell;
        else if (sk.spellData.dmgType === "chaos") baseChaos = avgSpell;
        else basePhys = avgSpell;
        baseRate = 1 / (sk.spellData.castTime || 0.7);
        baseCrit = sk.spellData.critChance || 8;
      }

      // Support gem modifiers
      let moreHit = 1.0;
      let moreAll = 1.0;
      let moreEle = 1.0;
      let morePhys = 1.0;
      let moreSpeed = 1.0;
      let morePoisonMag = 1.0;
      let extraChaosFromSup = 0;
      let extraLightFromSup = 0;
      let extraFireFromSup = 0;
      let extraColdFromSup = 0;
      let supAilmentDurPct = 0;
      let supCritChanceMult = 1.0;
      let supCritBonus = 0;
      let supExtraPoisons = 0;
      let gemlingRedDmg = 0;
      let gemlingGreenSpd = 0;
      let gemlingBlueCrit = 0;

      for (const supDef of gEval.enabledSupports) {
        if (tm.integratedEfficiency) {
          if (supDef.color === "red") gemlingRedDmg += 20;
          if (supDef.color === "green") gemlingGreenSpd += 6;
          if (supDef.color === "blue") gemlingBlueCrit += 20;
        }
        for (const mod of supDef.modifiers || []) {
          if (mod.type === "more_damage") moreAll *= 1 + mod.value / 100;
          else if (mod.type === "more_ele_damage") moreEle *= 1 + mod.value / 100;
          else if (mod.type === "more_phys_damage") morePhys *= 1 + mod.value / 100;
          else if (mod.type === "more_hit_damage") moreHit *= 1 + mod.value / 100;
          else if (mod.type === "more_poison_mag") morePoisonMag *= 1 + mod.value / 100;
          else if (mod.type === "more_attack_speed" && isAttack) moreSpeed *= 1 + mod.value / 100;
          else if (mod.type === "more_cast_speed" && isSpell) moreSpeed *= 1 + mod.value / 100;
          else if (mod.type === "ailment_duration_pct") supAilmentDurPct += mod.value;
          else if (mod.type === "extra_chaos_pct") extraChaosFromSup += mod.value;
          else if (mod.type === "extra_lightning_pct") extraLightFromSup += mod.value;
          else if (mod.type === "extra_fire_pct") extraFireFromSup += mod.value;
          else if (mod.type === "extra_cold_pct") extraColdFromSup += mod.value;
          else if (mod.type === "more_crit_chance") supCritChanceMult *= Math.max(0, 1 + mod.value / 100);
          else if (mod.type === "crit_dmg_bonus") supCritBonus += mod.value;
          else if (mod.type === "extra_poison_stacks") supExtraPoisons += mod.value;
        }
      }

      // Extra Chaos / Elemental before Avatar of Fire
      const preExtraTotal = basePhys + baseFire + baseCold + baseLight + baseChaos;
      baseChaos += preExtraTotal * ((tm.extraChaosPct + im.extraChaosPct + extraChaosFromSup) / 100);
      baseLight += preExtraTotal * (extraLightFromSup / 100);
      baseFire += preExtraTotal * (extraFireFromSup / 100);
      baseCold += preExtraTotal * (extraColdFromSup / 100);

      if (tm.avatarOfFire) {
        const nonFire = basePhys + baseCold + baseLight + baseChaos;
        baseFire += nonFire * 0.75;
        basePhys = 0;
        baseCold = 0;
        baseLight = 0;
        baseChaos = 0;
      }

      const incGeneric =
        (isAttack ? tm.attackDmgPct + im.atkDmgPct : 0) +
        (isSpell ? tm.spellDmgPct + im.spellDmgPct : 0) +
        (isMelee ? tm.meleeDmgPct : 0) +
        (isProj ? tm.projDmgPct : 0) +
        (combatCfg.enemyPoisoned || (combatCfg.enemyAilmentCount || 0) > 0 ? tm.ailmentHitDmgPct : 0) +
        gemlingRedDmg;

      const bossMore = combatCfg.enemyType === "boss" || combatCfg.enemyType === "rare" ? tm.moreRareUniqueDmg : 1.0;

      const scaledPhys = basePhys * (1 + (incGeneric + tm.physDmgPct) / 100) * moreAll * morePhys * bossMore;
      const scaledFire = baseFire * (1 + (incGeneric + tm.eleDmgPct + tm.fireDmgPct + (isAttack ? im.wedPct : 0)) / 100) * moreAll * moreEle * bossMore;
      const scaledCold = baseCold * (1 + (incGeneric + tm.eleDmgPct + tm.coldDmgPct + (isAttack ? im.wedPct : 0)) / 100) * moreAll * moreEle * bossMore;
      const scaledLight = baseLight * (1 + (incGeneric + tm.eleDmgPct + tm.lightDmgPct + (isAttack ? im.wedPct : 0)) / 100) * moreAll * moreEle * bossMore;
      const scaledChaos = baseChaos * (1 + (incGeneric + tm.chaosDmgPct + im.chaosDmgPct) / 100) * moreAll * bossMore;

      const preHitTotal = scaledPhys + scaledFire + scaledCold + scaledLight + scaledChaos;

      // Speed
      const qualAtkSpd = sk.id === "viper_strike" ? gEval.effectiveQuality * 0.5 : 0;
      const incSpeed =
        tm.skillSpeedPct +
        gemlingGreenSpd +
        (isAttack ? tm.attackSpeedPct + im.atkSpdPct + qualAtkSpd : tm.castSpeedPct + im.castSpdPct);
      const effectiveAps = Math.max(0.2, baseRate * (1 + incSpeed / 100) * moreSpeed);

      // Crit (PoE 2 base crit damage bonus is +100% -> 2.0x total crit hit)
      const effCritChance = tm.resoluteTechnique
        ? 0
        : Math.min(100, Math.max(0, baseCrit * (1 + (tm.critChancePct + gemlingBlueCrit) / 100) * supCritChanceMult));
      const critBonusPct = 100 + tm.critDmgBonus + im.critDmgBonus + supCritBonus;
      const critMult = 1 + (effCritChance / 100) * (critBonusPct / 100);

      // Enemy mitigation (Wither gives +5% Chaos Damage Taken per stack)
      const witherMult = 1 + Math.min(15, Number(combatCfg.witherStacks) || 0) * 0.05;
      const avgHit =
        ((scaledPhys + scaledFire + scaledCold + scaledLight) + scaledChaos * witherMult) *
        moreHit *
        critMult;
      const hitDps = Math.round(avgHit * effectiveAps);

      // Poison & Necrotic Poison calculation (PoE 2 rules)
      let normalPoisonDps = 0;
      let poisonDuration = 2.0;
      let necroticStackDps = 0;
      let necroticTotalDps = 0;
      let necroticStacksUsed = 0;

      if (isPoisonSkill) {
        const poisonContrib = im.allDmgContributesPoison
          ? preHitTotal
          : scaledPhys + scaledChaos;
        const skillPoisonMore =
          sk.attackData && sk.attackData.poisonMoreMagnitude
            ? 1 + sk.attackData.poisonMoreMagnitude / 100
            : 1.0;
        const qualPoisonMag = sk.id === "pestilent_volley" ? gEval.effectiveQuality : 0;

        const basePoisonPerSec = poisonContrib * 0.2;
        const magMult = (1 + (poisonMagTotal + qualPoisonMag) / 100) * morePoisonMag * skillPoisonMore;
        const fasterMult = 1 + fasterPoisonTotal / 100;

        const singlePoisonDps = basePoisonPerSec * magMult * fasterMult * witherMult;

        const durMult = Math.max(0.2, 1 + (tm.ailmentDurationPct + supAilmentDurPct) / 100);
        poisonDuration = Number(((2.0 * durMult) / fasterMult).toFixed(2));

        const maxNormalStacks = tm.lethalVenom ? 1 : 1 + tm.extraPoisonStacks + im.extraPoisonStacks + supExtraPoisons;
        normalPoisonDps = Math.round(singlePoisonDps * maxNormalStacks);

        if (tm.lethalVenom) {
          necroticStackDps = Math.round(singlePoisonDps);
          // Theoretical steady-state stacks vs configured stacks (cap reasonable display)
          const autoSteadyStacks = Math.min(40, Math.max(1, Math.round((16 / Math.max(0.2, poisonDuration)) * 0.5)));
          necroticStacksUsed = Number(combatCfg.necroticStacks) > 0 ? Number(combatCfg.necroticStacks) : autoSteadyStacks;
          necroticTotalDps = Math.round(necroticStackDps * necroticStacksUsed);
        }
      }

      const totalDps = hitDps + normalPoisonDps + necroticTotalDps;
      skillsDps.push({
        uid: gEval.group.uid,
        skillId: sk.id,
        name: gEval.displayName,
        spiritCost: gEval.spiritCost,
        isBuff: false,
        effectiveLevel: gEval.effectiveLevel,
        effectiveAps: Number(effectiveAps.toFixed(2)),
        effCritChance: Number(effCritChance.toFixed(1)),
        critBonusPct: Math.round(critBonusPct),
        avgHit: Math.round(avgHit),
        hitDps,
        normalPoisonDps,
        poisonDuration,
        fasterPoisonTotal,
        poisonMagTotal,
        necroticStackDps,
        necroticStacksUsed,
        necroticTotalDps,
        totalDps,
        activeInSet: gEval.activeInSet,
      });
    }

    const mainIdx = Math.min(skillsDps.length - 1, Math.max(0, Number(stage.gems && stage.gems.mainSkillIdx) || 0));
    const mainSkillDps = skillsDps[mainIdx] || skillsDps[0] || { totalDps: 0, hitDps: 0, name: "—" };

    return {
      setMode,
      attributes: {
        totalStr,
        totalDex,
        totalInt,
        inherentLife,
        inherentAccuracy,
        inherentMana,
        treeStr: ta.totalStr,
        treeDex: ta.totalDex,
        treeInt: ta.totalInt,
      },
      spirit: {
        max: maxSpirit,
        reservedSet1: gemEval.spiritReservedSet1,
        reservedSet2: gemEval.spiritReservedSet2,
        reservedActive: gemEval.spiritReservedActive,
        remainingActive: maxSpirit - gemEval.spiritReservedActive,
      },
      defences: {
        maxLife,
        maxMana,
        maxEs,
        armour,
        evasion,
        block: im.localBlock,
        moveSpeedPct: tm.moveSpeedPct + im.moveSpeedPct,
        ehp,
        resistances: {
          fire: effFireRes,
          cold: effColdRes,
          lightning: effLightRes,
          chaos: effChaosRes,
          rawFire: rawFireRes,
          rawCold: rawColdRes,
          rawLight: rawLightRes,
          rawChaos: rawChaosRes,
          maxFire: maxFireRes,
          maxCold: maxColdRes,
          maxLight: maxLightningRes,
          maxChaos: maxChaosRes,
        },
      },
      mechanics: tm,
      itemModifiersSummary: im,
      gemEval,
      itemCol,
      skillsDps,
      mainSkillDps,
      treeAgg,
    };
  }

  function calculateStageWithRules(treeEngine, stage, catalog, combatCfg = {}, setMode = "set1") {
    // First pass: full stats including all items
    const fullCalc = calculateStage(treeEngine, stage, catalog, combatCfg, setMode);
    if (combatCfg.includeUnmetItems !== false) {
      return fullCalc;
    }

    // Second pass: if user toggled off unmet items, skip slots that fail level/attr requirements
    const skip = new Set();
    const a = fullCalc.attributes;
    const lvl = Number(stage.l) || 100;
    const redPct = fullCalc.mechanics.reducedAttrReqPct + fullCalc.itemModifiersSummary.reducedAttrReqPct;
    const attrMult = Math.max(0.1, 1 - redPct / 100);

    for (const [slotId, res] of Object.entries(fullCalc.itemCol.resolvedSlots)) {
      if (!res) continue;
      const wepMult = fullCalc.mechanics.giantsBlood && res.isMartialWeapon ? 3 : 1;
      const rStr = Math.ceil(res.reqStr * attrMult * wepMult);
      const rDex = Math.ceil(res.reqDex * attrMult * wepMult);
      const rInt = Math.ceil(res.reqInt * attrMult * wepMult);
      if (lvl < res.reqLevel || a.totalStr < rStr || a.totalDex < rDex || a.totalInt < rInt) {
        skip.add(slotId);
      }
    }
    if (skip.size === 0) return fullCalc;
    return calculateStage(treeEngine, stage, catalog, combatCfg, setMode, skip);
  }

  const api = { parseTreeMechanics, calculateStage, calculateStageWithRules };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2CalcEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
