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

  const api = { normalizeSearch, formatName, formatStatText, matchesQuery };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2I18n = api;
})(typeof window !== "undefined" ? window : globalThis);
