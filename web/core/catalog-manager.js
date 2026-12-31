(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;

  function isUncutPlaceholder(item) {
    const en = String((item && (item.nameEn || item.name)) || "");
    const es = String((item && item.nameEs) || "");
    return /^uncut\s+(spirit|skill|support)\s+gem/i.test(en) || /^gema\s+de\s+.*\s+sin\s+tallar/i.test(es);
  }

  function inferBaseMetaFromName(nameEn, rawCategory) {
    const n = String(nameEn || "").toLowerCase();
    const rc = String(rawCategory || "").toLowerCase();

    // Flasks & Charms first (avoid substring collisions with gem/ring names)
    if (n.includes("life flask") || rc === "life_flask") return { category: "life_flask", slotGroup: "life_flask", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("mana flask") || rc === "mana_flask") return { category: "mana_flask", slotGroup: "mana_flask", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("charm") || rc === "charm") return { category: "charm", slotGroup: "charm", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };

    // Jewellery
    if (n.includes("amulet") || rc === "amulet") return { category: "amulet", slotGroup: "amulet", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("ring") || rc === "ring") return { category: "ring", slotGroup: "ring", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("belt") || n.includes("girdle") || n.includes("sash") || rc === "belt") {
      return { category: "belt", slotGroup: "belt", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    }

    // Off-hands
    if (n.includes("quiver") || rc === "quiver") return { category: "quiver", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("buckler") || rc === "buckler") return { category: "buckler", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 2 };
    if (n.includes("shield") || n.includes("targe") || rc === "shield") return { category: "shield", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 2 };
    if (n.includes("focus") || rc === "focus") return { category: "focus", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 0 };

    // Armour pieces (check before generic "mail" / "plate" / "robe" / "body")
    if (n.includes("boots") || n.includes("greaves") || n.includes("shoes") || n.includes("sandals") || n.includes("sabatons") || n.includes("leggings") || n.includes("slippers") || rc === "boots") {
      return { category: "boots", slotGroup: "boots", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (n.includes("gloves") || n.includes("mitts") || n.includes("gauntlets") || n.includes("wraps") || n.includes("bracers") || n.includes("cuffs") || rc === "gloves") {
      return { category: "gloves", slotGroup: "gloves", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (n.includes("helm") || n.includes("hood") || n.includes("cap") || n.includes("crown") || n.includes("tiara") || n.includes("mask") || n.includes("circlet") || n.includes("coif") || n.includes("sallet") || rc === "helmet") {
      return { category: "helmet", slotGroup: "helmet", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }

    // Weapons (check specific & 2H names before generic 1H names)
    if (n.includes("dagger") || n.includes("kris") || n.includes("poignard") || n.includes("shank") || n.includes("dirk") || n.includes("knife") || rc === "dagger") {
      return { category: "dagger", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("claw") || n.includes("nailed fist") || rc === "claw") {
      return { category: "claw", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("spear") || n.includes("lance") || n.includes("glaive") || n.includes("pike") || rc === "spear") {
      return { category: "spear", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("flail") || n.includes("censer") || rc === "flail") {
      return { category: "flail", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("talisman") || rc === "talisman") {
      return { category: "talisman", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("quarterstaff") || rc === "quarterstaff") {
      return { category: "quarterstaff", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("crossbow") || rc === "crossbow") {
      return { category: "crossbow", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("bow") || rc === "bow") {
      return { category: "bow", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (
      rc === "sword_2h" ||
      rc.includes("twosword") ||
      rc.includes("two hand sword") ||
      n.includes("greatsword") ||
      n.includes("bastard sword") ||
      n.includes("highland blade") ||
      n.includes("reaver sword") ||
      n.includes("corroded blade") ||
      n.includes("two hand sword") ||
      n.includes("2h sword")
    ) {
      return { category: "sword_2h", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("sword") || n.includes("blade") || n.includes("sabre") || n.includes("rapier") || n.includes("foil") || rc === "sword_1h" || rc.includes("onesword") || rc.includes("one hand sword")) {
      return { category: "sword_1h", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (
      rc === "axe_2h" ||
      rc.includes("twoaxe") ||
      rc.includes("two hand axe") ||
      n.includes("greataxe") ||
      n.includes("chopper") ||
      n.includes("timber axe") ||
      n.includes("labrys") ||
      n.includes("despot axe") ||
      n.includes("stone axe") ||
      n.includes("two hand axe") ||
      n.includes("2h axe")
    ) {
      return { category: "axe_2h", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("axe") || n.includes("hatchet") || n.includes("tomahawk") || rc === "axe_1h" || rc.includes("oneaxe") || rc.includes("one hand axe")) {
      return { category: "axe_1h", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (
      rc === "mace_2h" ||
      rc.includes("twomace") ||
      rc.includes("two hand mace") ||
      n.includes("greathammer") ||
      n.includes("greatclub") ||
      n.includes("greatmaul") ||
      n.includes("maul") ||
      n.includes("two hand mace") ||
      n.includes("2h mace")
    ) {
      return { category: "mace_2h", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("mace") || n.includes("hammer") || n.includes("club") || n.includes("war pick") || n.includes("sledge") || rc === "mace_1h" || rc.includes("onemace") || rc.includes("one hand mace")) {
      return { category: "mace_1h", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("sceptre") || n.includes("scepter") || rc === "sceptre") {
      return { category: "sceptre", slotGroup: "weapon", handedness: "1h", isMartialWeapon: false, maxRuneSockets: 0 };
    }
    if (n.includes("wand") || rc === "wand") {
      return { category: "wand", slotGroup: "weapon", handedness: "1h", isMartialWeapon: false, maxRuneSockets: 0 };
    }
    if (n.includes("staff") || rc === "staff") {
      return { category: "staff", slotGroup: "weapon", handedness: "2h", isMartialWeapon: false, maxRuneSockets: 0 };
    }

    // Body Armour & Jewels fallback
    if (
      rc === "armour" ||
      rc === "body" ||
      n.includes("armour") ||
      n.includes("robe") ||
      n.includes("jacket") ||
      n.includes("cuirass") ||
      n.includes("coat") ||
      n.includes("vest") ||
      n.includes("mail") ||
      n.includes("mantle") ||
      n.includes("garb") ||
      n.includes("raiment") ||
      n.includes("vestments") ||
      n.includes("plate")
    ) {
      return { category: "body", slotGroup: "body", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (rc === "jewel" || n.includes("jewel") || n.includes("time-lost")) {
      return { category: "jewel", slotGroup: "jewel", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    }
    return { category: rc || "body", slotGroup: rc || "body", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
  }

  function normalizeSkillEntry(raw) {
    const unverified =
      Boolean(raw && raw.unverifiedMeta === true) ||
      Boolean(raw && raw.source === "ggg-trade2" && !raw.attrWeights && !raw.attackData && !raw.spellData);
    const color = raw.color === "red" || raw.color === "blue" ? raw.color : "green";
    const gemColors = Array.isArray(raw.gemColors) && raw.gemColors.length > 0 ? raw.gemColors : [color];
    const normalized = Object.assign(
      {
        kind: raw.spiritCost ? "spirit" : "active",
        color,
        gemColors,
        branchId: raw.branchId || (raw.spiritCost ? "spirit" : "elemental"),
        branchEs: raw.branchEs || "",
        branchEn: raw.branchEn || "",
        damageTypes: Array.isArray(raw.damageTypes) ? raw.damageTypes : [],
        tags: [],
        weaponReq: [],
        spiritCost: 0,
        baseReqLevel: 1,
        attrWeights: unverified ? { str: 0, dex: 0, int: 0 } : { str: 0, dex: 0.5, int: 0.5 },
        buffEffects: [],
        qualityStat: { textEs: "", textEn: "" },
      },
      raw,
      {
        color,
        gemColors,
        baseReqLevel: Number(raw.baseReqLevel) || 1,
        damageTypes: Array.isArray(raw.damageTypes) ? raw.damageTypes : [],
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        weaponReq: Array.isArray(raw.weaponReq) ? raw.weaponReq : [],
        buffEffects: Array.isArray(raw.buffEffects) ? raw.buffEffects : [],
      }
    );
    if (unverified) normalized.unverifiedMeta = true;
    return normalized;
  }

  function normalizeSupportEntry(raw) {
    const unverified =
      Boolean(raw && raw.unverifiedMeta === true) ||
      Boolean(raw && raw.source === "ggg-trade2" && !raw.attrAdded && (!Array.isArray(raw.modifiers) || raw.modifiers.length === 0));
    const color = raw.color === "red" || raw.color === "blue" ? raw.color : "green";
    const gemColors = Array.isArray(raw.gemColors) && raw.gemColors.length > 0 ? raw.gemColors : [color];
    const attrMap = {
      red: { str: 5, dex: 0, int: 0 },
      green: { str: 0, dex: 5, int: 0 },
      blue: { str: 0, dex: 0, int: 5 },
    };
    const branchMap = {
      red: { id: "sup_str", es: "Fuerza", en: "Strength" },
      green: { id: "sup_dex", es: "Destreza", en: "Dexterity" },
      blue: { id: "sup_int", es: "Inteligencia", en: "Intelligence" },
    };
    const br = branchMap[color];
    const normalized = Object.assign(
      {
        familyId: raw.familyId || raw.id,
        tier: 1,
        color,
        gemColors,
        branchId: raw.branchId || br.id,
        branchEs: raw.branchEs || br.es,
        branchEn: raw.branchEn || br.en,
        damageTypes: Array.isArray(raw.damageTypes) ? raw.damageTypes : [],
        attrAdded: unverified ? { str: 0, dex: 0, int: 0 } : attrMap[color],
        spiritMultiplier: 1.0,
        flatSpiritCost: 0,
        baseReqLevel: 1,
        requiredTags: [],
        excludedTags: [],
        modifiers: [],
        descEs: raw.descEs || raw.nameEs || raw.nameEn || "",
        descEn: raw.descEn || raw.nameEn || raw.nameEs || "",
      },
      raw,
      {
        color,
        gemColors,
        damageTypes: Array.isArray(raw.damageTypes) ? raw.damageTypes : [],
        familyId: raw.familyId || raw.id,
        requiredTags: Array.isArray(raw.requiredTags) ? raw.requiredTags : [],
        excludedTags: Array.isArray(raw.excludedTags) ? raw.excludedTags : [],
        modifiers: Array.isArray(raw.modifiers) ? raw.modifiers : [],
      }
    );
    if (unverified) normalized.unverifiedMeta = true;
    return normalized;
  }

  function normalizeBaseEntry(raw) {
    const inferred = !raw.slotGroup ? inferBaseMetaFromName(raw.nameEn, raw.category) : {};
    return Object.assign(
      {
        category: inferred.category || raw.category || "body",
        slotGroup: inferred.slotGroup || raw.slotGroup || "body",
        handedness: inferred.handedness !== undefined ? inferred.handedness : raw.handedness || null,
        isMartialWeapon: Boolean(raw.isMartialWeapon !== undefined ? raw.isMartialWeapon : inferred.isMartialWeapon),
        maxRuneSockets: Number(raw.maxRuneSockets !== undefined ? raw.maxRuneSockets : inferred.maxRuneSockets || 0),
        reqLevel: Number(raw.reqLevel) || 1,
        reqStr: Number(raw.reqStr) || 0,
        reqDex: Number(raw.reqDex) || 0,
        reqInt: Number(raw.reqInt) || 0,
        weaponStats: raw.weaponStats || null,
        armourStats: raw.armourStats || null,
        implicit: raw.implicit || null,
        baseCharmSlots: Number(raw.baseCharmSlots) || 0,
      },
      raw,
      {
        category: raw.slotGroup ? raw.category : inferred.category || raw.category || "body",
        slotGroup: raw.slotGroup || inferred.slotGroup || "body",
      }
    );
  }

  class CatalogManager {
    constructor(seedCatalog, patchCache = null) {
      this.seed = seedCatalog || {
        skillGems: [],
        supportGems: [],
        baseItems: [],
        uniqueItems: [],
        runes: [],
        affixes: [],
        samplePatch: null,
      };
      this.patchCache = null;
      this.rebuild(patchCache);
    }

    rebuild(patchCache = null) {
      this.patchCache = patchCache || null;
      const overlay = (patchCache && patchCache.catalogOverlay) || {};
      const deltas = overlay.deltas || {};
      const hasValidGemOverlay = Number(overlay.overlaySchemaVersion || 0) >= 2;

      const mergeUnique = (baseList, extraList, normalizer, filterUncut = false) => {
        const byId = new Map();
        const byNormEn = new Map();
        for (const item of baseList || []) {
          const norm = normalizer(JSON.parse(JSON.stringify(item)));
          byId.set(norm.id, norm);
          if (norm.nameEn) byNormEn.set(i18n.normalizeSearch(norm.nameEn), norm.id);
        }
        for (const rawEx of extraList || []) {
          if (!rawEx || !rawEx.id) continue;
          if (filterUncut && isUncutPlaceholder(rawEx)) continue;
          const normKey = rawEx.nameEn ? i18n.normalizeSearch(rawEx.nameEn) : "";
          const strippedKey =
            filterUncut && normKey ? normKey.replace(/\s+support$/, "").trim() : "";
          const existingId = byId.has(rawEx.id)
            ? rawEx.id
            : normKey && byNormEn.has(normKey)
            ? byNormEn.get(normKey)
            : strippedKey && byNormEn.has(strippedKey)
            ? byNormEn.get(strippedKey)
            : null;
          if (existingId && byId.has(existingId)) {
            const existing = byId.get(existingId);
            if (!existing.nameEs && rawEx.nameEs && rawEx.nameEs !== rawEx.nameEn) {
              existing.nameEs = rawEx.nameEs;
            }
            if (!existing.nameEn && rawEx.nameEn) existing.nameEn = rawEx.nameEn;
          } else {
            const norm = normalizer(Object.assign({}, rawEx));
            byId.set(norm.id, norm);
            if (normKey) byNormEn.set(normKey, norm.id);
          }
        }
        return Array.from(byId.values());
      };

      this.skillGems = mergeUnique(this.seed.skillGems, hasValidGemOverlay ? overlay.extraSkills : [], normalizeSkillEntry, true);
      this.supportGems = mergeUnique(this.seed.supportGems, hasValidGemOverlay ? overlay.extraSupports : [], normalizeSupportEntry, true);
      this.baseItems = mergeUnique(this.seed.baseItems, overlay.extraBases, normalizeBaseEntry, false);
      const baseByNormEn = new Map();
      for (const b of this.baseItems) {
        if (b.nameEn) baseByNormEn.set(i18n.normalizeSearch(b.nameEn), b);
      }

      this.uniqueItems = mergeUnique(this.seed.uniqueItems, overlay.extraUniques, (u) => {
        const inferred = inferBaseMetaFromName(u.baseTypeEn || u.nameEn, u.category);
        const rawCat = String(u.category || "").toLowerCase();
        const isGenericCat = !rawCat || ["weapon", "armour", "accessory", "flask", "unknown"].includes(rawCat);
        const resolvedCategory = !isGenericCat && u.mods ? u.category : inferred.category;
        let baseId = u.baseId || null;
        if (!baseId && u.baseTypeEn) {
          const matchedBase = baseByNormEn.get(i18n.normalizeSearch(u.baseTypeEn));
          if (matchedBase) baseId = matchedBase.id;
        }
        if (!baseId && resolvedCategory) {
          const fallbackBase = this.baseItems.find((b) => b.category === resolvedCategory);
          if (fallbackBase) baseId = fallbackBase.id;
        }
        return Object.assign(
          {
            category: resolvedCategory,
            baseId,
            reqLevel: 1,
            reqStr: 0,
            reqDex: 0,
            reqInt: 0,
            mods: [],
          },
          u,
          { category: resolvedCategory, baseId }
        );
      }, false);
      this.runes = JSON.parse(JSON.stringify(this.seed.runes || []));
      this.affixes = JSON.parse(JSON.stringify(this.seed.affixes || []));
      this.extraStats = Array.isArray(overlay.extraStats) ? overlay.extraStats : [];
      this.deltas = deltas;

      // Apply parsed official patch deltas onto matching skills/supports
      for (const sk of this.skillGems) {
        const d =
          deltas[(sk.nameEn || "").toLowerCase()] ||
          deltas[(sk.nameEs || "").toLowerCase()];
        if (d) {
          if (typeof d.spiritCost === "number") sk.spiritCost = d.spiritCost;
          if (typeof d.attackDamagePct === "number" && sk.attackData) {
            sk.attackData.attackDamagePctAt20 = d.attackDamagePct;
          }
          sk._patchedFromNotes = true;
        }
      }

      this.skillsById = new Map(this.skillGems.map((x) => [x.id, x]));
      this.supportsById = new Map(this.supportGems.map((x) => [x.id, x]));
      this.basesById = new Map(this.baseItems.map((x) => [x.id, x]));
      this.uniquesById = new Map(this.uniqueItems.map((x) => [x.id, x]));
      this.runesById = new Map(this.runes.map((x) => [x.id, x]));
      this.affixesById = new Map(this.affixes.map((x) => [x.id, x]));
    }

    getSkill(id) {
      return this.skillsById.get(id) || null;
    }

    getSupport(id) {
      return this.supportsById.get(id) || null;
    }

    getBaseItem(id) {
      return this.basesById.get(id) || null;
    }

    getUniqueItem(id) {
      return this.uniquesById.get(id) || null;
    }

    getRune(id) {
      return this.runesById.get(id) || null;
    }

    getAffix(id) {
      return this.affixesById.get(id) || null;
    }

    getBasesForSlot(slotId) {
      const sortAsc = (list) =>
        list.slice().sort((a, b) => {
          const lvlDiff = (Number(a.reqLevel) || 1) - (Number(b.reqLevel) || 1);
          if (lvlDiff !== 0) return lvlDiff;
          return String(a.nameEn || a.nameEs || a.id).localeCompare(String(b.nameEn || b.nameEs || b.id));
        });

      if (slotId === "weapon1_main" || slotId === "weapon2_main") {
        return sortAsc(this.baseItems.filter((b) => b.slotGroup === "weapon"));
      }
      if (slotId === "weapon1_off" || slotId === "weapon2_off") {
        return sortAsc(
          this.baseItems.filter(
            (b) =>
              b.slotGroup === "offhand" ||
              (b.slotGroup === "weapon" && b.handedness === "1h") ||
              (b.slotGroup === "weapon" && b.handedness === "2h" && b.isMartialWeapon)
          )
        );
      }

      const slotMap = {
        helmet: ["helmet"],
        body: ["body"],
        gloves: ["gloves"],
        boots: ["boots"],
        amulet: ["amulet"],
        ring1: ["ring"],
        ring2: ["ring"],
        ring3: ["ring"],
        belt: ["belt"],
        life_flask: ["life_flask"],
        mana_flask: ["mana_flask"],
        charm1: ["charm"],
        charm2: ["charm"],
        charm3: ["charm"],
        jewel: ["jewel"],
      };
      const allowedGroups = slotMap[slotId];
      if (!allowedGroups) return sortAsc(this.baseItems);
      return sortAsc(this.baseItems.filter((b) => allowedGroups.includes(b.slotGroup)));
    }

    getUniquesForSlot(slotId) {
      const bases = new Set(this.getBasesForSlot(slotId).map((b) => b.category));
      return this.uniqueItems
        .filter((u) => bases.has(u.category))
        .sort((a, b) => {
          const lvlDiff = (Number(a.reqLevel) || 1) - (Number(b.reqLevel) || 1);
          if (lvlDiff !== 0) return lvlDiff;
          return String(a.nameEn || a.nameEs || a.id).localeCompare(String(b.nameEn || b.nameEs || b.id));
        });
    }

    getRunesForSlot(slotId, baseDef = null) {
      const isWeapon = Boolean(
        (baseDef && baseDef.slotGroup === "weapon") ||
          (!baseDef && (slotId === "weapon1_main" || slotId === "weapon2_main"))
      );
      const target = isWeapon ? "weapon" : "armour";
      return this.runes
        .filter((r) => !Array.isArray(r.allowedTargets) || r.allowedTargets.includes(target))
        .slice()
        .sort((a, b) => {
          const ka = a.kind === "soul_core" ? 1 : 0;
          const kb = b.kind === "soul_core" ? 1 : 0;
          if (ka !== kb) return ka - kb;
          const lvlDiff = (Number(a.reqLevel) || 1) - (Number(b.reqLevel) || 1);
          if (lvlDiff !== 0) return lvlDiff;
          return String(a.nameEn || a.nameEs || a.id).localeCompare(String(b.nameEn || b.nameEs || b.id));
        });
    }

    formatRuneOptionLabel(rune, isWeapon = false, langMode = "dual") {
      if (!rune) return "";
      const name = i18n.formatName(rune, langMode);
      const kindTag =
        rune.kind === "soul_core"
          ? langMode === "en" ? "Soul Core" : "Núcleo"
          : langMode === "en" ? "Rune" : "Runa";
      const effect = isWeapon
        ? (langMode === "en" ? rune.weaponDescEn || rune.weaponDescEs : rune.weaponDescEs || rune.weaponDescEn)
        : (langMode === "en" ? rune.armourDescEn || rune.armourDescEs : rune.armourDescEs || rune.armourDescEn);
      const lvl = Number(rune.reqLevel) || 1;
      const lvlLbl = langMode === "en" ? `Lvl ${lvl}` : `Nvl ${lvl}`;
      return `${lvlLbl} · [${kindTag}] ${name}${effect ? ` — ${effect}` : ""}`;
    }

    formatItemRequirements(item, langMode = "dual") {
      const lvl = Number(item && item.reqLevel) || 1;
      const s = Number(item && item.reqStr) || 0;
      const d = Number(item && item.reqDex) || 0;
      const i = Number(item && item.reqInt) || 0;
      if (langMode === "en") {
        return `Req: Lvl ${lvl} | STR ${s} | DEX ${d} | INT ${i}`;
      }
      return `Req: Nvl ${lvl} | Fue ${s} | Des ${d} | Int ${i}`;
    }

    formatItemOptionLabel(item, langMode = "dual") {
      if (!item) return "";
      const lvl = Number(item.reqLevel) || 1;
      const name = i18n.formatName(item, langMode);
      const reqStr = this.formatItemRequirements(item, langMode);
      if (langMode === "en") {
        return `Lvl ${lvl} · ${name} — ${reqStr}`;
      }
      return `Nvl ${lvl} · ${name} — ${reqStr}`;
    }

    getLegalAffixes(category, kind = null) {
      return this.affixes.filter((a) => {
        if (kind && a.kind !== kind) return false;
        if (!category) return true;
        return !Array.isArray(a.allowedCategories) || a.allowedCategories.includes(category);
      });
    }

    searchSkills(query) {
      return this.skillGems.filter((s) => i18n.matchesQuery(s, query));
    }

    searchSupports(query) {
      return this.supportGems.filter((s) => i18n.matchesQuery(s, query));
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { CatalogManager };
  global.Poe2CatalogManager = CatalogManager;
})(typeof window !== "undefined" ? window : globalThis);
