(function (global) {
  "use strict";

  const SLOT_IDS = [
    "weapon1_main",
    "weapon1_off",
    "weapon2_main",
    "weapon2_off",
    "helmet",
    "body",
    "gloves",
    "boots",
    "amulet",
    "ring1",
    "ring2",
    "ring3",
    "belt",
    "life_flask",
    "mana_flask",
    "charm1",
    "charm2",
    "charm3",
  ];

  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function fromBase64Url(b64) {
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const norm = b64.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(norm);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function createEmptySlot() {
    return {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: null,
        uniqueId: null,
        implicits: [],
        prefixes: [],
        suffixes: [],
        runes: [],
        corrupted: false,
      },
      priorities: [],
    };
  }

  function createEmptyStage(overrides = {}) {
    const slots = {};
    for (const sid of SLOT_IDS) slots[sid] = createEmptySlot();
    const base = {
      id: overrides.id || `stage_${Date.now().toString(36)}`,
      name: overrides.name || "Endgame",
      l: 100,
      q: 24,
      am: 8,
      spBase: 100,
      notes: "",
      tree: {
        c: 4,
        a: "Shadow1",
        m: [],
        s1: [],
        s2: [],
        as: [],
        ac: {},
        vc: {},
        an: null,
      },
      gems: {
        mainSkillIdx: 0,
        groups: [],
      },
      items: {
        slots,
        jewels: [],
      },
    };
    return Object.assign(base, overrides);
  }

  function normalizeStage(rawStage, idx = 0) {
    const empty = createEmptyStage({
      id: (rawStage && rawStage.id) || `stage_${idx + 1}`,
      name: (rawStage && rawStage.name) || `Etapa ${idx + 1}`,
    });
    if (!rawStage || typeof rawStage !== "object") return empty;

    empty.l = Math.max(1, Math.min(100, Number(rawStage.l) || 100));
    empty.q = Math.max(0, Math.min(24, Number(rawStage.q) ?? 24));
    empty.am = Math.max(0, Math.min(8, Number(rawStage.am) ?? 8));
    empty.spBase = Math.max(0, Number(rawStage.spBase ?? 100));
    empty.notes = String(rawStage.notes || "");

    const t = rawStage.tree || {};
    empty.tree = {
      c: Number(t.c ?? 4),
      a: t.a !== undefined ? t.a : null,
      m: Array.isArray(t.m) ? t.m.map(String) : [],
      s1: Array.isArray(t.s1) ? t.s1.map(String) : [],
      s2: Array.isArray(t.s2) ? t.s2.map(String) : [],
      as: Array.isArray(t.as) ? t.as.map(String) : [],
      ac: t.ac && typeof t.ac === "object" ? Object.assign({}, t.ac) : {},
      vc: t.vc && typeof t.vc === "object" ? Object.assign({}, t.vc) : {},
      an: t.an ? String(t.an) : null,
    };

    const g = rawStage.gems || {};
    empty.gems = {
      mainSkillIdx: Math.max(0, Number(g.mainSkillIdx) || 0),
      groups: Array.isArray(g.groups)
        ? g.groups.map((grp, gIdx) => ({
            uid: grp.uid || `gem_${gIdx + 1}`,
            skillId: grp.skillId || "",
            lvl: Math.max(1, Math.min(40, Number(grp.lvl) || 20)),
            qual: Math.max(0, Math.min(30, Number(grp.qual) || 0)),
            sockets: Math.max(1, Math.min(5, Number(grp.sockets) || 3)),
            set: grp.set === "set1" || grp.set === "set2" ? grp.set : "both",
            enabled: grp.enabled !== false,
            source: grp.source || "gem",
            grantedBy: grp.grantedBy || null,
            supports: Array.isArray(grp.supports)
              ? grp.supports.map((s) =>
                  typeof s === "string"
                    ? { id: s, enabled: true }
                    : { id: s.id || "", enabled: s.enabled !== false }
                )
              : [],
          }))
        : [],
    };

    const it = rawStage.items || {};
    const rawSlots = it.slots || {};
    for (const sid of SLOT_IDS) {
      const s = rawSlots[sid];
      if (!s || typeof s !== "object") continue;
      const spec = s.specific || {};
      empty.items.slots[sid] = {
        mode: s.mode || "dual",
        specific: {
          rarity: spec.rarity || "rare",
          baseId: spec.baseId || null,
          uniqueId: spec.uniqueId || null,
          implicits: Array.isArray(spec.implicits) ? spec.implicits : [],
          prefixes: Array.isArray(spec.prefixes) ? spec.prefixes : [],
          suffixes: Array.isArray(spec.suffixes) ? spec.suffixes : [],
          runes: Array.isArray(spec.runes) ? spec.runes : [],
          corrupted: Boolean(spec.corrupted),
        },
        priorities: Array.isArray(s.priorities)
          ? s.priorities.map((p, pIdx) => ({
              rank: Number(p.rank) || pIdx + 1,
              statId: p.statId || null,
              label: p.label || "",
              estVal: p.estVal !== undefined ? p.estVal : null,
              note: p.note || "",
              fromUnique: Boolean(p.fromUnique || p.note === "unique" || p.note === "implicit"),
            }))
          : [],
      };
    }
    empty.items.jewels = Array.isArray(it.jewels)
      ? it.jewels.map((j, jIdx) => ({
          id: j.id || `jewel_${jIdx + 1}`,
          nodeId: j.nodeId ? String(j.nodeId) : "",
          rarity: j.rarity || "rare",
          baseId: j.baseId || "emerald_jewel",
          mods: Array.isArray(j.mods) ? j.mods : [],
        }))
      : [];

    return empty;
  }

  function normalizeBuildV2(parsed) {
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Payload de build inválido.");
    }

    // Transparent upgrade from v:1 passive-only code
    if (parsed.v === 1) {
      const stage = createEmptyStage({
        id: "stage_1",
        name: "Principal (Importada v1)",
        l: Math.max(1, Math.min(100, Number(parsed.l) || 100)),
        q: Math.max(0, Math.min(24, Number(parsed.q) ?? 24)),
        am: Math.max(0, Math.min(8, Number(parsed.am) ?? 8)),
        spBase: 100,
        tree: {
          c: Number(parsed.c ?? 4),
          a: parsed.a || null,
          m: Array.isArray(parsed.m) ? parsed.m.map(String) : [],
          s1: Array.isArray(parsed.s1) ? parsed.s1.map(String) : [],
          s2: Array.isArray(parsed.s2) ? parsed.s2.map(String) : [],
          as: Array.isArray(parsed.as) ? parsed.as.map(String) : [],
          ac: parsed.ac || {},
          vc: parsed.vc || {},
          an: parsed.an ? String(parsed.an) : null,
        },
      });
      return {
        v: 2,
        patch: "latest",
        activeStage: 0,
        meta: {
          n: (parsed.meta && parsed.meta.n) || "Build Importada (v1)",
          author: "",
          sk: (parsed.meta && parsed.meta.sk) || "",
          g: (parsed.meta && parsed.meta.g) || "full_build",
          nt: (parsed.meta && parsed.meta.nt) || "",
        },
        combatCfg: {
          enemyType: "boss",
          witherStacks: 10,
          necroticStacks: 20,
          enemyPoisoned: true,
          enemyAilmentCount: 1,
          lowLife: false,
          includeUnmetItems: true,
        },
        stages: [stage],
      };
    }

    if (parsed.v !== 2) {
      throw new Error("Versión de código de build no soportada (se esperaba v:1 o v:2).");
    }

    const stages =
      Array.isArray(parsed.stages) && parsed.stages.length > 0
        ? parsed.stages.map((st, idx) => normalizeStage(st, idx))
        : [createEmptyStage()];

    const activeStage = Math.max(
      0,
      Math.min(stages.length - 1, Number(parsed.activeStage) || 0)
    );

    const cfg = parsed.combatCfg || {};
    return {
      v: 2,
      patch: parsed.patch || "latest",
      activeStage,
      meta: {
        n: (parsed.meta && parsed.meta.n) || "Nueva Build PoE 2",
        author: (parsed.meta && parsed.meta.author) || "",
        sk: (parsed.meta && parsed.meta.sk) || "",
        g: (parsed.meta && parsed.meta.g) || "full_build",
        nt: (parsed.meta && parsed.meta.nt) || "",
      },
      combatCfg: {
        enemyType: cfg.enemyType || "boss",
        witherStacks: Math.max(0, Math.min(15, Number(cfg.witherStacks ?? 10))),
        necroticStacks: Math.max(0, Number(cfg.necroticStacks ?? 20)),
        enemyPoisoned: cfg.enemyPoisoned !== false,
        enemyAilmentCount: Math.max(0, Number(cfg.enemyAilmentCount ?? 1)),
        lowLife: Boolean(cfg.lowLife),
        includeUnmetItems: cfg.includeUnmetItems !== false,
      },
      stages,
    };
  }

  function isSlotEmpty(slot) {
    if (!slot || typeof slot !== "object") return true;
    const specific = slot.specific || {};
    const prefixes = Array.isArray(specific.prefixes) ? specific.prefixes : [];
    const suffixes = Array.isArray(specific.suffixes) ? specific.suffixes : [];
    const implicits = Array.isArray(specific.implicits) ? specific.implicits : [];
    const runes = Array.isArray(specific.runes) ? specific.runes : [];
    const priorities = Array.isArray(slot.priorities) ? slot.priorities : [];
    return (
      !specific.baseId &&
      !specific.uniqueId &&
      prefixes.length === 0 &&
      suffixes.length === 0 &&
      implicits.length === 0 &&
      runes.length === 0 &&
      priorities.length === 0
    );
  }

  function encodeBuildV2(buildObj) {
    const clean = normalizeBuildV2(buildObj);
    for (const st of clean.stages) {
      const compactSlots = {};
      const srcSlots = (st.items && st.items.slots) || {};
      for (const sid of SLOT_IDS) {
        if (!isSlotEmpty(srcSlots[sid])) compactSlots[sid] = srcSlots[sid];
      }
      st.items.slots = compactSlots;
    }
    return toBase64Url(JSON.stringify(clean));
  }

  function decodeAnyBuild(inputStr) {
    let raw = String(inputStr || "").trim();
    if (!raw) throw new Error("El código de build está vacío.");
    const idx = raw.indexOf("#build=");
    if (idx !== -1) raw = raw.slice(idx + 7).trim();

    let parsed = null;
    if (raw.startsWith("{")) {
      parsed = JSON.parse(raw);
    } else {
      parsed = JSON.parse(fromBase64Url(raw));
    }
    return normalizeBuildV2(parsed);
  }

  // Exact v1 passive codes from README_BUILD_SOMBRA.md for the default Sombra Assassin 2-stage preset
  const SOMBRA_ACT12_V1 =
    "eyJ2IjoxLCJjIjo0LCJhIjoiU2hhZG93MSIsImwiOjI5LCJxIjo0LCJhbSI6MCwibSI6WyI0NDY4MyIsIjEwMzY0IiwiNDI4NTciLCI3NTc2IiwiMzM4NjYiLCI0OTIyMCIsIjM2Nzc4IiwiMzY0NzkiLCIxMjkyNSIsIjYxMTk2IiwiMjEzMzYiLCI2Mjk4NCIsIjE1OTc1IiwiNDgxOTgiLCI1NjA0NSIsIjExNjA0IiwiMTcwODgiLCIxNjM4NyIsIjI0OTU4IiwiNDE4NzciLCIzMzQ2MyIsIjQ1MzA0IiwiNjA3OCIsIjYxMTE5IiwiNjM0MzEiXSwiczEiOltdLCJzMiI6W10sImFzIjpbIjUxNjIiXSwiYWMiOnsiMTE2MDQiOiIxNDkyNyIsIjE2Mzg3IjoiMTQ5MjciLCIxNzA4OCI6IjE0OTI3IiwiMjQ5NTgiOiIxNDkyNyIsIjMzNDYzIjoiMTQ5MjciLCI0MTg3NyI6IjE0OTI3IiwiNTYwNDUiOiIxNDkyNyIsIjYxMTk2IjoiMTQ5MjcifSwidmMiOnt9LCJhbiI6bnVsbCwibWV0YSI6eyJuIjoiU29tYnJhIEZ1bGwgRFBTIFZlbmVubyBSw6FwaWRvICsgQ2FyZ2FzIChBY3RvIDEtMikiLCJzayI6IkdvbHBlIGRlIFbDrWJvcmEgKENvcnJvc2nDs24gKyBWZW5lbm8gSW50ZW5zaWZpY2FkbykgKyBTYWx2YSBQZXN0aWxlbnRlIiwiZyI6ImZ1bGxfYnVpbGQiLCJudCI6IiJ9fQ";
  const SOMBRA_ENDGAME_V1 =
    "eyJ2IjoxLCJjIjo0LCJhIjoiU2hhZG93MSIsImwiOjk1LCJxIjoyNCwiYW0iOjgsIm0iOlsiNDQ2ODMiLCIxMDM2NCIsIjQyODU3IiwiNzU3NiIsIjMzODY2IiwiNDkyMjAiLCIzNjc3OCIsIjM2NDc5IiwiMTI5MjUiLCI2MTE5NiIsIjIxMzM2IiwiNjI5ODQiLCIxNTk3NSIsIjQ4MTk4IiwiMTQ3MjUiLCIzNDIzMyIsIjU2MDQ1IiwiMTE2MDQiLCIxNzA4OCIsIjE2Mzg3IiwiMjQ5NTgiLCI0MTg3NyIsIjMzNDYzIiwiNDUzMDQiLCI2MDc4IiwiNjExMTkiLCI2MzQzMSIsIjQ5OTk2IiwiMzIxODMiLCIxMjI1MyIsIjE0NjU4IiwiMjI1MTciLCIzMjg5NiIsIjQyOTU5IiwiMjY1OTgiLCIzMjcwMSIsIjI5NTE3IiwiNjUwMDkiLCIzNTY0NCIsIjQ1MTkzIiwiNDA4MyIsIjQzNjc3IiwiNTE3NDEiLCI1NjU1IiwiMTIyMzciLCI2NDY2NyIsIjQ0MzYwIiwiNTg5MTUiLCI0MDQ2MiIsIjQxMDE3IiwiMTQyNjIiLCIxNTY3MSIsIjE0MjY3IiwiMjg5NzYiLCIyMzM3NCIsIjI1MDAiLCI2MDMwIiwiMTU5ODYiLCI2MDUwNSIsIjI4MDUwIiwiMjEyODAiLCIzMDA0NyIsIjE4ODgyIiwiMjY3ODYiLCI0MjI1MCIsIjE2NDg0IiwiMTg5MjMiLCI2MTk3NiIsIjM2Mjk4IiwiODUxMCIsIjEzMDMwIiwiNTUiLCIyNDkyMiIsIjM0MjAxIiwiMjA5NTIiLCIxNzcwMiIsIjI3MjYyIiwiNDkxMTAiLCI1NDc0NiIsIjE0MzQzIiwiMTY3MDUiLCI0MjM3OSIsIjM0NjMiLCI0MzI4IiwiMzkxMDUiLCIzMjk4NCIsIjMzMzg3IiwiMzM3NTUiLCI1NTk4MiIsIjQ4NzczIiwiMjc3MDUiLCIyNTgyIiwiNTY4NDciLCIyODgzNSIsIjQzMDg4IiwiMTk4MDgiLCIzMDY5NSIsIjQwOTE4IiwiMTc3MyIsIjUxMjEzIiwiNDI3NTAiLCIzNzY5MSIsIjU2NDUzIiwiNTA2MzUiLCIyNTk3MSIsIjU3ODIxIiwiMzE3NjUiLCI1OTUzOCIsIjQ3OTc2IiwiMTQ0NDYiLCI1ODAyMiIsIjUxODYiLCI2ODAwIiwiMzI0MzgiLCI1NTE0OSIsIjQxODg2IiwiOTY2MyIsIjE5MzU5IiwiNTIyNDUiXSwiczEiOltdLCJzMiI6W10sImFzIjpbIjUxNjIiLCI0MjU5NiIsIjIyMDUwIiwiNDkxNTkiLCIxMjc5OSIsIjM2NDYwIiwiMjkzMDciLCIzMzIxNSIsIjIwMTU5Il0sImFjIjp7IjI1ODIiOiIxNDkyNyIsIjM0NjMiOiIxNDkyNyIsIjQzMjgiOiI1NzAyMiIsIjExNjA0IjoiNTcwMjIiLCIxMjI1MyI6IjU3MDIyIiwiMTQyNjIiOiI1NzAyMiIsIjE0MjY3IjoiMjYyOTciLCIxNDQ0NiI6IjU3MDIyIiwiMTQ2NTgiOiIxNDkyNyIsIjE1NjcxIjoiMTQ5MjciLCIxNjM4NyI6IjI2Mjk3IiwiMTY0ODQiOiIyNjI5NyIsIjE2NzA1IjoiMTQ5MjciLCIxNzA4OCI6IjE0OTI3IiwiMTc3MDIiOiI1NzAyMiIsIjE4ODgyIjoiMTQ5MjciLCIxODkyMyI6IjE0OTI3IiwiMjA5NTIiOiIxNDkyNyIsIjIxMjgwIjoiMTQ5MjciLCIyNDkyMiI6IjE0OTI3IiwiMjQ5NTgiOiIxNDkyNyIsIjI2NTk4IjoiMjYyOTciLCIyNjc4NiI6IjU3MDIyIiwiMjc3MDUiOiIyNjI5NyIsIjI4MDUwIjoiNTcwMjIiLCIyOTUxNyI6IjU3MDIyIiwiMzAwNDciOiIyNjI5NyIsIjMxNzY1IjoiMTQ5MjciLCIzMjE4MyI6IjE0OTI3IiwiMzI3MDEiOiIxNDkyNyIsIjMzNDYzIjoiMTQ5MjciLCIzNDIwMSI6IjI2Mjk3IiwiNDEwMTciOiIxNDkyNyIsIjQxODc3IjoiNTcwMjIiLCI0MjI1MCI6IjE0OTI3IiwiNDIzNzkiOiIyNjI5NyIsIjQ3OTc2IjoiMTQ5MjciLCI0ODc3MyI6IjE0OTI3IiwiNDk5OTYiOiIyNjI5NyIsIjUxNzQxIjoiMjYyOTciLCI1NjA0NSI6IjE0OTI3IiwiNTc4MjEiOiI1NzAyMiIsIjU5NTM4IjoiMjYyOTciLCI2MDUwNSI6IjE0OTI3IiwiNjExOTYiOiIxNDkyNyIsIjYxOTc2IjoiNTcwMjIiLCI2NTAwOSI6IjE0OTI3In0sInZjIjp7fSwiYW4iOiIzNDQ3MyIsIm1ldGEiOnsibiI6IlNvbWJyYSBBc3Nhc3NpbiBMZXRoYWwgVmVub20gKzkyJSBGYXN0ZXIgKEZ1bGwgRFBTIE5lY3LDs3RpY28pIiwic2siOiJHb2xwZSBkZSBWw61ib3JhIChWZW5lbm8gTW9ydGFsICsgQWZsaWNjacOzbiBWZWxveiArIENvcnJvc2nDs24gKyBBdGFxdWVzIFLDoXBpZG9zKSArIFNhbHZhIFBlc3RpbGVudGUgKyBIZXJhbGRvIGRlIGxhIFBsYWdhIiwiZyI6ImZ1bGxfYnVpbGQiLCJudCI6IiJ9fQ";

  function createDefaultSombraBuild() {
    const act12Tree = decodeAnyBuild(SOMBRA_ACT12_V1).stages[0];
    const endTree = decodeAnyBuild(SOMBRA_ENDGAME_V1).stages[0];

    act12Tree.id = "act1_2";
    act12Tree.name = "Acto 1–2 (24 pts)";
    act12Tree.spBase = 30;
    act12Tree.notes =
      "Acto 1–2: priorizar Golpe de Víbora + Salva Pestilente + Portador de la Plaga (30 Espíritu). Al sacar Lethal Venom en Acto 2 cambiar Veneno Intensificado por Veneno mortífero I + Aflicción veloz I.";
    act12Tree.gems = {
      mainSkillIdx: 0,
      groups: [
        {
          uid: "g_viper_a1",
          skillId: "viper_strike",
          lvl: 7,
          qual: 0,
          sockets: 3,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [
            { id: "deadly_poison_1", enabled: true },
            { id: "swift_affliction_1", enabled: true },
            { id: "corrosion", enabled: true },
          ],
        },
        {
          uid: "g_pest_a1",
          skillId: "pestilent_volley",
          lvl: 6,
          qual: 0,
          sockets: 3,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [
            { id: "magnified_area_1", enabled: true },
            { id: "bursting_plague", enabled: true },
            { id: "acceleration", enabled: true },
          ],
        },
        {
          uid: "g_plague_a1",
          skillId: "plague_bearer",
          lvl: 6,
          qual: 0,
          sockets: 2,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [{ id: "magnified_area_1", enabled: true }],
        },
      ],
    };
    act12Tree.items.slots.weapon1_main = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "glass_shank",
        uniqueId: null,
        implicits: [{ statId: "imp_crit_chance", val: 20 }],
        prefixes: [
          { statId: "local_phys_pct", val: 55 },
          { statId: "local_flat_phys", val: [6, 12] },
        ],
        suffixes: [{ statId: "local_aps_pct", val: 12 }],
        runes: ["iron_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "local_flat_phys", label: "Daño Físico Plano", estVal: null },
        { rank: 2, statId: "local_phys_pct", label: "% Daño Físico", estVal: null },
        { rank: 3, statId: "local_aps_pct", label: "Velocidad de Ataque", estVal: null },
      ],
    };

    endTree.id = "endgame";
    endTree.name = "Endgame (118/118 + 8/8)";
    endTree.spBase = 100;
    endTree.notes =
      "Rotación Endgame: mantener activos Portador de la Plaga (30), Heraldo de la Plaga (30) y Danza Fantasmal (30) [90 Espíritu]. Contra jefes: Marca del Asesino (gratis por Marked for Death) + Golpe de Víbora para acumular Venenos Necróticos (+92% más rápido) y Wither automático via Instilled Venom; explotar Plague Nova al 100%.";
    endTree.gems = {
      mainSkillIdx: 0,
      groups: [
        {
          uid: "g_viper_end",
          skillId: "viper_strike",
          lvl: 20,
          qual: 20,
          sockets: 5,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [
            { id: "deadly_poison_2", enabled: true },
            { id: "swift_affliction_1", enabled: true },
            { id: "rapid_attacks_2", enabled: true },
            { id: "corrosion", enabled: true },
            { id: "comorbidity", enabled: true },
          ],
        },
        {
          uid: "g_pest_end",
          skillId: "pestilent_volley",
          lvl: 20,
          qual: 20,
          sockets: 5,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [
            { id: "magnified_area_2", enabled: true },
            { id: "acceleration", enabled: true },
            { id: "vicious_projectiles", enabled: true },
            { id: "concentrated_effect", enabled: true },
            { id: "chaos_infusion", enabled: true },
          ],
        },
        {
          uid: "g_plague_end",
          skillId: "plague_bearer",
          lvl: 20,
          qual: 20,
          sockets: 3,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [
            { id: "magnified_area_2", enabled: true },
            { id: "bursting_plague", enabled: true },
          ],
        },
        {
          uid: "g_herald_end",
          skillId: "herald_of_plague",
          lvl: 20,
          qual: 20,
          sockets: 2,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [{ id: "magnified_area_1", enabled: true }],
        },
        {
          uid: "g_ghost_end",
          skillId: "ghost_dance",
          lvl: 20,
          qual: 20,
          sockets: 2,
          set: "both",
          enabled: true,
          source: "gem",
          supports: [],
        },
      ],
    };

    endTree.items.slots.weapon1_main = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "expert_poignard",
        uniqueId: null,
        implicits: [{ statId: "imp_crit_chance", val: 30 }],
        prefixes: [
          { statId: "local_phys_pct", val: 145 },
          { statId: "local_flat_phys", val: [24, 44] },
          { statId: "local_flat_chaos", val: [20, 38] },
        ],
        suffixes: [
          { statId: "local_aps_pct", val: 24 },
          { statId: "plus_melee_lvl", val: 3 },
          { statId: "poison_mag", val: 32 },
        ],
        runes: ["iron_rune", "iron_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "local_flat_phys", label: "Daño Físico Plano", estVal: null },
        { rank: 2, statId: "local_phys_pct", label: "% Daño Físico Local", estVal: null },
        { rank: 3, statId: "local_flat_chaos", label: "Daño de Caos Plano", estVal: null },
        { rank: 4, statId: "local_aps_pct", label: "Velocidad de Ataque", estVal: null },
        { rank: 5, statId: "plus_melee_lvl", label: "+Nivel Habilidades Melee", estVal: null },
      ],
    };
    endTree.items.slots.boots = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "expert_boots_ev_es",
        uniqueId: null,
        implicits: [],
        prefixes: [
          { statId: "move_speed", val: 30 },
          { statId: "flat_life", val: 95 },
          { statId: "local_def_pct", val: 85 },
        ],
        suffixes: [
          { statId: "fire_res", val: 38 },
          { statId: "cold_res", val: 36 },
          { statId: "chaos_res", val: 22 },
        ],
        runes: ["storm_rune", "desert_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "move_speed", label: "Velocidad de Movimiento (30–35%)", estVal: null },
        { rank: 2, statId: "flat_life", label: "Vida Máxima", estVal: null },
        { rank: 3, statId: "fire_res", label: "Resistencias Elementales / Caos", estVal: null },
      ],
    };
    endTree.items.slots.body = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "expert_body_ev_es",
        uniqueId: null,
        implicits: [],
        prefixes: [
          { statId: "flat_life", val: 120 },
          { statId: "local_def_pct", val: 100 },
          { statId: "local_flat_es", val: 85 },
        ],
        suffixes: [
          { statId: "fire_res", val: 40 },
          { statId: "lightning_res", val: 42 },
          { statId: "chaos_res", val: 24 },
        ],
        runes: ["iron_rune", "glacial_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "local_def_pct", label: "Base Híbrida Evasión + ES", estVal: null },
        { rank: 2, statId: "flat_spirit", label: "+Espíritu (si falta para 90+)", estVal: null },
        { rank: 3, statId: "flat_life", label: "Vida Máxima + Resistencias", estVal: null },
      ],
    };
    endTree.items.slots.helmet = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "expert_hood_ev_es",
        uniqueId: null,
        implicits: [],
        prefixes: [
          { statId: "flat_life", val: 90 },
          { statId: "local_def_pct", val: 80 },
        ],
        suffixes: [
          { statId: "cold_res", val: 38 },
          { statId: "lightning_res", val: 36 },
          { statId: "int", val: 28 },
        ],
        runes: ["iron_rune", "iron_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "flat_life", label: "Vida + Evasión/ES", estVal: null },
        { rank: 2, statId: "cold_res", label: "Resistencias", estVal: null },
      ],
    };
    endTree.items.slots.gloves = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "expert_gloves_ev_es",
        uniqueId: null,
        implicits: [],
        prefixes: [
          { statId: "flat_phys_to_attacks", val: [11, 19] },
          { statId: "flat_life", val: 80 },
        ],
        suffixes: [
          { statId: "atk_spd", val: 14 },
          { statId: "plus_melee_lvl", val: 2 },
          { statId: "fire_res", val: 32 },
        ],
        runes: ["iron_rune", "iron_rune"],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "atk_spd", label: "Velocidad de Ataque", estVal: null },
        { rank: 2, statId: "plus_melee_lvl", label: "+Nivel Melee", estVal: null },
        { rank: 3, statId: "flat_phys_to_attacks", label: "Daño Físico Plano a Ataques", estVal: null },
      ],
    };
    endTree.items.slots.amulet = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "solar_amulet",
        uniqueId: null,
        implicits: [{ statId: "flat_spirit", val: 15 }],
        prefixes: [
          { statId: "flat_spirit", val: 35 },
          { statId: "flat_life", val: 90 },
          { statId: "chaos_dmg_pct", val: 35 },
        ],
        suffixes: [
          { statId: "plus_chaos_lvl", val: 2 },
          { statId: "all_ele_res", val: 15 },
          { statId: "all_attr", val: 18 },
        ],
        runes: [],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "flat_spirit", label: "+Espíritu (llegar a 90)", estVal: null },
        { rank: 2, statId: "plus_chaos_lvl", label: "+Nivel Habilidades de Caos / Melee", estVal: null },
        { rank: 3, statId: "flat_life", label: "Vida Máxima + Resistencias", estVal: null },
      ],
    };
    endTree.items.slots.ring1 = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "amethyst_ring",
        uniqueId: null,
        implicits: [{ statId: "chaos_res", val: 13 }],
        prefixes: [
          { statId: "flat_phys_to_attacks", val: [10, 18] },
          { statId: "flat_life", val: 85 },
        ],
        suffixes: [
          { statId: "fire_res", val: 34 },
          { statId: "lightning_res", val: 34 },
          { statId: "dex", val: 28 },
        ],
        runes: [],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "flat_phys_to_attacks", label: "Daño Físico/Caos a Ataques", estVal: null },
        { rank: 2, statId: "flat_life", label: "Vida Máxima", estVal: null },
        { rank: 3, statId: "chaos_res", label: "Resistencias", estVal: null },
      ],
    };
    endTree.items.slots.ring2 = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "prismatic_ring",
        uniqueId: null,
        implicits: [{ statId: "all_ele_res", val: 10 }],
        prefixes: [
          { statId: "flat_chaos_to_attacks", val: [14, 24] },
          { statId: "flat_life", val: 80 },
        ],
        suffixes: [
          { statId: "cold_res", val: 36 },
          { statId: "chaos_res", val: 22 },
          { statId: "atk_spd", val: 10 },
        ],
        runes: [],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "flat_chaos_to_attacks", label: "Daño Caos/Físico a Ataques", estVal: null },
        { rank: 2, statId: "atk_spd", label: "Velocidad de Ataque", estVal: null },
      ],
    };
    endTree.items.slots.belt = {
      mode: "dual",
      specific: {
        rarity: "rare",
        baseId: "fine_belt",
        uniqueId: null,
        implicits: [],
        prefixes: [
          { statId: "flat_life", val: 105 },
          { statId: "flat_mana", val: 65 },
        ],
        suffixes: [
          { statId: "str", val: 32 },
          { statId: "fire_res", val: 30 },
          { statId: "cold_res", val: 28 },
        ],
        runes: [],
        corrupted: false,
      },
      priorities: [
        { rank: 1, statId: "flat_life", label: "Vida Máxima", estVal: null },
        { rank: 2, statId: "str", label: "+Fuerza / Resistencias", estVal: null },
      ],
    };
    endTree.items.slots.life_flask = {
      mode: "specific",
      specific: { rarity: "magic", baseId: "ultimate_life_flask", uniqueId: null, implicits: [], prefixes: [{ statId: "flask_inc_rec", val: 45 }], suffixes: [], runes: [], corrupted: false },
      priorities: [],
    };
    endTree.items.slots.mana_flask = {
      mode: "specific",
      specific: { rarity: "magic", baseId: "ultimate_mana_flask", uniqueId: null, implicits: [], prefixes: [{ statId: "flask_inc_rec", val: 45 }], suffixes: [], runes: [], corrupted: false },
      priorities: [],
    };
    endTree.items.slots.charm1 = {
      mode: "specific",
      specific: { rarity: "magic", baseId: "thawing_charm", uniqueId: null, implicits: [], prefixes: [{ statId: "charm_inc_dur", val: 30 }], suffixes: [], runes: [], corrupted: false },
      priorities: [],
    };
    endTree.items.slots.charm2 = {
      mode: "specific",
      specific: { rarity: "magic", baseId: "amethyst_charm", uniqueId: null, implicits: [], prefixes: [{ statId: "charm_inc_dur", val: 30 }], suffixes: [], runes: [], corrupted: false },
      priorities: [],
    };

    return {
      v: 2,
      patch: "latest",
      activeStage: 1,
      meta: {
        n: "Sombra Assassin Lethal Venom +92% Faster (Veneno Necrótico)",
        author: "PoE 2 Build Planner",
        sk: "Golpe de Víbora + Salva Pestilente + Portador/Heraldo de la Plaga",
        g: "full_build",
        nt: "Build de referencia PoE 2 basada en Lethal Venom + Veneno Rápido (+92%) + Veneno Necrótico de 16s fijos.",
      },
      combatCfg: {
        enemyType: "boss",
        witherStacks: 10,
        necroticStacks: 25,
        enemyPoisoned: true,
        enemyAilmentCount: 2,
        lowLife: false,
        includeUnmetItems: true,
      },
      stages: [act12Tree, endTree],
    };
  }

  const api = {
    SLOT_IDS,
    toBase64Url,
    fromBase64Url,
    createEmptySlot,
    createEmptyStage,
    normalizeStage,
    normalizeBuildV2,
    encodeBuildV2,
    decodeAnyBuild,
    createDefaultSombraBuild,
    SOMBRA_ACT12_V1,
    SOMBRA_ENDGAME_V1,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.Poe2CodecV2 = api;
})(typeof window !== "undefined" ? window : globalThis);
