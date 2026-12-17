"use strict";

function decodeHtmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(li|p|div|h1|h2|h3|h4|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .trim();
}

function extractPatchThreadsFromForumHtml(html, baseOrigin = "https://www.pathofexile.com") {
  const threads = [];
  const regex = /<a[^>]+href="(\/forum\/view-thread\/\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  const seen = new Set();
  while ((m = regex.exec(String(html || ""))) !== null) {
    const href = m[1];
    const title = stripTags(m[2]).replace(/\s+/g, " ").trim();
    if (!title || seen.has(href)) continue;
    const low = title.toLowerCase();
    if (
      low.includes("patch notes") ||
      low.includes("notas del parche") ||
      low.includes("0.1.") ||
      low.includes("0.2.") ||
      low.includes("0.3.") ||
      low.includes("0.4.") ||
      low.includes("1.0.") ||
      low.includes("hotfix") ||
      low.includes("content update")
    ) {
      seen.add(href);
      threads.push({
        title,
        url: href.startsWith("http") ? href : `${baseOrigin}${href}`,
      });
    }
  }
  return threads;
}

function classifyChangeCategory(sectionHeading, line) {
  const sec = String(sectionHeading || "").toLowerCase();
  const txt = String(line || "").toLowerCase();
  if (sec.includes("support") || sec.includes("asistencia") || txt.includes("support gem") || txt.includes("gema de asistencia")) {
    return "supports";
  }
  if (sec.includes("passive") || sec.includes("ascend") || sec.includes("pasiva") || txt.includes("keystone") || txt.includes("notable") || txt.includes("ascendancy")) {
    return "passives";
  }
  if (sec.includes("skill") || sec.includes("gem") || sec.includes("habilidad") || txt.includes("spirit reservation") || txt.includes("mana cost")) {
    return "skills";
  }
  if (sec.includes("unique") || sec.includes("item") || sec.includes("equipo") || sec.includes("objeto") || txt.includes("unique") || txt.includes("base")) {
    return "items";
  }
  return "general";
}

