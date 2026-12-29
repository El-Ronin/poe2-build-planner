(function (global) {
  "use strict";

  const i18n =
    typeof module !== "undefined" && module.exports
      ? require("./i18n")
      : global.Poe2I18n;

  const COLOR_ORDER = ["red", "green", "blue"];
  const VALID_COLORS = new Set(COLOR_ORDER);
  const DAMAGE_TYPE_ORDER = ["physical", "fire", "cold", "lightning", "chaos"];
  const VALID_DAMAGE_TYPES = new Set(DAMAGE_TYPE_ORDER);
  const ROMAN_TIERS = { 1: "I", 2: "II", 3: "III" };

  const ATTR_LABELS_ES = {
    red: "Rojo · Fuerza",
    green: "Verde · Destreza",
    blue: "Azul · Inteligencia",
    "red,green": "Rojo/Verde · Fue/Des",
    "green,blue": "Verde/Azul · Des/Int",
    "red,blue": "Rojo/Azul · Fue/Int",
  };

  const ATTR_LABELS_EN = {
    red: "Red · STR",
    green: "Green · DEX",
    blue: "Blue · INT",
    "red,green": "Red/Green · STR/DEX",
    "green,blue": "Green/Blue · DEX/INT",
    "red,blue": "Red/Blue · STR/INT",
  };

  const BRANCH_META = {
    dagger: { es: "Daga", en: "Dagger", shortEs: "Daga", shortEn: "Dag" },
    bow: { es: "Arco", en: "Bow", shortEs: "Arco", shortEn: "Bow" },
    crossbow: { es: "Ballesta", en: "Crossbow", shortEs: "Ballesta", shortEn: "Xbow" },
    spear: { es: "Lanza", en: "Spear", shortEs: "Lanza", shortEn: "Spr" },
    quarterstaff: { es: "Bastón Marcial", en: "Quarterstaff", shortEs: "Bastón", shortEn: "QStaff" },
    mace: { es: "Maza", en: "Mace", shortEs: "Maza", shortEn: "Mace" },
    sword_axe: { es: "Espada y Hacha", en: "Sword & Axe", shortEs: "Esp/Hac", shortEn: "Swd/Axe" },
    flail: { es: "Mangual", en: "Flail", shortEs: "Mangual", shortEn: "Flail" },
    warcry: { es: "Grito de Guerra", en: "Warcry", shortEs: "Grito", shortEn: "Warcry" },
    granted: { es: "Otorgada / Ascendencia", en: "Granted / Ascendancy", shortEs: "Otorgada", shortEn: "Granted" },
    spirit: { es: "Espíritu / Aura", en: "Spirit / Aura", shortEs: "Espíritu", shortEn: "Spirit" },
    elemental: { es: "Elemental", en: "Elemental", shortEs: "Elem.", shortEn: "Elem." },
    occult: { es: "Ocultismo", en: "Occult", shortEs: "Oculto", shortEn: "Occult" },
    primal: { es: "Primigenio", en: "Primal", shortEs: "Primig.", shortEn: "Primal" },
    sup_str: { es: "Fuerza", en: "Strength", shortEs: "Fue", shortEn: "STR" },
    sup_dex: { es: "Destreza", en: "Dexterity", shortEs: "Des", shortEn: "DEX" },
    sup_int: { es: "Inteligencia", en: "Intelligence", shortEs: "Int", shortEn: "INT" },
  };

  const WEAPON_LABELS_ES = {
    dagger: "Daga",
    claw: "Garra",
    sword_1h: "Espada 1M",
    sword_2h: "Espada 2M",
    axe_1h: "Hacha 1M",
    axe_2h: "Hacha 2M",
    mace_1h: "Maza 1M",
    mace_2h: "Maza 2M",
    spear: "Lanza",
    flail: "Mangual",
    quarterstaff: "Bastón Marcial",
    bow: "Arco",
    crossbow: "Ballesta",
    talisman: "Talismán",
    wand: "Vara",
    staff: "Bastón",
    sceptre: "Cetro",
  };

  const WEAPON_LABELS_EN = {
    dagger: "Dagger",
    claw: "Claw",
    sword_1h: "1H Sword",
    sword_2h: "2H Sword",
    axe_1h: "1H Axe",
    axe_2h: "2H Axe",
    mace_1h: "1H Mace",
    mace_2h: "2H Mace",
    spear: "Spear",
    flail: "Flail",
    quarterstaff: "Quarterstaff",
    bow: "Bow",
    crossbow: "Crossbow",
    talisman: "Talisman",
    wand: "Wand",
    staff: "Staff",
    sceptre: "Sceptre",
  };

  const DAMAGE_TYPE_LABELS_ES = {
    physical: "Físico",
    fire: "Fuego",
    cold: "Frío",
    lightning: "Rayo",
    chaos: "Caos",
  };

  const DAMAGE_TYPE_LABELS_EN = {
    physical: "Physical",
    fire: "Fire",
    cold: "Cold",
    lightning: "Lightning",
    chaos: "Chaos",
  };

  function sortColorsCanonical(colors) {
    const unique = [];
    for (const c of COLOR_ORDER) {
      if (colors.includes(c)) unique.push(c);
    }
    return unique.slice(0, 2);
  }

  function getGemColors(gem) {
    if (!gem) return ["green"];

    // 1. Explicit gemColors array
    if (Array.isArray(gem.gemColors) && gem.gemColors.length > 0) {
      const cleaned = gem.gemColors
        .map((c) => String(c || "").toLowerCase().trim())
        .filter((c) => VALID_COLORS.has(c));
      if (cleaned.length > 0) return sortColorsCanonical(cleaned);
    }

    // 2. Infer from attrWeights (>= 0.25)
    if (gem.attrWeights && typeof gem.attrWeights === "object") {
      const weighted = [
        { color: "red", weight: Number(gem.attrWeights.str) || 0 },
        { color: "green", weight: Number(gem.attrWeights.dex) || 0 },
        { color: "blue", weight: Number(gem.attrWeights.int) || 0 },
      ]
        .filter((entry) => entry.weight >= 0.25)
        .sort((a, b) => b.weight - a.weight)
        .slice(0, 2)
        .map((entry) => entry.color);

      if (weighted.length > 0) return sortColorsCanonical(weighted);
    }

    // 3. Fallback to gem.color
    const fallback = String(gem.color || "green").toLowerCase().trim();
    return [VALID_COLORS.has(fallback) ? fallback : "green"];
  }

  function isHybridGem(gem) {
    return getGemColors(gem).length > 1;
  }

  function getGemOrbClass(gem) {
    const colors = getGemColors(gem);
    if (colors.length > 1) {
      return `gem-orb orb-hybrid orb-${colors[0]}-${colors[1]}`;
    }
    return `gem-orb orb-${colors[0]}`;
  }

  function getGemAttrLabel(gem, langMode = "dual") {
    const key = getGemColors(gem).join(",");
    if (langMode === "en") {
      return ATTR_LABELS_EN[key] || ATTR_LABELS_EN.green;
    }
    return ATTR_LABELS_ES[key] || ATTR_LABELS_ES.green;
  }

  function getGemColorEmoji(gem) {
    const colors = getGemColors(gem);
    const map = { red: "🔴", green: "🟢", blue: "🔵" };
    if (colors.length > 1) {
      return `${map[colors[0]]}${map[colors[1]]}`;
    }
    return map[colors[0]] || "🟢";
  }

  function inferActiveBranchId(gem) {
    if (!gem) return "elemental";
    const tags = new Set((gem.tags || []).map((t) => String(t).toLowerCase()));
    const weps = new Set((gem.weaponReq || []).map((w) => String(w).toLowerCase()));
    const nameEn = String(gem.nameEn || gem.name || "").toLowerCase();

    // Spirit / Persistent / Herald / Aura / Granted / Warcry gems
    if (gem.kind === "spirit" || Number(gem.spiritCost) > 0) {
      return "spirit";
    }
    if (gem.kind === "granted" || tags.has("granted")) {
      return "granted";
    }
    if (tags.has("warcry")) {
      return "warcry";
    }

    // Explicit weaponReq
    if (weps.has("dagger") || weps.has("claw")) return "dagger";
    if (weps.has("bow")) return "bow";
    if (weps.has("crossbow")) return "crossbow";
    if (weps.has("spear")) return "spear";
    if (weps.has("quarterstaff")) return "quarterstaff";
    if (weps.has("mace_1h") || weps.has("mace_2h")) return "mace";
    if (weps.has("flail")) return "flail";
    if (
      weps.has("sword_1h") ||
      weps.has("sword_2h") ||
      weps.has("axe_1h") ||
      weps.has("axe_2h")
    ) {
      return "sword_axe";
    }

    // Tags / name fallbacks for overlay gems missing weaponReq
    if (tags.has("bow")) return "bow";
    if (tags.has("crossbow")) return "crossbow";
    if (tags.has("spear")) return "spear";
    if (tags.has("quarterstaff")) return "quarterstaff";
    if (tags.has("slam")) return "mace";
    if (tags.has("flail")) return "flail";
    if (tags.has("spirit") || tags.has("aura") || tags.has("herald")) return "spirit";

    if (/\bflail\b/.test(nameEn)) return "flail";
    if (/\b(dagger|claw|viper)\b/.test(nameEn)) return "dagger";
    if (/\b(crossbow|shards?|bolt)\b/.test(nameEn)) return "crossbow";
    if (/\b(arrow|bow)\b/.test(nameEn)) return "bow";
    if (/\b(spear|lance|rake)\b/.test(nameEn)) return "spear";
    if (/\b(quarterstaff|bell|tempest flurry|ice strike)\b/.test(nameEn)) return "quarterstaff";
    if (/\b(mace|slam|hammer|sunder|earthquake)\b/.test(nameEn)) return "mace";
    if (/\b(sword|axe|cleave|whirlwind)\b/.test(nameEn)) return "sword_axe";

    // Magic / Non-weapon schools
    if (
      tags.has("minion") ||
      tags.has("chaos") ||
      tags.has("curse") ||
      tags.has("mark") ||
      tags.has("hex")
    ) {
      return "occult";
    }
    if (
      tags.has("fire") ||
      tags.has("cold") ||
      tags.has("lightning") ||
      tags.has("ignite") ||
      tags.has("freeze") ||
      tags.has("shock")
    ) {
      return "elemental";
    }
    if (tags.has("physical") || tags.has("bleed") || tags.has("stun")) {
      return "primal";
    }

    const primary = getGemColors(gem)[0];
    if (primary === "blue") return "elemental";
    if (primary === "red") return "primal";
    return tags.has("poison") ? "occult" : "dagger";
  }

  function getGemBranchInfo(gem, isSupport = false, langMode = "dual") {
    const isEn = langMode === "en";

    if (isSupport) {
      const rawTier = Number(gem && gem.tier) || 1;
      const tier = Math.max(1, Math.min(3, Math.round(rawTier)));
      const roman = ROMAN_TIERS[tier] || String(tier);
      const primary = getGemColors(gem)[0];
      const inferredId =
        primary === "red" ? "sup_str" : primary === "blue" ? "sup_int" : "sup_dex";
      const id = (gem && gem.branchId) || inferredId;
      const meta = BRANCH_META[id] || BRANCH_META[inferredId];

      let baseLabel = isEn
        ? (gem && (gem.branchEn || gem.branchEs)) || meta.en
        : (gem && (gem.branchEs || gem.branchEn)) || meta.es;
      baseLabel = String(baseLabel).replace(/\s*·?\s*tier\s+[ivx\d]+$/i, "").trim();

      const shortBase = isEn ? meta.shortEn : meta.shortEs;
      return {
        id,
        label: `${baseLabel} · Tier ${roman}`,
        shortLabel: `${shortBase} · ${roman}`,
        tier,
      };
    }

    const explicitId = gem && gem.branchId ? String(gem.branchId) : null;
    const id = explicitId || inferActiveBranchId(gem);
    const meta = BRANCH_META[id] || null;
    const tier = gem && gem.tier ? Number(gem.tier) : null;

    let label;
    if (gem && (gem.branchEs || gem.branchEn)) {
      label = isEn ? gem.branchEn || gem.branchEs : gem.branchEs || gem.branchEn;
    } else if (meta) {
      label = isEn ? meta.en : meta.es;
    } else {
      label = id;
    }

    const shortLabel = meta
      ? isEn
        ? meta.shortEn
        : meta.shortEs
      : String(label).slice(0, 8);

    return { id, label, shortLabel, tier };
  }

  function getGemDamageTypes(gem) {
    if (!gem) return [];
    const found = new Set();

    // Explicit damageTypes array
    if (Array.isArray(gem.damageTypes)) {
      for (const dt of gem.damageTypes) {
        const norm = String(dt || "").toLowerCase().trim();
        if (VALID_DAMAGE_TYPES.has(norm)) found.add(norm);
      }
    }

    // Tags
    if (Array.isArray(gem.tags)) {
      for (const raw of gem.tags) {
        const t = String(raw || "").toLowerCase().trim();
        if (VALID_DAMAGE_TYPES.has(t)) found.add(t);
        else if (t === "poison") found.add("chaos");
        else if (t === "bleed") found.add("physical");
        else if (t === "ignite") found.add("fire");
        else if (t === "freeze" || t === "chill") found.add("cold");
        else if (t === "shock" || t === "electrocute") found.add("lightning");
      }
    }

    // attackData.conversion
    const conv = gem.attackData && gem.attackData.conversion;
    if (conv && typeof conv === "object") {
      if (Number(conv.physToChaos) > 0) found.add("chaos");
      if (Number(conv.physToFire) > 0) found.add("fire");
      if (Number(conv.physToCold) > 0) found.add("cold");
      if (Number(conv.physToLightning) > 0) found.add("lightning");
    }

    // spellData.dmgType
    if (gem.spellData && gem.spellData.dmgType) {
      const st = String(gem.spellData.dmgType).toLowerCase().trim();
      if (VALID_DAMAGE_TYPES.has(st)) found.add(st);
    }

    // support modifiers
    if (Array.isArray(gem.modifiers)) {
      for (const m of gem.modifiers) {
        const type = String((m && m.type) || "").toLowerCase();
        if (type.includes("chaos") || type.includes("poison")) found.add("chaos");
        if (type.includes("fire") || type.includes("ignite")) found.add("fire");
        if (type.includes("cold") || type.includes("freeze")) found.add("cold");
        if (type.includes("lightning") || type.includes("shock") || type.includes("electrocute")) found.add("lightning");
        if (type.includes("phys") || type.includes("bleed")) found.add("physical");
      }
    }

    return DAMAGE_TYPE_ORDER.filter((dt) => found.has(dt));
  }

  function stripRawColorSuffix(str) {
    return String(str || "")
      .replace(/\s*\(\s*(?:GREEN|BLUE|RED)\s*\)/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function formatGemSelectOption(gem, opts = {}) {
    if (!gem) return "";
    const isSupport = Boolean(opts.isSupport);
    const langMode = opts.langMode || "dual";
    const compatOk = opts.compatOk;

    const parts = [];

    if (typeof compatOk === "boolean") {
      parts.push(compatOk ? "✓" : "⚠");
    }

    parts.push(getGemColorEmoji(gem));

    const name = stripRawColorSuffix(i18n ? i18n.formatName(gem, langMode) : gem.nameEs || gem.nameEn || gem.id || "");
    if (name) parts.push(name);

    const branchInfo = getGemBranchInfo(gem, isSupport, langMode);
    if (branchInfo && branchInfo.label) {
      parts.push(`[${branchInfo.label}]`);
    }

    const spirit = Number(gem.spiritCost) || 0;
    if (!isSupport && spirit > 0) {
      parts.push(langMode === "en" ? `[${spirit} Sp]` : `[${spirit} Esp]`);
    }

    return stripRawColorSuffix(parts.join(" "));
  }

  function checkSupportCompat(skillTags, supportDef) {
    if (!supportDef || !Array.isArray(skillTags)) return { ok: true };
    const sTags = new Set(skillTags.map((t) => String(t).toLowerCase()));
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

  function getAvailableFilterOptions(catalog, langMode = "dual") {
    const isEn = langMode === "en";
    const skills = (catalog && Array.isArray(catalog.skillGems) && catalog.skillGems) || [];
    const supports = (catalog && Array.isArray(catalog.supportGems) && catalog.supportGems) || [];

    const branchMap = new Map();
    const tagSet = new Set();
    const weaponSet = new Set();
    const dmgSet = new Set();

    for (const g of skills) {
      const br = getGemBranchInfo(g, false, langMode);
      if (br && br.id && !branchMap.has(br.id)) {
        branchMap.set(br.id, { id: br.id, label: br.label });
      }
      for (const t of g.tags || []) {
        if (t) tagSet.add(String(t));
      }
      for (const w of g.weaponReq || []) {
        if (w) weaponSet.add(String(w));
      }
      for (const dt of getGemDamageTypes(g)) {
        dmgSet.add(dt);
      }
    }

    for (const s of supports) {
      const br = getGemBranchInfo(s, true, langMode);
      if (br && br.id && !branchMap.has(br.id)) {
        const meta = BRANCH_META[br.id];
        const label = meta ? (isEn ? meta.en : meta.es) : br.label;
        branchMap.set(br.id, { id: br.id, label });
      }
      for (const t of s.tags || []) {
        if (t) tagSet.add(String(t));
      }
      for (const t of s.requiredTags || []) {
        if (t) tagSet.add(String(t));
      }
      for (const dt of getGemDamageTypes(s)) {
        dmgSet.add(dt);
      }
    }

    const weapons = Array.from(weaponSet)
      .sort()
      .map((id) => ({
        id,
        label: isEn ? WEAPON_LABELS_EN[id] || id : WEAPON_LABELS_ES[id] || id,
      }));

    const damageTypes = DAMAGE_TYPE_ORDER.filter((dt) => dmgSet.has(dt)).map((id) => ({
      id,
      label: isEn ? DAMAGE_TYPE_LABELS_EN[id] : DAMAGE_TYPE_LABELS_ES[id],
    }));

    return {
      branches: Array.from(branchMap.values()),
      tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
      weapons,
      damageTypes,
    };
  }

  function filterCatalogGems(catalog, filters = {}) {
    const skills = (catalog && Array.isArray(catalog.skillGems) && catalog.skillGems) || [];
    const supports = (catalog && Array.isArray(catalog.supportGems) && catalog.supportGems) || [];

    const category = filters.category || "all";
    const color = filters.color || "all";
    const branch = filters.branch || "all";
    const damageType = filters.damageType || "all";
    const weapon = filters.weapon || "all";
    const tag = filters.tag || "all";
    const tagLower = tag === "all" ? "" : String(tag).toLowerCase();
    const compatibleWithTags = Array.isArray(filters.compatibleWithTags)
      ? filters.compatibleWithTags
      : null;
    const onlyCompatible = Boolean(filters.onlyCompatible);
    const langMode = filters.langMode || "dual";
    const query = String(filters.query || "").trim();

    const pool = [];
    if (category !== "support") {
      for (const g of skills) pool.push({ gem: g, isSupport: false });
    }
    if (category === "all" || category === "support") {
      for (const s of supports) pool.push({ gem: s, isSupport: true });
    }

    const results = [];

    for (const item of pool) {
      const { gem, isSupport } = item;

      // Category check
      const isSpirit = !isSupport && (gem.kind === "spirit" || Number(gem.spiritCost) > 0);
      if (category === "active" && (isSupport || isSpirit)) continue;
      if (category === "spirit" && !isSpirit) continue;
      if (category === "support" && !isSupport) continue;

      const colors = getGemColors(gem);
      const isHybrid = colors.length > 1;

      // Color check
      if (color === "hybrid") {
        if (!isHybrid) continue;
      } else if (color !== "all") {
        if (!colors.includes(color)) continue;
      }

      // Branch check
      const branchInfo = getGemBranchInfo(gem, isSupport, langMode);
      if (branch !== "all" && branchInfo.id !== branch) continue;

      // Damage type check
      const damageTypes = getGemDamageTypes(gem);
      if (damageType !== "all" && !damageTypes.includes(damageType)) continue;

      // Weapon check
      if (weapon !== "all") {
        const weps = Array.isArray(gem.weaponReq) ? gem.weaponReq : [];
        if (weapon === "none") {
          if (!isSupport && weps.length > 0) continue;
        } else {
          if (isSupport || !weps.includes(weapon)) continue;
        }
      }

      // Tag check
      if (tagLower) {
        const gemTags = isSupport
          ? [...(gem.tags || []), ...(gem.requiredTags || [])]
          : gem.tags || [];
        const hasTag = gemTags.some((t) => String(t).toLowerCase() === tagLower);
        if (!hasTag) continue;
      }

      // Support compatibility check
      const compat =
        isSupport && compatibleWithTags
          ? checkSupportCompat(compatibleWithTags, gem)
          : { ok: true };
      if (onlyCompatible && !compat.ok) continue;

      // Fuzzy query check
      let score = 1;
      if (query) {
        score = i18n ? i18n.fuzzyScoreEntry(gem, query) : 0;
        if (score <= 0) continue;
      }

      results.push({
        gem,
        isSupport,
        colors,
        isHybrid,
        orbClass: getGemOrbClass(gem),
        attrLabel: getGemAttrLabel(gem, langMode),
        branchInfo,
        damageTypes,
        compat,
        score,
      });
    }

    results.sort((a, b) => {
      if (query && b.score !== a.score) return b.score - a.score;
      if (compatibleWithTags && a.isSupport && b.isSupport && a.compat.ok !== b.compat.ok) {
        return a.compat.ok ? -1 : 1;
      }
      if (a.isSupport !== b.isSupport) return a.isSupport ? 1 : -1;
      const lvlA = Number(a.gem.baseReqLevel) || Number(a.gem.tier) || 0;
      const lvlB = Number(b.gem.baseReqLevel) || Number(b.gem.tier) || 0;
      if (!query && lvlA !== lvlB) return lvlA - lvlB;
      const nameA = i18n ? i18n.formatName(a.gem, langMode) : a.gem.nameEn || "";
      const nameB = i18n ? i18n.formatName(b.gem, langMode) : b.gem.nameEn || "";
      return nameA.localeCompare(nameB);
    });

    return results;
  }

  const api = {
    getGemColors,
    isHybridGem,
    getGemOrbClass,
    getGemAttrLabel,
    getGemBranchInfo,
    getGemDamageTypes,
    getGemColorEmoji,
    formatGemSelectOption,
    getAvailableFilterOptions,
    filterCatalogGems,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2GemFilter = api;
})(typeof window !== "undefined" ? window : globalThis);
