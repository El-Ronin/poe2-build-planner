(function (global) {
  "use strict";

  function normalizeSearch(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function formatName(entry, langMode = "dual") {
    if (!entry) return "";
    if (typeof entry === "string") return entry;
    const en = entry.nameEn || entry.name || "";
    const es = entry.nameEs || en;
    if (langMode === "en") return en || es;
    if (langMode === "es") return es || en;
    if (es && en && normalizeSearch(es) !== normalizeSearch(en)) {
      return `${es} (${en})`;
    }
    return es || en;
  }

  function formatStatText(entry, langMode = "dual") {
    if (!entry) return "";
    const en = entry.textEn || entry.descEn || entry.nameEn || "";
    const es = entry.textEs || entry.descEs || entry.nameEs || en;
    if (langMode === "en") return en || es;
    return es || en;
  }

  function matchesQuery(entry, query) {
    const q = normalizeSearch(query);
    if (!q) return true;
    const hay = normalizeSearch(
      [
        entry.nameEs,
        entry.nameEn,
        entry.name,
        entry.category,
        ...(entry.tags || []),
        entry.descEs,
        entry.descEn,
      ]
        .filter(Boolean)
        .join(" ")
    );
    return hay.includes(q);
  }

  /**
   * Bounded Damerau-Levenshtein (optimal string alignment with adjacent transposition).
   * Returns exact edit distance, or (maxDist + 1) early when exceeding maxDist.
   */
  function editDistance(a, b, maxDist = Infinity) {
    const s = normalizeSearch(a);
    const t = normalizeSearch(b);
    const m = s.length;
    const n = t.length;

    if (s === t) return 0;
    if (m === 0) return n <= maxDist ? n : maxDist + 1;
    if (n === 0) return m <= maxDist ? m : maxDist + 1;
    if (Math.abs(m - n) > maxDist) return maxDist + 1;

    // 3 rolling rows for optimal string alignment (insert, delete, substitute, adjacent swap)
    let prev2 = new Array(n + 1);
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);

    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      const sc = s.charCodeAt(i - 1);

      for (let j = 1; j <= n; j++) {
        const tc = t.charCodeAt(j - 1);
        const cost = sc === tc ? 0 : 1;

        let val = Math.min(
          prev[j] + 1, // deletion
          curr[j - 1] + 1, // insertion
          prev[j - 1] + cost // substitution
        );

        if (
          i > 1 &&
          j > 1 &&
          sc === t.charCodeAt(j - 2) &&
          s.charCodeAt(i - 2) === tc
        ) {
          val = Math.min(val, prev2[j - 2] + 1); // transposition
        }

        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }

      if (rowMin > maxDist) return maxDist + 1;

      const tmp = prev2;
      prev2 = prev;
      prev = curr;
      curr = tmp;
    }

    return prev[n] <= maxDist ? prev[n] : maxDist + 1;
  }

  // Bilingual ES <-> EN PoE 2 synonym groups
  const SYNONYM_GROUPS = [
    ["veneno", "poison", "toxico", "toxic", "envenenar", "vibora", "viper"],
    ["fuego", "ignicion", "fire", "ignite", "quemar", "burn", "llamas", "ceniza", "ash"],
    ["frio", "hielo", "congelar", "cold", "ice", "freeze", "escarcha", "frost", "chill", "helar"],
    ["rayo", "relampago", "electrocutar", "choque", "lightning", "shock", "electrocute", "electrico", "trueno", "thunder", "tormenta", "storm"],
    ["caos", "marchitar", "plaga", "chaos", "wither", "withering", "plague", "marchitamiento", "necrotico", "necrotic"],
    ["fisico", "sangrado", "physical", "bleed", "bleeding", "phys", "sangrar"],
    ["esbirro", "minion", "invocacion", "summon", "esqueleto", "skeletal"],
    ["maldicion", "marca", "curse", "mark", "hex", "blasfemia", "blasphemy"],
    ["embate", "slam", "aplastamiento"],
    ["proyectil", "projectile", "proj", "flecha", "arrow", "disparo", "shot"],
    ["baston", "quarterstaff", "staff", "marcial"],
    ["daga", "dagger", "garra", "claw"],
    ["ballesta", "crossbow", "xbow"],
    ["maza", "mace", "martillo", "hammer"],
    ["lanza", "spear", "lance"],
    ["espada", "sword"],
    ["hacha", "axe"],
    ["mangual", "flail"],
    ["espiritu", "aura", "heraldo", "spirit", "herald", "persistente", "persistent"],
    ["fuerza", "rojo", "red", "str", "fue", "strength"],
    ["destreza", "verde", "green", "dex", "des", "dexterity"],
    ["inteligencia", "azul", "blue", "int", "intelligence"],
    ["critico", "crit", "critical"],
    ["area", "aoe", "nova"],
    ["duracion", "duration", "dur"],
    ["ataque", "attack", "melee"],
    ["hechizo", "spell", "conjuro"],
    ["grito", "warcry", "intimidar", "intimidate", "furia", "rage"],
    ["aturdir", "aturdimiento", "stun"],
  ];

  const SYNONYM_MAP = new Map();
  const ALL_SYNONYM_TERMS = [];
  for (const group of SYNONYM_GROUPS) {
    const normalizedGroup = Array.from(new Set(group.map((w) => normalizeSearch(w)).filter(Boolean)));
    for (const term of normalizedGroup) {
      if (!SYNONYM_MAP.has(term)) {
        SYNONYM_MAP.set(term, new Set());
        ALL_SYNONYM_TERMS.push(term);
      }
      const bucket = SYNONYM_MAP.get(term);
      for (const peer of normalizedGroup) {
        if (peer !== term) bucket.add(peer);
      }
    }
  }

  function expandSynonyms(term) {
    const norm = normalizeSearch(term);
    if (!norm) return [];
    const peers = SYNONYM_MAP.get(norm);
    return peers ? Array.from(peers) : [];
  }

  function tokenize(str) {
    const norm = normalizeSearch(str);
    if (!norm) return [];
    return norm.split(/[^a-z0-9]+/).filter(Boolean);
  }

  function maxTypoDistance(len) {
    if (len >= 6) return 2;
    if (len >= 4) return 1;
    return 0;
  }

  function collectColorKeywords(entry) {
    const cols = new Set();
    if (Array.isArray(entry.gemColors)) {
      for (const c of entry.gemColors) cols.add(normalizeSearch(c));
    }
    if (entry.color) cols.add(normalizeSearch(entry.color));
    const words = [];
    if (cols.has("red")) words.push("red", "rojo", "fuerza", "str");
    if (cols.has("green")) words.push("green", "verde", "destreza", "dex");
    if (cols.has("blue")) words.push("blue", "azul", "inteligencia", "int");
    if (cols.size > 1) words.push("hybrid", "hibrido");
    return words;
  }

  function expandWordWithSynonyms(wordList) {
    const out = new Set();
    for (const w of wordList) {
      out.add(w);
      const peers = SYNONYM_MAP.get(w);
      if (peers) {
        for (const p of peers) out.add(p);
      }
    }
    return out;
  }

  function scoreTokenAgainstEntry(tok, data) {
    const {
      nameWords,
      metaWords,
      descWords,
      allWordsExpanded,
      nameRaw,
      metaRaw,
      descRaw,
    } = data;

    // 1. Exact word match
    if (nameWords.includes(tok)) return 160;
    if (metaWords.includes(tok)) return 95;
    if (descWords.includes(tok)) return 55;

    // 2. Prefix match (length >= 2)
    if (tok.length >= 2) {
      if (nameWords.some((w) => w.startsWith(tok))) return 120;
      if (metaWords.some((w) => w.startsWith(tok))) return 70;
      if (descWords.some((w) => w.startsWith(tok))) return 40;
    }

    // 3. Substring match (length >= 3)
    if (tok.length >= 3) {
      if (nameRaw.includes(tok)) return 90;
      if (metaRaw.includes(tok)) return 55;
      if (descRaw.includes(tok)) return 30;
    }

    // 4. Direct synonym expansion match (exact or prefix on >= 3 chars)
    const tokSyns = SYNONYM_MAP.get(tok);
    if (tokSyns) {
      for (const syn of tokSyns) {
        if (nameWords.includes(syn)) return 105;
        if (metaWords.includes(syn)) return 75;
        if (descWords.includes(syn)) return 45;
      }
      for (const syn of tokSyns) {
        if (syn.length >= 3) {
          if (nameRaw.includes(syn)) return 75;
          if (metaRaw.includes(syn)) return 50;
          if (descRaw.includes(syn)) return 28;
        }
      }
    }

    // Reverse check: entry words expand to this token
    if (allWordsExpanded.has(tok)) return 65;

    // 5. Bounded Damerau-Levenshtein typo tolerance
    const maxDist = maxTypoDistance(tok.length);
    if (maxDist > 0) {
      let best = 0;

      for (const w of nameWords) {
        if (w.length < 3) continue;
        const d = editDistance(tok, w, maxDist);
        if (d <= maxDist) {
          const s = d === 1 ? 88 : 66;
          if (s > best) best = s;
        }
      }
      if (best > 0) return best;

      for (const w of metaWords) {
        if (w.length < 3) continue;
        const d = editDistance(tok, w, maxDist);
        if (d <= maxDist) {
          const s = d === 1 ? 62 : 46;
          if (s > best) best = s;
        }
      }
      if (best > 0) return best;

      // Typo in a synonym term itself (e.g. "veeno" -> "veneno" -> "poison")
      for (const synTerm of ALL_SYNONYM_TERMS) {
        if (synTerm.length < 4) continue;
        const d = editDistance(tok, synTerm, maxDist);
        if (d <= maxDist) {
          const peers = SYNONYM_MAP.get(synTerm);
          if (allWordsExpanded.has(synTerm) || (peers && Array.from(peers).some((p) => allWordsExpanded.has(p)))) {
            const s = d === 1 ? 54 : 38;
            if (s > best) best = s;
          }
        }
      }
      if (best > 0) return best;

      for (const w of descWords) {
        if (w.length < 4) continue;
        const d = editDistance(tok, w, maxDist);
        if (d <= maxDist) {
          const s = d === 1 ? 34 : 22;
          if (s > best) best = s;
        }
      }
      if (best > 0) return best;
    }

    return 0;
  }

  function fuzzyScoreEntry(entry, query) {
    if (!entry) return 0;
    const q = normalizeSearch(query);
    if (!q) return 1;

    const nameEs = normalizeSearch(entry.nameEs);
    const nameEn = normalizeSearch(entry.nameEn);
    const name = normalizeSearch(entry.name);
    const idStr = normalizeSearch(String(entry.id || "").replace(/_/g, " "));

    let score = 0;

    // Strong whole-query bonuses on names
    if (q === nameEs || q === nameEn || q === name || q === idStr) {
      score += 1000;
    } else if (
      (nameEs && nameEs.startsWith(q)) ||
      (nameEn && nameEn.startsWith(q)) ||
      (name && name.startsWith(q))
    ) {
      score += 600;
    } else if (
      (nameEs && nameEs.includes(q)) ||
      (nameEn && nameEn.includes(q)) ||
      (name && name.includes(q))
    ) {
      score += 420;
    } else if (idStr && idStr.includes(q)) {
      score += 320;
    }

    const nameRaw = [nameEs, nameEn, name].filter(Boolean).join(" ");
    const nameWords = Array.from(new Set(tokenize(nameRaw)));

    const metaParts = [
      idStr,
      entry.category,
      entry.kind,
      entry.branchId,
      entry.branchEs,
      entry.branchEn,
      ...(entry.tags || []),
      ...(entry.weaponReq || []),
      ...(entry.damageTypes || []),
      ...collectColorKeywords(entry),
    ];
    if (Number(entry.spiritCost) > 0 || entry.kind === "spirit") {
      metaParts.push("spirit", "espiritu");
    }
    const metaRaw = normalizeSearch(metaParts.filter(Boolean).join(" "));
    const metaWords = Array.from(new Set(tokenize(metaRaw)));

    const descRaw = normalizeSearch(
      [
        entry.descEs,
        entry.descEn,
        entry.textEs,
        entry.textEn,
        entry.qualityStat && entry.qualityStat.textEs,
        entry.qualityStat && entry.qualityStat.textEn,
      ]
        .filter(Boolean)
        .join(" ")
    );
    const descWords = Array.from(new Set(tokenize(descRaw)));

    if (score === 0 && (metaRaw.includes(q) || descRaw.includes(q))) {
      score += metaRaw.includes(q) ? 180 : 90;
    }

    const qTokens = tokenize(q);
    if (qTokens.length === 0) return score;

    const allWordsExpanded = expandWordWithSynonyms([
      ...nameWords,
      ...metaWords,
      ...descWords,
    ]);

    const data = {
      nameWords,
      metaWords,
      descWords,
      allWordsExpanded,
      nameRaw,
      metaRaw,
      descRaw,
    };

    let tokenTotal = 0;
    for (const tok of qTokens) {
      const ts = scoreTokenAgainstEntry(tok, data);
      if (ts <= 0) {
        // Every query token must match (via exact, prefix, substring, synonym, or typo)
        return 0;
      }
      tokenTotal += ts;
    }

    // Small bonus for shorter exact-ish names when scores tie
    const lengthBonus = Math.max(0, 20 - Math.min(20, nameWords.length * 3));
    return Math.round(score + tokenTotal + lengthBonus);
  }

  const api = {
    normalizeSearch,
    formatName,
    formatStatText,
    matchesQuery,
    editDistance,
    expandSynonyms,
    fuzzyScoreEntry,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2I18n = api;
})(typeof window !== "undefined" ? window : globalThis);
