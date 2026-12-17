(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;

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

      const mergeUniqueById = (baseList, extraList) => {
        const map = new Map();
        for (const item of baseList || []) {
          map.set(item.id, JSON.parse(JSON.stringify(item)));
        }
        for (const ex of extraList || []) {
          if (!ex || !ex.id) continue;
          if (!map.has(ex.id)) {
            map.set(ex.id, Object.assign({}, ex));
          } else {
            const existing = map.get(ex.id);
            if (ex.nameEs && !existing.nameEs) existing.nameEs = ex.nameEs;
            if (ex.nameEn && !existing.nameEn) existing.nameEn = ex.nameEn;
          }
        }
        return Array.from(map.values());
      };

      this.skillGems = mergeUniqueById(this.seed.skillGems, overlay.extraSkills);
      this.supportGems = mergeUniqueById(this.seed.supportGems, overlay.extraSupports);
      this.baseItems = mergeUniqueById(this.seed.baseItems, overlay.extraBases);
      this.uniqueItems = mergeUniqueById(this.seed.uniqueItems, overlay.extraUniques);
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
