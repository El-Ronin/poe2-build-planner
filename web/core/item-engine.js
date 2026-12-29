(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;

  const SLOT_META = [
    { id: "weapon1_main", labelEs: "Arma Principal (Set I)", labelEn: "Main Hand (Set I)", group: "set1" },
    { id: "weapon1_off", labelEs: "Mano Secundaria (Set I)", labelEn: "Off Hand (Set I)", group: "set1" },
    { id: "weapon2_main", labelEs: "Arma Principal (Set II)", labelEn: "Main Hand (Set II)", group: "set2" },
    { id: "weapon2_off", labelEs: "Mano Secundaria (Set II)", labelEn: "Off Hand (Set II)", group: "set2" },
    { id: "helmet", labelEs: "Casco", labelEn: "Helmet", group: "armour" },
    { id: "body", labelEs: "Pechera", labelEn: "Body Armour", group: "armour" },
    { id: "gloves", labelEs: "Guantes", labelEn: "Gloves", group: "armour" },
    { id: "boots", labelEs: "Botas", labelEn: "Boots", group: "armour" },
    { id: "amulet", labelEs: "Amuleto", labelEn: "Amulet", group: "jewellery" },
    { id: "ring1", labelEs: "Anillo Izquierdo", labelEn: "Left Ring", group: "jewellery" },
    { id: "ring2", labelEs: "Anillo Derecho", labelEn: "Right Ring", group: "jewellery" },
    { id: "ring3", labelEs: "3.er Anillo (Ritualist)", labelEn: "3rd Ring (Ritualist)", group: "jewellery" },
    { id: "belt", labelEs: "Cinturón", labelEn: "Belt", group: "jewellery" },
    { id: "life_flask", labelEs: "Frasco de Vida", labelEn: "Life Flask", group: "flasks" },
    { id: "mana_flask", labelEs: "Frasco de Maná", labelEn: "Mana Flask", group: "flasks" },
    { id: "charm1", labelEs: "Talismán 1", labelEn: "Charm 1", group: "flasks" },
    { id: "charm2", labelEs: "Talismán 2", labelEn: "Charm 2", group: "flasks" },
    { id: "charm3", labelEs: "Talismán 3", labelEn: "Charm 3", group: "flasks" },
  ];

  const SLOT_META_BY_ID = new Map(SLOT_META.map((s) => [s.id, s]));

  function isSlotActiveForSet(slotId, setMode = "set1") {
    if (slotId.startsWith("weapon1_")) return setMode === "set1";
    if (slotId.startsWith("weapon2_")) return setMode === "set2";
    return true;
  }

  const UNIQUE_STAT_FALLBACK_LABELS = {
    atk_dmg_pct: { nameEs: "% Daño de Ataque Aumentado", nameEn: "% increased Attack Damage" },
    evasion_pct: { nameEs: "% Evasión Aumentada", nameEn: "% increased Evasion Rating" },
    es_pct: { nameEs: "% Escudo de Energía Máximo", nameEn: "% increased Maximum Energy Shield" },
    max_life_pct: { nameEs: "% Vida Máxima Aumentada", nameEn: "% increased Maximum Life" },
    poison_chance: { nameEs: "% Probabilidad de Envenenar al Golpear", nameEn: "% Chance to Poison on Hit" },
    extra_skill_slot: { nameEs: "+ Ranura(s) de Gema de Habilidad", nameEn: "+ to Skill Slots" },
    flask_rec: { nameEs: "% Recuperación de Frasco Aumentada", nameEn: "% increased Amount Recovered" },
    charm_dur: { nameEs: "% Duración de Talismán", nameEn: "% increased Charm Duration" },
    imp_crit_chance: { nameEs: "+% Prob. Crítico Local", nameEn: "% increased Critical Hit Chance" },
    imp_crit_dmg: { nameEs: "+% Bono de Daño Crítico", nameEn: "+% to Critical Damage Bonus" },
    imp_spirit: { nameEs: "+ Espíritu", nameEn: "+ to Spirit" },
    life_on_hit: { nameEs: "+ Vida por Golpe", nameEn: "Gain Life per Enemy Hit" },
    extra_arrow: { nameEs: "Flecha(s) Adicional(es)", nameEn: "Additional Arrow(s)" },
    pierce_count: { nameEs: "Los proyectiles perforan objetivo(s)", nameEn: "Projectiles Pierce additional Target(s)" },
    life_regen: { nameEs: "Regenera Vida/s", nameEn: "Regenerate Life per second" },
    mana_regen_pct: { nameEs: "% Regeneración de Maná", nameEn: "% increased Mana Regeneration Rate" },
    flat_es: { nameEs: "+ Escudo de Energía Máximo", nameEn: "+ to maximum Energy Shield" },
    rarity_pct: { nameEs: "% Rareza de Ítems encontrados", nameEn: "% increased Rarity of Items found" },
    accuracy_flat: { nameEs: "+ Precisión", nameEn: "+ to Accuracy Rating" },
    max_quality: { nameEs: "Calidad máxima (%)", nameEn: "Maximum Quality (%)" },
    life_flask_rec: { nameEs: "% Recuperación de Frascos de Vida", nameEn: "% increased Life Flask Recovery" },
    mana_flask_rec: { nameEs: "% Recuperación de Frascos de Maná", nameEn: "% increased Mana Flask Recovery" },
  };

  function describeModParts(mod, catalog, langMode = "dual") {
    if (!mod) return { fullText: "", nameOnly: "", valStr: "" };
    if (mod.textEs || mod.textEn) {
      const fullText = langMode === "en" ? mod.textEn || mod.textEs : mod.textEs || mod.textEn;
      return { fullText, nameOnly: fullText, valStr: "" };
    }
    const af = (catalog && catalog.getAffix(mod.statId)) || UNIQUE_STAT_FALLBACK_LABELS[mod.statId] || null;
    const nameOnly = af ? i18n.formatName(af, langMode) : mod.statId || "";
    const valStr = Array.isArray(mod.val)
      ? `${mod.val[0]}–${mod.val[1]}`
      : mod.val !== undefined && mod.val !== null
      ? String(mod.val)
      : "";
    const fullText = valStr !== "" ? `${nameOnly}: ${valStr}` : nameOnly;
    return { fullText, nameOnly, valStr };
  }

  function formatModText(mod, catalog, langMode = "dual") {
    return describeModParts(mod, catalog, langMode).fullText;
  }

  function getUniqueFixedPriorities(slotData, catalog, langMode = "dual") {
    const res = resolveSpecificItem(slotData, catalog);
    if (!res || !res.uniqueDef) return [];

    const entries = [];
    const seenImplicits = new Set();
    if (res.baseDef && res.baseDef.implicit) {
      const key = `${res.baseDef.implicit.statId || ""}|${JSON.stringify(res.baseDef.implicit.val ?? null)}`;
      seenImplicits.add(key);
      entries.push({ mod: res.baseDef.implicit, source: "implicit" });
    }
    for (const m of (res.spec && res.spec.implicits) || []) {
      if (!m) continue;
      const key = `${m.statId || ""}|${JSON.stringify(m.val ?? null)}`;
      if (seenImplicits.has(key)) continue;
      seenImplicits.add(key);
      entries.push({ mod: m, source: "implicit" });
    }
    for (const m of res.uniqueDef.mods || []) {
      if (!m) continue;
      entries.push({ mod: m, source: "unique" });
    }

    let explicitIdx = 0;
    return entries.map((item, idx) => {
      const parts = describeModParts(item.mod, catalog, langMode);
      const isImp = item.source === "implicit";
      if (!isImp) explicitIdx += 1;
      return {
        rank: idx + 1,
        badge: isImp ? "IMP" : `#${explicitIdx}`,
        source: item.source,
        statId: item.mod.statId || null,
        label: parts.fullText,
        nameOnly: parts.nameOnly,
        valStr: parts.valStr,
        estVal: null,
        note: item.source,
        fromUnique: true,
      };
    });
  }

  function syncSlotPrioritiesForUnique(slotData, catalog, langMode = "dual") {
    if (!slotData || typeof slotData !== "object") return [];
    const spec = slotData.specific || {};
    const isUniqueGenerated = (p) => Boolean(p && (p.fromUnique || p.note === "unique" || p.note === "implicit"));

    if (spec.rarity === "unique") {
      if (
        Array.isArray(slotData.priorities) &&
        slotData.priorities.length > 0 &&
        !slotData.priorities.every(isUniqueGenerated)
      ) {
        slotData._savedPriorities = slotData.priorities.map((p) => Object.assign({}, p));
      }
      const fixed = getUniqueFixedPriorities(slotData, catalog, langMode);
      slotData.priorities = fixed.map((f) => ({
        rank: f.rank,
        statId: f.statId,
        label: f.label,
        estVal: null,
        note: f.source,
        fromUnique: true,
      }));
      return slotData.priorities;
    }

    if (Array.isArray(slotData._savedPriorities)) {
      slotData.priorities = slotData._savedPriorities;
      delete slotData._savedPriorities;
    } else if (Array.isArray(slotData.priorities) && slotData.priorities.some(isUniqueGenerated)) {
      slotData.priorities = slotData.priorities
        .filter((p) => !isUniqueGenerated(p))
        .map((p, idx) => Object.assign({}, p, { rank: idx + 1 }));
    }
    return slotData.priorities || [];
  }

  function resolveSpecificItem(slotData, catalog) {
    const spec = slotData && slotData.specific;
    if (!spec) return null;

    const isUnique = spec.rarity === "unique";
    const isNormal = spec.rarity === "normal";

    let uniqueDef = null;
    let baseDef = null;

    if (isUnique) {
      uniqueDef = spec.uniqueId ? catalog.getUniqueItem(spec.uniqueId) : null;
      if (!uniqueDef) return null;
      baseDef = uniqueDef.baseId ? catalog.getBaseItem(uniqueDef.baseId) : null;
    } else {
      baseDef = spec.baseId ? catalog.getBaseItem(spec.baseId) : null;
      if (!baseDef) return null;
    }

    const category = (uniqueDef && uniqueDef.category) || (baseDef && baseDef.category) || "unknown";
    const reqLevel = (uniqueDef && uniqueDef.reqLevel) || (baseDef && baseDef.reqLevel) || 1;
    const reqStr = (uniqueDef && uniqueDef.reqStr) ?? (baseDef && baseDef.reqStr) ?? 0;
    const reqDex = (uniqueDef && uniqueDef.reqDex) ?? (baseDef && baseDef.reqDex) ?? 0;
    const reqInt = (uniqueDef && uniqueDef.reqInt) ?? (baseDef && baseDef.reqInt) ?? 0;

    const allMods = [];
    if (baseDef && baseDef.implicit) {
      allMods.push(Object.assign({ source: "implicit" }, baseDef.implicit));
    }
    for (const m of spec.implicits || []) allMods.push(Object.assign({ source: "implicit" }, m));
    if (uniqueDef && Array.isArray(uniqueDef.mods)) {
      for (const m of uniqueDef.mods) allMods.push(Object.assign({ source: "unique" }, m));
    }
    if (!isUnique && !isNormal) {
      for (const m of spec.prefixes || []) allMods.push(Object.assign({ source: "prefix" }, m));
      for (const m of spec.suffixes || []) allMods.push(Object.assign({ source: "suffix" }, m));
    }

    const isWeapon = Boolean(baseDef && baseDef.slotGroup === "weapon");
    const runeMods = [];
    for (const rid of spec.runes || []) {
      const r = catalog.getRune(rid);
      if (!r) continue;
      runeMods.push({
        source: "rune",
        statId: isWeapon ? r.weaponStatId : r.armourStatId,
        val: isWeapon ? r.weaponVal : r.armourVal,
        runeDef: r,
      });
    }

    const combinedMods = [...allMods, ...runeMods];

    // Compute local weapon stats
    let weaponCalc = null;
    if (baseDef && baseDef.weaponStats) {
      let localPhysPct = 0;
      let flatPhys = [0, 0];
      let flatFire = [0, 0];
      let flatCold = [0, 0];
      let flatLight = [0, 0];
      let flatChaos = [0, 0];
      let localApsPct = 0;
      let localCritInc = 0;
      let localCritFlat = 0;

      for (const m of combinedMods) {
        const sid = m.statId;
        const v = m.val;
        if (sid === "local_phys_pct") localPhysPct += Number(v) || 0;
        else if (sid === "local_flat_phys" && Array.isArray(v)) {
          flatPhys[0] += Number(v[0]) || 0;
          flatPhys[1] += Number(v[1]) || 0;
        } else if (sid === "local_flat_fire" && Array.isArray(v)) {
          flatFire[0] += Number(v[0]) || 0;
          flatFire[1] += Number(v[1]) || 0;
        } else if (sid === "local_flat_cold" && Array.isArray(v)) {
          flatCold[0] += Number(v[0]) || 0;
          flatCold[1] += Number(v[1]) || 0;
        } else if (sid === "local_flat_lightning" && Array.isArray(v)) {
          flatLight[0] += Number(v[0]) || 0;
          flatLight[1] += Number(v[1]) || 0;
        } else if (sid === "local_flat_chaos" && Array.isArray(v)) {
          flatChaos[0] += Number(v[0]) || 0;
          flatChaos[1] += Number(v[1]) || 0;
        } else if (sid === "local_aps_pct") localApsPct += Number(v) || 0;
        else if (sid === "imp_crit_chance") localCritInc += Number(v) || 0;
        else if (sid === "local_crit_chance") localCritFlat += Number(v) || 0;
      }

      const physMin = Math.round((baseDef.weaponStats.physMin + flatPhys[0]) * (1 + localPhysPct / 100));
      const physMax = Math.round((baseDef.weaponStats.physMax + flatPhys[1]) * (1 + localPhysPct / 100));
      const aps = Number((baseDef.weaponStats.aps * (1 + localApsPct / 100)).toFixed(2));
      const critChance = Number(((baseDef.weaponStats.critChance + localCritFlat) * (1 + localCritInc / 100)).toFixed(2));
      const avgHit =
        (physMin + physMax + flatFire[0] + flatFire[1] + flatCold[0] + flatCold[1] + flatLight[0] + flatLight[1] + flatChaos[0] + flatChaos[1]) / 2;

      weaponCalc = {
        physMin,
        physMax,
        fireMin: flatFire[0],
        fireMax: flatFire[1],
        coldMin: flatCold[0],
        coldMax: flatCold[1],
        lightMin: flatLight[0],
        lightMax: flatLight[1],
        chaosMin: flatChaos[0],
        chaosMax: flatChaos[1],
        aps,
        critChance,
        pdps: Math.round(((physMin + physMax) / 2) * aps),
        totalDps: Math.round(avgHit * aps),
      };
    }

    // Compute local armour stats
    let armourCalc = null;
    if (baseDef && baseDef.armourStats) {
      let localDefPct = 0;
      let flatArm = 0;
      let flatEv = 0;
      let flatEs = 0;
      let spiritBase = Number(baseDef.armourStats.spirit) || 0;

      for (const m of combinedMods) {
        const sid = m.statId;
        const v = Number(m.val) || 0;
        if (sid === "local_def_pct") localDefPct += v;
        else if (sid === "local_flat_armour") flatArm += v;
        else if (sid === "local_flat_evasion") flatEv += v;
        else if (sid === "local_flat_es") flatEs += v;
      }

      armourCalc = {
        armour: Math.round(((baseDef.armourStats.armour || 0) + flatArm) * (1 + localDefPct / 100)),
        evasion: Math.round(((baseDef.armourStats.evasion || 0) + flatEv) * (1 + localDefPct / 100)),
        es: Math.round(((baseDef.armourStats.es || 0) + flatEs) * (1 + localDefPct / 100)),
        block: baseDef.armourStats.block || 0,
        spirit: spiritBase,
      };
    }

    // Global modifiers (everything not purely local weapon/armour scaling)
    const globalMods = [];
    for (const m of combinedMods) {
      const af = catalog.getAffix(m.statId);
      if (af && af.isLocal) continue;
      if (m.statId === "imp_crit_chance" || m.statId === "local_def_pct" || m.statId === "local_phys_pct") continue;
      globalMods.push(m);
    }

    return {
      spec,
      baseDef,
      uniqueDef,
      category,
      handedness: baseDef ? baseDef.handedness : null,
      isMartialWeapon: Boolean(baseDef && baseDef.isMartialWeapon),
      maxRuneSockets: baseDef ? baseDef.maxRuneSockets || 0 : 0,
      baseCharmSlots: (uniqueDef && uniqueDef.baseCharmSlots) ?? (baseDef && baseDef.baseCharmSlots) ?? 0,
      reqLevel,
      reqStr,
      reqDex,
      reqInt,
      weaponCalc,
      armourCalc,
      globalMods,
      combinedMods,
    };
  }

  function collectActiveItemModifiers(stage, catalog, setMode = "set1", options = {}) {
    const slots = (stage && stage.items && stage.items.slots) || {};
    const skipSlotIds = options.skipSlotIds || new Set();
    const jewelryBonusMult = options.jewelryBonusMult || 1.0; // Mystic Attunement (+25%)
    const ringBonusMult = options.ringBonusMult || 1.0; // Ingenuity belt

    const resolvedSlots = {};
    const modifiers = [];

    for (const meta of SLOT_META) {
      const slotData = slots[meta.id];
      if (!slotData) continue;
      const resolved = resolveSpecificItem(slotData, catalog);
      resolvedSlots[meta.id] = resolved;

      if (!isSlotActiveForSet(meta.id, setMode)) continue;
      if (skipSlotIds.has(meta.id)) continue;

      const isRing = meta.id.startsWith("ring");
      const isAmulet = meta.id === "amulet";
      const mult = (isRing || isAmulet ? jewelryBonusMult : 1.0) * (isRing ? ringBonusMult : 1.0);

      if (resolved) {
        if (resolved.armourCalc && resolved.armourCalc.spirit && !resolved.globalMods.some((x) => x.statId === "imp_spirit")) {
          modifiers.push({ slotId: meta.id, statId: "flat_spirit", val: resolved.armourCalc.spirit });
        }
        for (const m of resolved.globalMods) {
          const statId = m.statId === "imp_spirit" ? "flat_spirit" : m.statId;
          if (!statId) continue;
          const scaledVal = Array.isArray(m.val)
            ? [m.val[0] * mult, m.val[1] * mult]
            : typeof m.val === "number"
            ? m.val * mult
            : m.val;
          modifiers.push({ slotId: meta.id, statId, val: scaledVal });
        }
      } else if (Array.isArray(slotData.priorities) && !(slotData.specific && slotData.specific.rarity === "unique")) {
        // Priority mode estimated numeric contributions
        for (const p of slotData.priorities) {
          if (p.statId && p.estVal !== null && p.estVal !== undefined && p.estVal !== "") {
            const num = Number(p.estVal);
            if (!Number.isNaN(num) && num !== 0) {
              modifiers.push({ slotId: meta.id, statId: p.statId, val: num * mult, fromPriority: true });
            }
          }
        }
      }
    }

    // Tree Jewels
    const jewels = (stage && stage.items && stage.items.jewels) || [];
    for (let i = 0; i < jewels.length; i++) {
      if (skipSlotIds.has(`jewel_${i}`)) continue;
      const j = jewels[i];
      for (const m of j.mods || []) {
        if (m && m.statId) {
          modifiers.push({ slotId: `jewel_${i}`, statId: m.statId, val: m.val });
        }
      }
    }

    return { resolvedSlots, modifiers };
  }

  const api = {
    SLOT_META,
    SLOT_META_BY_ID,
    isSlotActiveForSet,
    describeModParts,
    formatModText,
    getUniqueFixedPriorities,
    syncSlotPrioritiesForUnique,
    resolveSpecificItem,
    collectActiveItemModifiers,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2ItemEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
