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
    if (n.includes("dagger") || n.includes("kris") || n.includes("poignard") || n.includes("shank") || n.includes("dirk")) {
      return { category: "dagger", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    }
    if (n.includes("claw")) return { category: "claw", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    if (n.includes("spear")) return { category: "spear", slotGroup: "weapon", handedness: "1h", isMartialWeapon: true, maxRuneSockets: 2 };
    if (n.includes("quarterstaff")) return { category: "quarterstaff", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    if (n.includes("crossbow")) return { category: "crossbow", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    if (n.includes("bow")) return { category: "bow", slotGroup: "weapon", handedness: "2h", isMartialWeapon: true, maxRuneSockets: 2 };
    if (n.includes("sceptre")) return { category: "sceptre", slotGroup: "weapon", handedness: "1h", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("wand")) return { category: "wand", slotGroup: "weapon", handedness: "1h", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("staff")) return { category: "staff", slotGroup: "weapon", handedness: "2h", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("quiver")) return { category: "quiver", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("buckler")) return { category: "buckler", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 2 };
    if (n.includes("shield")) return { category: "shield", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 2 };
    if (n.includes("focus")) return { category: "focus", slotGroup: "offhand", handedness: "offhand", isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("amulet")) return { category: "amulet", slotGroup: "amulet", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("ring")) return { category: "ring", slotGroup: "ring", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("belt")) return { category: "belt", slotGroup: "belt", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("boots") || n.includes("greaves") || n.includes("shoes") || n.includes("sandals")) {
      return { category: "boots", slotGroup: "boots", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (n.includes("gloves") || n.includes("mitts") || n.includes("gauntlets") || n.includes("wraps") || n.includes("bracers")) {
      return { category: "gloves", slotGroup: "gloves", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (n.includes("helm") || n.includes("hood") || n.includes("cap") || n.includes("crown") || n.includes("tiara") || n.includes("mask")) {
      return { category: "helmet", slotGroup: "helmet", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (n.includes("charm")) return { category: "charm", slotGroup: "charm", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("life flask")) return { category: "life_flask", slotGroup: "life_flask", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (n.includes("mana flask")) return { category: "mana_flask", slotGroup: "mana_flask", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    if (rc === "armour" || n.includes("armour") || n.includes("robe") || n.includes("jacket") || n.includes("cuirass") || n.includes("coat") || n.includes("vest")) {
      return { category: "body", slotGroup: "body", handedness: null, isMartialWeapon: false, maxRuneSockets: 2 };
    }
    if (rc === "jewel") return { category: "jewel", slotGroup: "jewel", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
    return { category: rc || "body", slotGroup: rc || "body", handedness: null, isMartialWeapon: false, maxRuneSockets: 0 };
  }

  function normalizeSkillEntry(raw) {
    const color = raw.color === "red" || raw.color === "blue" ? raw.color : "green";
    return Object.assign(
      {
        kind: raw.spiritCost ? "spirit" : "active",
        color,
        tags: [],
        weaponReq: [],
        spiritCost: 0,
        baseReqLevel: 1,
        attrWeights: { str: 0, dex: 0.5, int: 0.5 },
        buffEffects: [],
        qualityStat: { textEs: "", textEn: "" },
      },
      raw,
      {
        color,
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        weaponReq: Array.isArray(raw.weaponReq) ? raw.weaponReq : [],
        buffEffects: Array.isArray(raw.buffEffects) ? raw.buffEffects : [],
      }
    );
  }

  function normalizeSupportEntry(raw) {
    const color = raw.color === "red" || raw.color === "blue" ? raw.color : "green";
    const attrMap = {
      red: { str: 5, dex: 0, int: 0 },
      green: { str: 0, dex: 5, int: 0 },
      blue: { str: 0, dex: 0, int: 5 },
    };
    return Object.assign(
      {
        familyId: raw.familyId || raw.id,
        tier: 1,
        color,
        attrAdded: attrMap[color],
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
        familyId: raw.familyId || raw.id,
        requiredTags: Array.isArray(raw.requiredTags) ? raw.requiredTags : [],
        excludedTags: Array.isArray(raw.excludedTags) ? raw.excludedTags : [],
        modifiers: Array.isArray(raw.modifiers) ? raw.modifiers : [],
      }
    );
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
          const existingId = byId.has(rawEx.id) ? rawEx.id : normKey ? byNormEn.get(normKey) : null;
          if (existingId && byId.has(existingId)) {
            const existing = byId.get(existingId);
            if (rawEx.nameEs && !existing.nameEs) existing.nameEs = rawEx.nameEs;
            if (rawEx.nameEn && !existing.nameEn) existing.nameEn = rawEx.nameEn;
          } else {
            const norm = normalizer(Object.assign({}, rawEx));
            byId.set(norm.id, norm);
            if (normKey) byNormEn.set(normKey, norm.id);
          }
        }
        return Array.from(byId.values());
      };

      this.skillGems = mergeUnique(this.seed.skillGems, overlay.extraSkills, normalizeSkillEntry, true);
      this.supportGems = mergeUnique(this.seed.supportGems, overlay.extraSupports, normalizeSupportEntry, true);
      this.baseItems = mergeUnique(this.seed.baseItems, overlay.extraBases, normalizeBaseEntry, false);
      this.uniqueItems = mergeUnique(this.seed.uniqueItems, overlay.extraUniques, (u) => {
        const inferred = inferBaseMetaFromName(u.baseTypeEn || u.nameEn, u.category);
        return Object.assign(
          {
            category: inferred.category,
            reqLevel: 1,
            reqStr: 0,
            reqDex: 0,
            reqInt: 0,
            mods: [],
          },
          u,
          { category: u.mods ? u.category : inferred.category }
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
      const slotMap = {
        weapon1_main: ["weapon", "offhand"],
        weapon2_main: ["weapon", "offhand"],
        weapon1_off: ["offhand", "weapon"],
        weapon2_off: ["offhand", "weapon"],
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
      if (!allowedGroups) return this.baseItems;
      return this.baseItems.filter((b) => allowedGroups.includes(b.slotGroup));
    }

    getUniquesForSlot(slotId) {
      const bases = new Set(this.getBasesForSlot(slotId).map((b) => b.category));
      return this.uniqueItems.filter((u) => bases.has(u.category));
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