function extractEntityAndDelta(line) {
  const clean = String(line || "").trim();
  const delta = {};

  // Match patterns like "Viper Strike: now deals 185% Attack Damage (previously 160%)"
  // or "Lethal Venom now causes Poisons to deal Damage 35% faster (previously 30%)"
  let entity = null;
  const colonIdx = clean.indexOf(":");
  if (colonIdx > 2 && colonIdx < 48) {
    entity = clean.slice(0, colonIdx).trim();
  } else {
    const capMatch = clean.match(/^([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ' -]{2,36}?)\s+(?:now|no longer|has|ahora|ya no|otorga)\b/);
    if (capMatch) entity = capMatch[1].trim();
  }

  const spiritMatch = clean.match(/Spirit\s+(?:cost|reservation)\s+(?:is\s+now|to)\s+(\d+)/i);
  if (spiritMatch) delta.spiritCost = Number(spiritMatch[1]);

  const attackDmgMatch = clean.match(/deals?\s+(\d+(?:\.\d+)?)%\s+(?:of\s+base\s+)?Attack Damage/i);
  if (attackDmgMatch) delta.attackDamagePct = Number(attackDmgMatch[1]);

  const fasterMatch = clean.match(/(?:deal\s+Damage|faster)\s+(\d+(?:\.\d+)?)%\s+faster/i);
  if (fasterMatch) delta.fasterPct = Number(fasterMatch[1]);

  return { entity, delta: Object.keys(delta).length > 0 ? delta : null };
}

function parsePatchNotesHtml(html, title = "Patch Notes", url = "") {
  const rawHtml = String(html || "");
  // Isolate first OP post content if forum page HTML
  let postHtml = rawHtml;
  const contentMatch = rawHtml.match(/<div class="content"[^>]*>([\s\S]*?)<\/div>\s*(?:<\/td>|<div class="clear")/i);
  if (contentMatch) {
    postHtml = contentMatch[1];
  }

  const text = stripTags(postHtml);
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length >= 6);

  const changelog = [];
  const deltas = {};
  let currentSection = "General";

  for (const line of lines) {
    if (line.length < 60 && !line.endsWith(".") && !line.includes("previously") && (line.endsWith(":") || /^[A-ZÁÉÍÓÚÑ0-9 ,/&()-]+$/.test(line) || /^(Skill|Support|Passive|Item|Unique|Class|Ascendancy|Cambios|Habilidades|Pasivas|Objetos)/i.test(line))) {
      currentSection = line.replace(/:$/, "");
      continue;
    }
    const category = classifyChangeCategory(currentSection, line);
    const { entity, delta } = extractEntityAndDelta(line);
    const entry = {
      id: `chg_${changelog.length + 1}`,
      section: currentSection,
      category,
      entity: entity || null,
      text: line,
    };
    changelog.push(entry);
    if (entity && delta) {
      deltas[entity.toLowerCase()] = delta;
    }
  }

  const verMatch = String(title).match(/\b(\d+\.\d+\.\d+[a-z]?)\b/i);
  return {
    patchVersion: verMatch ? verMatch[1] : title.slice(0, 40),
    patchTitle: title,
    patchUrl: url,
    changelog: changelog.slice(0, 600),
    deltas,
  };
}

function normalizeText(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function detectBuildImpact(buildObj, changelog, catalog, treeData) {
  if (!buildObj || !Array.isArray(changelog) || changelog.length === 0) return [];
  const impacts = [];
  const seenKey = new Set();

  for (const stage of buildObj.stages || []) {
    const watchTerms = [];

    // 1. Passive Tree nodes (notables, keystones, ascendancy, anoint)
    if (stage.tree && treeData && treeData.nodes) {
      const allIds = [
        ...(stage.tree.m || []),
        ...(stage.tree.s1 || []),
        ...(stage.tree.s2 || []),
        ...(stage.tree.as || []),
      ];
      if (stage.tree.an) allIds.push(stage.tree.an);
      for (const nid of allIds) {
        const node = treeData.nodes[String(nid)];
        if (node && node.name && (node.isNotable || node.isKeystone || node.ascendancyId)) {
          watchTerms.push({ category: "Árbol / Ascendencia", name: node.name });
        }
      }
    }

    // 2. Skill Gems & Support Gems
    for (const grp of (stage.gems && stage.gems.groups) || []) {
      const skill = catalog && catalog.getSkill ? catalog.getSkill(grp.skillId) : null;
      if (skill) {
        if (skill.nameEn) watchTerms.push({ category: "Gema Activa/Espíritu", name: skill.nameEn });
        if (skill.nameEs && skill.nameEs !== skill.nameEn) watchTerms.push({ category: "Gema Activa/Espíritu", name: skill.nameEs });
      }
      for (const sup of grp.supports || []) {
        const sObj = catalog && catalog.getSupport ? catalog.getSupport(sup.id) : null;
        if (sObj) {
          if (sObj.nameEn) watchTerms.push({ category: "Gema de Asistencia", name: sObj.nameEn });
          if (sObj.nameEs && sObj.nameEs !== sObj.nameEn) watchTerms.push({ category: "Gema de Asistencia", name: sObj.nameEs });
        }
      }
    }

    // 3. Specific Items & Uniques
    const slots = (stage.items && stage.items.slots) || {};
    for (const slot of Object.values(slots)) {
      if (!slot || !slot.specific) continue;
      if (slot.specific.uniqueId && catalog && catalog.getUniqueItem) {
        const u = catalog.getUniqueItem(slot.specific.uniqueId);
        if (u) {
          if (u.nameEn) watchTerms.push({ category: "Ítem Único", name: u.nameEn });
          if (u.nameEs && u.nameEs !== u.nameEn) watchTerms.push({ category: "Ítem Único", name: u.nameEs });
        }
      }
      if (slot.specific.baseId && catalog && catalog.getBaseItem) {
        const b = catalog.getBaseItem(slot.specific.baseId);
        if (b && b.nameEn) watchTerms.push({ category: "Base de Ítem", name: b.nameEn });
      }
    }

    for (const chg of changelog) {
      const normChg = normalizeText(chg.text);
      for (const term of watchTerms) {
        const normTerm = normalizeText(term.name);
        if (normTerm.length < 4) continue;
        // Require word boundary-like match so short words don't false-positive
        const escaped = normTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
        if (re.test(normChg)) {
          const uniq = `${stage.name}|${term.name}|${chg.text}`;
          if (!seenKey.has(uniq)) {
            seenKey.add(uniq);
            impacts.push({
              stageId: stage.id,
              stageName: stage.name,
              elementCategory: term.category,
              elementName: term.name,
              patchCategory: chg.category,
              changeText: chg.text,
            });
          }
        }
      }
    }
  }

  return impacts;
}

module.exports = {
  extractPatchThreadsFromForumHtml,
  parsePatchNotesHtml,
  detectBuildImpact,
  stripTags,
};
