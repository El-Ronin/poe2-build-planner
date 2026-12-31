"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const rootDir = path.dirname(__dirname);

// Load core & tree modules
const treeData = JSON.parse(
  fs.readFileSync(path.join(rootDir, "poe2-skilltree-export-main", "data.json"), "utf8")
);
const { PlannerEngine } = require(path.join(rootDir, "web", "app.js"));
const seedCatalog = require(path.join(rootDir, "web", "data", "poe2-seed-catalog.js"));
const { CatalogManager } = require(path.join(rootDir, "web", "core", "catalog-manager.js"));
const itemEngine = require(path.join(rootDir, "web", "core", "item-engine.js"));
const gemEngine = require(path.join(rootDir, "web", "core", "gem-engine.js"));
const gemFilter = require(path.join(rootDir, "web", "core", "gem-filter.js"));
const codec = require(path.join(rootDir, "web", "core", "codec-v2.js"));
const calcEngine = require(path.join(rootDir, "web", "core", "calc-engine.js"));
const validator = require(path.join(rootDir, "web", "core", "validator-engine.js"));
const { BuildPlannerAPI } = require(path.join(rootDir, "web", "core", "build-api.js"));
const { DesktopStorage } = require(path.join(rootDir, "desktop", "storage.js"));
const { assertAllowedGggUrl } = require(path.join(rootDir, "desktop", "updater", "ggg-client.js"));
const { assertAllowedRepoUrl, compareSemver } = require(path.join(rootDir, "desktop", "updater", "app-updater.js"));
const { parsePatchNotesHtml, detectBuildImpact } = require(path.join(rootDir, "desktop", "updater", "patch-parser.js"));
const { pairTradeItemsEnEs } = require(path.join(rootDir, "desktop", "updater", "sync-service.js"));

function run() {
  const catalog = new CatalogManager(seedCatalog, null);
  const treeEngine = new PlannerEngine(treeData);
  const api = new BuildPlannerAPI(treeEngine, catalog);

  // 1. Backward Compatibility (v1 -> v2) with both Sombra codes from README_BUILD_SOMBRA.md
  console.log("1. Testing v1 -> v2 backward compatibility...");
  const v1Act12 = codec.decodeAnyBuild(codec.SOMBRA_ACT12_V1);
  assert.strictEqual(v1Act12.v, 2);
  assert.strictEqual(v1Act12.stages[0].tree.c, 4);
  assert.strictEqual(v1Act12.stages[0].tree.a, "Shadow1");
  assert.strictEqual(v1Act12.stages[0].tree.m.length, 25); // 24 pts + start node

  const v1End = codec.decodeAnyBuild(codec.SOMBRA_ENDGAME_V1);
  assert.strictEqual(v1End.stages[0].tree.an, "34473");
  assert.strictEqual(v1End.stages[0].tree.m.length, 119); // 118 pts + start node
  assert.strictEqual(v1End.stages[0].tree.as.length, 9); // 8 asc + start node

  // 2. Default Sombra 2-stage preset + PoB Calc Engine
  console.log("2. Testing Default Sombra Assassin preset & PoB Calc Engine...");
  const sombra = codec.createDefaultSombraBuild();
  assert.strictEqual(sombra.stages.length, 2);
  const evEnd = api.evaluateStage(sombra, 1, "set1");
  assert.strictEqual(evEnd.calc.mechanics.lethalVenom, true);
  assert.strictEqual(evEnd.calc.mechanics.agonisingCalamityActive, true);
  assert.strictEqual(evEnd.calc.mainSkillDps.fasterPoisonTotal, 92, "Expected +92% Faster Poison");
  assert.ok(evEnd.calc.mainSkillDps.totalDps > 0, "Expected positive Total DPS");
  assert.ok(evEnd.calc.mainSkillDps.necroticTotalDps > 0, "Expected positive Necrotic Poison DPS");
  assert.strictEqual(evEnd.calc.spirit.reservedSet1, 90, "Expected 90 Spirit reserved (Plague Bearer + Herald + Ghost Dance)");
  assert.ok(evEnd.calc.spirit.max >= 150, "Expected >= 150 Max Spirit with Solar Amulet + Campaign");
  assert.strictEqual(evEnd.validation.issues.length, 0, `Unexpected Sombra validation issues: ${JSON.stringify(evEnd.validation.issues)}`);

  // 3. Full v2 Round-Trip & Programmatic API
  console.log("3. Testing full v2 Base64URL round-trip & BuildPlannerAPI...");
  const custom = api.createBuild("Custom Test Build");
  const st = custom.stages[0];
  st.l = 50;
  st.spBase = 60;
  api.addSkillGroup(st, { skillId: "viper_strike", lvl: 12, qual: 10, sockets: 3, set: "set1", supports: ["deadly_poison_1", "corrosion"] });
  api.setSlotPriorities(st, "boots", [{ statId: "move_speed", label: "Velocidad de Movimiento", estVal: 25 }]);
  api.setSlotSpecificItem(st, "weapon1_main", { rarity: "rare", baseId: "glass_shank", prefixes: [{ statId: "local_phys_pct", val: 50 }] });
  const encodedV2 = api.toCode(custom);
  const decodedV2 = api.loadFromCode(encodedV2);
  assert.strictEqual(decodedV2.meta.n, "Custom Test Build");
  assert.strictEqual(decodedV2.stages[0].gems.groups[0].skillId, "viper_strike");
  assert.strictEqual(decodedV2.stages[0].items.slots.boots.priorities[0].estVal, 25);
  assert.strictEqual(decodedV2.stages[0].items.slots.weapon1_main.specific.baseId, "glass_shank");

  // 4. Non-Blocking Red-Dot Validator checks
  console.log("4. Testing non-blocking red-dot validation rules...");
  const testBuild = api.createBuild("Validator Test");
  const vst = testBuild.stages[0];
  vst.l = 80;
  vst.spBase = 60;
  vst.tree = { c: 4, a: "Shadow1", m: ["44683"], s1: [], s2: [], as: ["5162"], ac: {}, vc: {}, an: null };
  // Equip Mace requiring 145 STR on a 7 STR Shadow (MUST NOT BLOCK, MUST EMIT RED DOT)
  api.setSlotSpecificItem(vst, "weapon1_main", { rarity: "rare", baseId: "expert_mace_1h" });
  let evVal = api.evaluateStage(testBuild, 0, "set1");
  const strIssue = evVal.validation.issues.find((i) => i.id === "item_str_weapon1_main");
  assert.ok(strIssue && strIssue.detail.includes("Fuerza") && strIssue.detail.includes("145"), "Expected STR red-dot issue");

  // Add +150 STR via priorities on Belt/Amulet -> red dot resolves!
  api.setSlotPriorities(vst, "belt", [{ statId: "str", label: "+150 STR", estVal: 150 }]);
  evVal = api.evaluateStage(testBuild, 0, "set1");
  assert.strictEqual(evVal.validation.issues.filter((i) => i.id === "item_str_weapon1_main").length, 0, "Cross-item STR should clear red-dot");

  // Spirit overflow check (90 reserved > 60 max)
  api.addSkillGroup(vst, { skillId: "plague_bearer", lvl: 10, set: "set1" });
  api.addSkillGroup(vst, { skillId: "herald_of_plague", lvl: 10, set: "set1" });
  api.addSkillGroup(vst, { skillId: "ghost_dance", lvl: 10, set: "set1" });
  evVal = api.evaluateStage(testBuild, 0, "set1");
  assert.ok(evVal.validation.issues.some((i) => i.id === "spirit_over_set1"), "Expected Spirit overflow red-dot");

  // Incompatible weapon & >3 suffixes & incompatible support checks
  api.addSkillGroup(vst, { skillId: "viper_strike", lvl: 10, set: "set1", supports: ["arcane_tempo"] });
  api.setSlotSpecificItem(vst, "helmet", {
    rarity: "rare",
    baseId: "expert_hood_ev_es",
    suffixes: [
      { statId: "fire_res", val: 30 },
      { statId: "cold_res", val: 30 },
      { statId: "lightning_res", val: 30 },
      { statId: "chaos_res", val: 20 },
    ],
  });
  evVal = api.evaluateStage(testBuild, 0, "set1");
  assert.ok(evVal.validation.issues.some((i) => i.id.startsWith("gem_wep_")), "Expected weapon mismatch red-dot");
  assert.ok(evVal.validation.issues.some((i) => i.id.startsWith("sup_compat_")), "Expected support incompatibility red-dot");
  assert.ok(evVal.validation.issues.some((i) => i.id === "item_rare_suf_helmet"), "Expected >3 suffixes red-dot");

  // 5. Persistent Disk Storage (close & reopen simulation)
  console.log("5. Testing persistent disk storage...");
  const tmpDir = path.join(rootDir, ".tmp_storage_test");
  fs.mkdirSync(tmpDir, { recursive: true });
  const st1 = new DesktopStorage(tmpDir);
  st1.saveLibrary({
    version: 2,
    activeBuildId: "b_two",
    builds: [
      { id: "b_one", name: "Sombra", code: api.toCode(sombra) },
      { id: "b_two", name: "Custom", code: encodedV2 },
    ],
  });
  st1.saveSession({ activeBuildId: "b_two", activeTab: "overview", langMode: "dual", viewOnly: true });

  // Simulate app restart with brand-new instance
  const st2 = new DesktopStorage(tmpDir);
  const reloaded = st2.loadAllState();
  assert.strictEqual(reloaded.library.builds.length, 2);
  assert.strictEqual(reloaded.library.activeBuildId, "b_two");
  assert.strictEqual(reloaded.session.activeTab, "overview");
  assert.strictEqual(reloaded.session.viewOnly, true);
  const decodedFromDisk = codec.decodeAnyBuild(reloaded.library.builds[1].code);
  assert.strictEqual(decodedFromDisk.meta.n, "Custom Test Build");
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // 6. Strict Official GGG URL Whitelist & Patch Parser
  console.log("6. Testing strict GGG domain whitelist & patch parser...");
  assert.doesNotThrow(() => assertAllowedGggUrl("https://www.pathofexile.com/api/trade2/data/items"));
  assert.doesNotThrow(() => assertAllowedGggUrl("https://es.pathofexile.com/api/trade2/data/stats"));
  assert.doesNotThrow(() => assertAllowedGggUrl("https://api.github.com/repos/grindinggear/poe2-skilltree-export/commits?per_page=1"));
  assert.throws(() => assertAllowedGggUrl("https://poe2db.tw/us/Gems"), /Blocked/);
  assert.throws(() => assertAllowedGggUrl("https://maxroll.gg/poe2"), /Blocked/);
  assert.throws(() => assertAllowedGggUrl("https://github.com/otheruser/otherrepo"), /Blocked/);

  const sampleHtml = `<div class="content"><h2>Skill Changes</h2><ul><li>Viper Strike: now deals 195% of base Attack Damage (previously 185%).</li><li>Lethal Venom: Poisons deal Damage 35% faster.</li></ul></div>`;
  const parsedPatch = parsePatchNotesHtml(sampleHtml, "0.2.1 Patch Notes", "https://www.pathofexile.com/forum/view-thread/12345");
  assert.strictEqual(parsedPatch.patchVersion, "0.2.1");
  assert.strictEqual(parsedPatch.deltas["viper strike"].attackDamagePct, 195);
  const impacts = detectBuildImpact(sombra, parsedPatch.changelog, catalog, treeData);
  assert.ok(impacts.some((im) => im.elementName === "Viper Strike"), "Expected Viper Strike build impact detected");
  assert.ok(impacts.some((im) => im.elementName === "Lethal Venom"), "Expected Lethal Venom build impact detected");

  // 7. Regression: CatalogManager handles partial GGG trade2 overlay entries (missing color/slotGroup + Uncut placeholders)
  console.log("7. Testing CatalogManager resilience with partial GGG trade2 overlays...");
  const dirtyCatalog = new CatalogManager(seedCatalog, {
    catalogOverlay: {
      extraSkills: [
        { id: "ggg_gem_uncut_skill_gem", nameEn: "Uncut Skill Gem", nameEs: "Gema de habilidad sin tallar", source: "ggg-trade2" },
        { id: "ggg_gem_viper_strike", nameEn: "Viper Strike", nameEs: "Golpe de Víbora", source: "ggg-trade2" },
        { id: "ggg_gem_new_skill", nameEn: "Tempest Bell", nameEs: "Campana de la Tempestad", source: "ggg-trade2" },
      ],
      extraSupports: [
        { id: "ggg_gem_uncut_support_gem", nameEn: "Uncut Support Gem", nameEs: "Gema de asistencia sin tallar", source: "ggg-trade2" },
        { id: "ggg_gem_new_sup", nameEn: "Shock Conduction II", nameEs: "Conducción de choque II", source: "ggg-trade2" },
      ],
      extraBases: [
        { id: "ggg_weapon_test_dagger", nameEn: "Phantom Kris", nameEs: "Kris fantasmal", category: "weapon", source: "ggg-trade2" },
      ],
    },
  });
  assert.ok(!dirtyCatalog.supportGems.some((s) => /uncut/i.test(s.nameEn)), "Uncut support placeholder must be filtered out");
  assert.ok(!dirtyCatalog.skillGems.some((s) => /uncut/i.test(s.nameEn)), "Uncut skill placeholder must be filtered out");
  assert.ok(dirtyCatalog.supportGems.every((s) => typeof s.color === "string" && s.color.length > 0), "Every support gem must have color");
  const newBase = dirtyCatalog.getBaseItem("ggg_weapon_test_dagger");
  assert.strictEqual(newBase.category, "dagger", "Phantom Kris should infer dagger category");

  // 8. Complete PoE 2 Catalog (Campaign armours, Charms, Affixes, Uniques, Runes, Requirements, Sorting)
  console.log("8. Testing complete PoE 2 catalog coverage, requirements, sorting, and runes...");
  for (const armourSlot of ["helmet", "body", "gloves", "boots"]) {
    const bases = catalog.getBasesForSlot(armourSlot);
    assert.ok(bases.length >= 24, `Expected >= 24 bases for ${armourSlot}, got ${bases.length}`);
    assert.ok(bases.some((b) => b.reqLevel < 20), `Expected reqLevel < 20 base for ${armourSlot}`);
    assert.ok(bases.some((b) => b.reqLevel >= 20 && b.reqLevel <= 60), `Expected 20 <= reqLevel <= 60 base for ${armourSlot}`);
    assert.ok(bases.some((b) => b.reqLevel < 70), `Expected reqLevel < 70 base for ${armourSlot}`);
  }

  const charmBases = catalog.baseItems.filter((b) => b.category === "charm");
  assert.strictEqual(charmBases.length, 12, `Expected all 12 charm bases, got ${charmBases.length}`);
  for (const cat of ["life_flask", "mana_flask", "charm"]) {
    assert.ok(catalog.getLegalAffixes(cat, "prefix").length > 0, `Expected legal prefix affixes for ${cat}`);
    assert.ok(catalog.getLegalAffixes(cat, "suffix").length > 0, `Expected legal suffix affixes for ${cat}`);
  }

  for (const meta of itemEngine.SLOT_META) {
    const slotBases = catalog.getBasesForSlot(meta.id);
    const slotUniques = catalog.getUniquesForSlot(meta.id);
    assert.ok(slotBases.length > 0, `Expected non-empty bases for slot ${meta.id}`);
    assert.ok(slotUniques.length > 0, `Expected non-empty uniques for slot ${meta.id}`);
    for (let i = 1; i < slotBases.length; i++) {
      assert.ok(
        (Number(slotBases[i].reqLevel) || 1) >= (Number(slotBases[i - 1].reqLevel) || 1),
        `Bases for slot ${meta.id} not sorted ascending by reqLevel`
      );
    }
    for (let i = 1; i < slotUniques.length; i++) {
      assert.ok(
        (Number(slotUniques[i].reqLevel) || 1) >= (Number(slotUniques[i - 1].reqLevel) || 1),
        `Uniques for slot ${meta.id} not sorted ascending by reqLevel`
      );
    }
  }

  const sampleBase = catalog.getBaseItem("expert_poignard");
  const sampleUnique = catalog.getUniqueItem("plaguefinger");
  const baseLabelDual = catalog.formatItemOptionLabel(sampleBase, "dual");
  const uniqueLabelDual = catalog.formatItemOptionLabel(sampleUnique, "dual");
  for (const [label, item] of [[baseLabelDual, sampleBase], [uniqueLabelDual, sampleUnique]]) {
    assert.ok(label.includes(`Nvl ${item.reqLevel}`), `Expected level in dual label: ${label}`);
    assert.ok(label.includes(`Fue ${item.reqStr || 0}`), `Expected Fue in dual label: ${label}`);
    assert.ok(label.includes(`Des ${item.reqDex || 0}`), `Expected Des in dual label: ${label}`);
    assert.ok(label.includes(`Int ${item.reqInt || 0}`), `Expected Int in dual label: ${label}`);
  }
  const baseLabelEn = catalog.formatItemOptionLabel(sampleBase, "en");
  assert.ok(baseLabelEn.includes(`Lvl ${sampleBase.reqLevel}`) && baseLabelEn.includes("STR") && baseLabelEn.includes("DEX") && baseLabelEn.includes("INT"), `Expected EN reqs in label: ${baseLabelEn}`);

  const bodyBase = catalog.getBaseItem("expert_body_ev_es");
  const weaponRunes = catalog.getRunesForSlot("weapon1_main", sampleBase);
  const bodyRunes = catalog.getRunesForSlot("body", bodyBase);
  assert.ok(weaponRunes.length >= 20, `Expected >= 20 weapon runes/soul cores, got ${weaponRunes.length}`);
  assert.ok(bodyRunes.length >= 20, `Expected >= 20 armour runes/soul cores, got ${bodyRunes.length}`);
  const standardRuneCount = weaponRunes.filter((r) => r.kind === "rune").length;
  const soulCoreCount = weaponRunes.filter((r) => r.kind === "soul_core").length;
  assert.strictEqual(standardRuneCount, 10, `Expected 10 standard runes, got ${standardRuneCount}`);
  assert.strictEqual(soulCoreCount, 15, `Expected 15 soul cores, got ${soulCoreCount}`);
  const ironRune = catalog.getRune("iron_rune");
  const runeWepLabel = catalog.formatRuneOptionLabel(ironRune, true, "dual");
  const runeArmLabel = catalog.formatRuneOptionLabel(ironRune, false, "dual");
  assert.notStrictEqual(runeWepLabel, runeArmLabel, "Rune option label must differ for weapon vs armour");
  assert.ok(runeWepLabel.includes("Daño Físico") && runeArmLabel.includes("Armadura/Evasión/ES"));

  // 9. Strict Rarity Filtering & Mixed Weapon Sets (Dual/Offhand)
  console.log("9. Testing strict rarity filtering and mixed weapon sets...");
  const staleUnique = itemEngine.resolveSpecificItem(
    { specific: { rarity: "unique", baseId: "expert_poignard", uniqueId: null, prefixes: [{ statId: "local_phys_pct", val: 100 }] } },
    catalog
  );
  assert.strictEqual(staleUnique, null, "Unique without uniqueId must return null (no stale baseId fallback)");

  const cleanUnique = itemEngine.resolveSpecificItem(
    { specific: { rarity: "unique", uniqueId: "plaguefinger", prefixes: [{ statId: "flat_life", val: 999 }] } },
    catalog
  );
  assert.ok(cleanUnique && cleanUnique.uniqueDef.id === "plaguefinger", "Expected plaguefinger resolved");
  assert.ok(
    !cleanUnique.combinedMods.some((m) => m.statId === "flat_life" && m.val === 999),
    "Unique must ignore rare prefixes"
  );

  const cleanNormal = itemEngine.resolveSpecificItem(
    {
      specific: {
        rarity: "normal",
        baseId: "glass_shank",
        prefixes: [{ statId: "local_phys_pct", val: 100 }],
        suffixes: [{ statId: "str", val: 30 }],
      },
    },
    catalog
  );
  assert.ok(cleanNormal && cleanNormal.baseDef.id === "glass_shank", "Expected glass_shank resolved");
  assert.ok(
    !cleanNormal.combinedMods.some((m) => m.statId === "local_phys_pct" && m.val === 100),
    "Normal item must ignore prefixes"
  );
  assert.ok(
    !cleanNormal.combinedMods.some((m) => m.statId === "str" && m.val === 30),
    "Normal item must ignore suffixes"
  );

  // Mixed weapon set: Sceptre main + Dagger offhand
  const mixedBuild = api.createBuild("Mixed Set Test");
  const mst = mixedBuild.stages[0];
  mst.l = 80;
  mst.tree = { c: 4, a: "Shadow1", m: ["44683"], s1: [], s2: [], as: ["5162"], ac: {}, vc: {}, an: null };
  api.setSlotSpecificItem(mst, "weapon1_main", { rarity: "rare", baseId: "rattling_sceptre" });
  api.setSlotSpecificItem(mst, "weapon1_off", { rarity: "rare", baseId: "expert_poignard", prefixes: [{ statId: "local_phys_pct", val: 100 }] });
  api.addSkillGroup(mst, { skillId: "viper_strike", lvl: 20, qual: 20, sockets: 5, set: "set1" });
  const evMixed = api.evaluateStage(mixedBuild, 0, "set1");
  assert.strictEqual(
    evMixed.validation.issues.filter((i) => i.id.startsWith("gem_wep_")).length,
    0,
    "Sceptre main + Dagger offhand should satisfy viper_strike weaponReq"
  );

  // Compare against unarmed (sceptre-only, no dagger) to verify offhand dagger is used for DPS
  const unarmedBuild = api.createBuild("Unarmed Sceptre Test");
  const ust = unarmedBuild.stages[0];
  ust.l = 80;
  ust.tree = { c: 4, a: "Shadow1", m: ["44683"], s1: [], s2: [], as: ["5162"], ac: {}, vc: {}, an: null };
  api.setSlotSpecificItem(ust, "weapon1_main", { rarity: "rare", baseId: "rattling_sceptre" });
  api.addSkillGroup(ust, { skillId: "viper_strike", lvl: 20, qual: 20, sockets: 5, set: "set1" });
  const evUnarmed = api.evaluateStage(unarmedBuild, 0, "set1");
  assert.ok(
    evMixed.calc.mainSkillDps.totalDps > evUnarmed.calc.mainSkillDps.totalDps * 10,
    `Expected offhand dagger DPS (${evMixed.calc.mainSkillDps.totalDps}) to far exceed unarmed fallback (${evUnarmed.calc.mainSkillDps.totalDps})`
  );

  // Auto weapon set swap: Bow in Set I + Dagger in Set II with viper_strike (set: "both")
  const swapBuild = api.createBuild("Auto Swap Test");
  const swst = swapBuild.stages[0];
  swst.l = 80;
  swst.tree = { c: 4, a: "Shadow1", m: ["44683"], s1: [], s2: [], as: ["5162"], ac: {}, vc: {}, an: null };
  api.setSlotSpecificItem(swst, "weapon1_main", { rarity: "rare", baseId: "expert_dualstring_bow" });
  api.setSlotSpecificItem(swst, "weapon2_main", { rarity: "rare", baseId: "expert_poignard" });
  api.addSkillGroup(swst, { skillId: "viper_strike", lvl: 20, qual: 20, sockets: 5, set: "both" });
  const evSwap = api.evaluateStage(swapBuild, 0, "set1");
  assert.strictEqual(
    evSwap.validation.issues.filter((i) => i.id.startsWith("gem_wep_")).length,
    0,
    "Bow Set I + Dagger Set II with set='both' should auto-swap with no gem_wep_ issue"
  );

  // 10. Regression — exportMarkdownGuide preserves activeStage tree
  console.log("10. Testing exportMarkdownGuide preserves activeStage tree...");
  const sombraExport = codec.createDefaultSombraBuild();
  sombraExport.activeStage = 0;
  api.applyStageTreeToEngine(sombraExport.stages[0]);
  const stage0Level = treeEngine.state.level;
  const stage0MainSize = treeEngine.state.mainAllocated.size;
  assert.ok(sombraExport.stages[1].l !== stage0Level, "Stage 0 and Stage 1 should have distinct levels");
  const mdGuide = api.exportMarkdownGuide(sombraExport, "dual");
  assert.ok(mdGuide.length > 100, "Expected non-empty markdown guide");
  assert.strictEqual(treeEngine.state.level, stage0Level, "exportMarkdownGuide must preserve Stage 0 level");
  assert.strictEqual(treeEngine.state.mainAllocated.size, stage0MainSize, "exportMarkdownGuide must preserve Stage 0 mainAllocated size");

  // 11. Poe2GemFilter & Poe2I18n Fuzzy Search
  console.log("11. Testing Poe2GemFilter hybrid orbs, branches, labels, and fuzzy search...");
  const viperGem = catalog.getSkill("viper_strike");
  const sparkGem = catalog.getSkill("spark");
  const spiritGem = catalog.getSkill("herald_of_plague");
  const supportGem = catalog.getSupport("deadly_poison_2");
  assert.strictEqual(gemFilter.isHybridGem(viperGem), true, "viper_strike must be hybrid");
  assert.strictEqual(gemFilter.isHybridGem(sparkGem), false, "spark must be non-hybrid");
  assert.ok(gemFilter.getGemOrbClass(viperGem).includes("orb-hybrid"), "viper_strike should have hybrid orb class");
  assert.strictEqual(gemFilter.getGemOrbClass(sparkGem), "gem-orb orb-blue", "spark should have single blue orb class");

  const viperBranch = gemFilter.getGemBranchInfo(viperGem, false, "dual");
  const spiritBranch = gemFilter.getGemBranchInfo(spiritGem, false, "dual");
  const supBranch = gemFilter.getGemBranchInfo(supportGem, true, "dual");
  assert.strictEqual(viperBranch.id, "dagger", "viper_strike branch should be dagger");
  assert.strictEqual(spiritBranch.id, "spirit", "herald_of_plague branch should be spirit");
  assert.strictEqual(supBranch.id, "sup_dex", "deadly_poison_2 branch should be sup_dex");
  assert.ok(supBranch.label.includes("II"), `Expected Roman tier II in support branch label: ${supBranch.label}`);

  for (const sk of catalog.skillGems) {
    const opt = gemFilter.formatGemSelectOption(sk, { isSupport: false, langMode: "dual" });
    assert.ok(!/\(\s*(?:GREEN|BLUE|RED)\s*\)/i.test(opt), `Unexpected raw color tag in skill option: ${opt}`);
  }
  for (const sp of catalog.supportGems) {
    const opt = gemFilter.formatGemSelectOption(sp, { isSupport: true, langMode: "dual" });
    assert.ok(!/\(\s*(?:GREEN|BLUE|RED)\s*\)/i.test(opt), `Unexpected raw color tag in support option: ${opt}`);
  }

  const combinedFiltered = gemFilter.filterCatalogGems(catalog, {
    category: "active",
    color: "hybrid",
    branch: "dagger",
    damageType: "chaos",
    weapon: "dagger",
    tag: "poison",
    query: "vper strke",
  });
  assert.ok(combinedFiltered.some((r) => r.gem.id === "viper_strike"), "Combined filter with typo 'vper strke' must find viper_strike");
  assert.ok(gemFilter.filterCatalogGems(catalog, { query: "vibora" }).some((r) => r.gem.id === "viper_strike"), "Spanish query 'vibora' must find viper_strike");
  assert.ok(gemFilter.filterCatalogGems(catalog, { query: "veneno" }).length > 0, "Spanish synonym query 'veneno' must return poison gems");

  // 12. AppUpdater Security & Semver + GGG Whitelist Regression
  console.log("12. Testing AppUpdater URL whitelist and semver comparison...");
  assert.doesNotThrow(() => assertAllowedRepoUrl("https://api.github.com/repos/El-Ronin/poe2-build-planner/releases/latest"));
  assert.doesNotThrow(() => assertAllowedRepoUrl("https://github.com/El-Ronin/poe2-build-planner/releases"));
  assert.doesNotThrow(() => assertAllowedRepoUrl("https://objects.githubusercontent.com/github-production-release-asset-123/installer.exe", true));
  assert.doesNotThrow(() => assertAllowedRepoUrl("https://release-assets.githubusercontent.com/asset/installer.exe", true));
  assert.throws(() => assertAllowedRepoUrl("https://objects.githubusercontent.com/github-production-release-asset-123/installer.exe", false), /Blocked/);
  assert.throws(() => assertAllowedRepoUrl("https://evil.example.com/releases/latest"), /Blocked/);
  assert.throws(() => assertAllowedRepoUrl("http://github.com/El-Ronin/poe2-build-planner/releases"), /Blocked/);
  assert.throws(() => assertAllowedRepoUrl("https://api.github.com/repos/other/repo"), /Blocked/);

  assert.strictEqual(compareSemver("2.1.0", "2.0.9"), 1);
  assert.strictEqual(compareSemver("v2.0.0", "2.0.0"), 0);
  assert.strictEqual(compareSemver("1.9.9", "2.0.0"), -1);

  // 13. Unique Item Fixed Side-Panel Stats & Lock Behavior
  console.log("13. Testing Unique Item Fixed Side-Panel Stats & Lock Behavior...");
  const arakaaliFixed = itemEngine.getUniqueFixedPriorities(
    { specific: { rarity: "unique", uniqueId: "arakaalis_fang" } },
    catalog,
    "es"
  );
  assert.strictEqual(arakaaliFixed.length, 4, `Expected 4 fixed stats for arakaalis_fang, got ${arakaaliFixed.length}`);
  assert.strictEqual(arakaaliFixed[0].badge, "IMP");
  assert.ok(arakaaliFixed[0].label.includes("+30% Prob. Crítico Local"), `Unexpected implicit label: ${arakaaliFixed[0].label}`);
  assert.strictEqual(arakaaliFixed[1].badge, "#1");
  assert.strictEqual(arakaaliFixed[1].valStr, "150");
  assert.strictEqual(arakaaliFixed[2].badge, "#2");
  assert.strictEqual(arakaaliFixed[2].valStr, "25–50");
  assert.strictEqual(arakaaliFixed[3].badge, "#3");
  assert.strictEqual(arakaaliFixed[3].valStr, "35");
  assert.ok(arakaaliFixed.every((s) => s.fromUnique === true), "All fixed unique stats must carry fromUnique=true");

  // Every mod on every catalog unique must format cleanly without raw snake_case statIds
  for (const u of catalog.uniqueItems) {
    for (const m of u.mods || []) {
      const txt = itemEngine.formatModText(m, catalog, "dual");
      assert.ok(txt.length > 0, `Empty formatted text on unique ${u.id}`);
      assert.ok(!/^[a-z0-9_]+:\s*/.test(txt), `Raw statId leaked on unique ${u.id}: "${txt}"`);
    }
  }

  // BuildPlannerAPI enforces fixed stats on unique slots & blocks manual priority overrides
  const uniqBuild = api.createBuild("Unique Fixed Stats Test");
  const uStage = uniqBuild.stages[0];
  api.setSlotSpecificItem(uStage, "weapon1_main", { rarity: "unique", uniqueId: "arakaalis_fang" });
  const wSlot = uStage.items.slots.weapon1_main;
  assert.strictEqual(wSlot.priorities.length, 4, "setSlotSpecificItem must auto-populate fixed priorities for unique");
  assert.ok(wSlot.priorities.every((p) => p.fromUnique === true));
  api.setSlotPriorities(uStage, "weapon1_main", [{ statId: "flat_life", label: "Override", estVal: 99 }]);
  assert.strictEqual(wSlot.priorities.length, 4, "setSlotPriorities must not override fixed unique stats");
  assert.ok(!wSlot.priorities.some((p) => p.label === "Override"), "Manual override must be ignored on unique slot");

  // Switching from rare with custom priorities -> unique -> rare restores original priorities without double-counting
  api.setSlotPriorities(uStage, "boots", [{ statId: "move_speed", label: "MS", estVal: 30 }]);
  api.setSlotSpecificItem(uStage, "boots", { rarity: "unique", uniqueId: "wanderlust" });
  assert.ok(uStage.items.slots.boots.priorities.every((p) => p.fromUnique === true));
  const evUniqBoots = api.evaluateStage(uniqBuild, 0, "set1");
  assert.strictEqual(evUniqBoots.calc.defences.moveSpeedPct, 20, "Unique boots must not leak saved rare MS priority");
  uStage.items.slots.boots.specific.rarity = "rare";
  uStage.items.slots.boots.specific.uniqueId = null;
  itemEngine.syncSlotPrioritiesForUnique(uStage.items.slots.boots, catalog, "dual");
  assert.strictEqual(uStage.items.slots.boots.priorities.length, 1);
  assert.strictEqual(uStage.items.slots.boots.priorities[0].statId, "move_speed");
  assert.strictEqual(uStage.items.slots.boots.priorities[0].estVal, 30);

  // Fresh slot -> unique -> rare (or clear) leaves priorities empty
  api.setSlotSpecificItem(uStage, "helmet", { rarity: "unique", uniqueId: "goldrim" });
  assert.ok(uStage.items.slots.helmet.priorities.length > 0);
  uStage.items.slots.helmet.specific = { rarity: "rare", baseId: null, uniqueId: null, implicits: [], prefixes: [], suffixes: [], runes: [], corrupted: false };
  itemEngine.syncSlotPrioritiesForUnique(uStage.items.slots.helmet, catalog, "dual");
  assert.strictEqual(uStage.items.slots.helmet.priorities.length, 0, "Clearing fresh unique slot must leave priorities empty");

  // Markdown export uses "Stats Fijos:" for unique slots
  const uniqMd = api.exportMarkdownGuide(uniqBuild, "dual");
  assert.ok(uniqMd.includes("Stats Fijos:"), "Expected Markdown export to include 'Stats Fijos:' for unique items");

  // 14. Duelist / Sword / Warcry / Brinerot Skills & New Support Gems
  console.log("14. Testing new Duelist/Warcry/Brinerot skills and support gems...");
  const requiredNewSkills = [
    ["charged_slash", "sword_axe", ["red", "green"], ["Attack", "Melee", "Strike", "Lightning", "Projectile", "Chaining"]],
    ["sand_scour", "sword_axe", ["red", "green"], ["Attack", "Melee", "Strike", "Physical", "AoE"]],
    ["intimidate", "warcry", ["red"], ["Warcry", "AoE", "Attack", "Physical", "Duration"]],
    ["blade_conduit", "sword_axe", ["red", "green"], ["Attack", "Melee", "Lightning", "AoE", "Duration"]],
    ["conduit_of_the_stormy_seas", "granted", ["red", "green"], ["Attack", "Lightning", "Projectile", "Chaining", "Duration"]],
  ];
  const seenSkillIds = new Set();
  for (const sk of catalog.skillGems) {
    assert.ok(!seenSkillIds.has(sk.id), `Duplicate skill id detected: ${sk.id}`);
    seenSkillIds.add(sk.id);
  }
  for (const [id, expectedBranch, expectedColors, expectedTags] of requiredNewSkills) {
    const sk = catalog.getSkill(id);
    assert.ok(sk, `Missing skill gem: ${id}`);
    assert.ok(sk.nameEn && sk.nameEs, `Skill ${id} must have bilingual EN+ES names`);
    assert.strictEqual(gemFilter.getGemBranchInfo(sk, false, "dual").id, expectedBranch, `Unexpected branch for ${id}`);
    assert.deepStrictEqual(gemFilter.getGemColors(sk), expectedColors, `Unexpected orb colors for ${id}`);
    for (const tg of expectedTags) {
      assert.ok(sk.tags.includes(tg), `Skill ${id} missing tag ${tg}`);
    }
  }
  assert.strictEqual(catalog.getSkill("conduit_of_the_stormy_seas").attackData.conversion.physToLightning, 100);
  assert.ok(gemFilter.filterCatalogGems(catalog, { branch: "warcry" }).some((r) => r.gem.id === "intimidate"), "Warcry branch filter must return intimidate");
  assert.ok(gemFilter.filterCatalogGems(catalog, { branch: "granted" }).some((r) => r.gem.id === "conduit_of_the_stormy_seas"), "Granted branch filter must return conduit_of_the_stormy_seas");

  const requiredNewSupports = [
    ["elemental_armament_1", "elemental_armament", 1, "red"],
    ["elemental_armament_2", "elemental_armament", 2, "red"],
    ["elemental_armament_3", "elemental_armament", 3, "red"],
    ["lightning_attunement", "lightning_attunement", 1, "blue"],
    ["vampirism", "vampirism", 2, "red"],
    ["living_lightning_1", "living_lightning", 1, "blue"],
    ["living_lightning_2", "living_lightning", 2, "blue"],
    ["stun_1", "stun", 1, "red"],
    ["stun_2", "stun", 2, "red"],
    ["find_weakness", "find_weakness", 2, "green"],
    ["raging_cry", "raging_cry", 1, "red"],
    ["second_wind", "second_wind", 2, "green"],
    ["lifetap", "lifetap", 1, "red"],
    ["electrocute", "electrocute", 2, "blue"],
    ["energy_barrier", "energy_barrier", 1, "blue"],
  ];
  const seenSupIds = new Set();
  for (const sp of catalog.supportGems) {
    assert.ok(!seenSupIds.has(sp.id), `Duplicate support id detected: ${sp.id}`);
    seenSupIds.add(sp.id);
  }
  for (const [id, expectedFamily, expectedTier, expectedColor] of requiredNewSupports) {
    const sp = catalog.getSupport(id);
    assert.ok(sp, `Missing support gem: ${id}`);
    assert.strictEqual(sp.familyId, expectedFamily, `Unexpected familyId for ${id}`);
    assert.strictEqual(sp.tier, expectedTier, `Unexpected tier for ${id}`);
    assert.strictEqual(sp.color, expectedColor, `Unexpected color for ${id}`);
  }
  assert.strictEqual(
    catalog.getSupport("elemental_armament_2").modifiers.find((m) => m.type === "more_ele_damage").value,
    25
  );
  assert.strictEqual(
    catalog.getSupport("lightning_attunement").modifiers.find((m) => m.type === "extra_lightning_pct").value,
    25
  );

  // Verify Duelist1 node 635 variant 20051 resolves Conduit of the Stormy Seas from catalog
  treeEngine.setClass(3, "Duelist1", true);
  assert.strictEqual(treeEngine.allocatePath("635", "asc").ok, true, "Should allocate Duelist1 node 635");
  treeEngine.setVariantChoice("635", 20051);
  const duelistAgg = treeEngine.aggregateStats("set1");
  const discoveredDuelist = gemEngine.discoverGrantedSkills(duelistAgg, null, catalog, "dual");
  assert.strictEqual(discoveredDuelist.length, 1);
  assert.strictEqual(discoveredDuelist[0].skillId, "conduit_of_the_stormy_seas");
  assert.ok(discoveredDuelist[0].skillDef && discoveredDuelist[0].skillDef.id === "conduit_of_the_stormy_seas", "discoverGrantedSkills must resolve skillDef from catalog");

  // Verify elemental_armament_2 & lightning_attunement scale charged_slash DPS cleanly in calc-engine.js
  const duelistCalcBuild = api.createBuild("Duelist Lightning Test");
  const dst = duelistCalcBuild.stages[0];
  dst.l = 80;
  api.syncStageTreeFromEngine(dst);
  api.setSlotSpecificItem(dst, "weapon1_main", { rarity: "rare", baseId: "expert_bastard_sword", prefixes: [{ statId: "local_phys_pct", val: 100 }] });
  api.addSkillGroup(dst, { skillId: "charged_slash", lvl: 20, qual: 20, sockets: 5, set: "set1", supports: [] });
  const evNoSup = api.evaluateStage(duelistCalcBuild, 0, "set1");
  dst.gems.groups[0].supports = [
    { id: "elemental_armament_2", enabled: true },
    { id: "lightning_attunement", enabled: true },
    { id: "living_lightning_1", enabled: true },
    { id: "electrocute", enabled: true },
  ];
  const evWithSup = api.evaluateStage(duelistCalcBuild, 0, "set1");
  assert.ok(
    evWithSup.calc.mainSkillDps.totalDps > evNoSup.calc.mainSkillDps.totalDps * 1.4,
    `Expected elemental_armament_2 + lightning_attunement to significantly boost charged_slash DPS (${evNoSup.calc.mainSkillDps.totalDps} -> ${evWithSup.calc.mainSkillDps.totalDps})`
  );
  assert.strictEqual(
    evWithSup.validation.issues.filter((i) => i.id.startsWith("sup_compat_")).length,
    0,
    "All new lightning supports should be compatible with charged_slash"
  );

  // 15. exportAiReadableBuild() full content, scope, includeCode & state preservation
  console.log("15. Testing exportAiReadableBuild() sections, options, and state safety...");
  const aiBuild = codec.createDefaultSombraBuild();
  aiBuild.activeStage = 1; // Endgame stage
  const aiEnd = aiBuild.stages[1];
  aiEnd.items.slots.weapon1_main = {
    mode: "dual",
    specific: {
      rarity: "rare",
      baseId: "expert_poignard",
      uniqueId: null,
      implicits: [{ statId: "imp_crit_chance", val: 30 }],
      prefixes: [
        { statId: "local_phys_pct", val: 140 },
        { statId: "local_flat_phys", val: [22, 42] },
      ],
      suffixes: [{ statId: "local_aps_pct", val: 21 }],
      runes: ["iron_rune", "iron_rune"],
      corrupted: true,
    },
    priorities: [{ rank: 1, statId: "local_flat_phys", label: "Daño Físico Plano", estVal: null }],
  };
  aiEnd.items.jewels = [
    {
      id: "j_test",
      nodeId: "32701",
      rarity: "rare",
      baseId: "emerald_jewel",
      mods: [
        { statId: "jewel_poison_faster", val: 8 },
        { statId: "jewel_poison_mag", val: 16 },
      ],
    },
  ];
  // Snapshot an unrelated Duelist state to ensure exportAiReadableBuild restores exact treeEngine state
  treeEngine.setClass(3, "Duelist1", true);
  treeEngine.allocatePath("635", "asc");
  treeEngine.setVariantChoice("635", 20051);
  const savedCls = treeEngine.state.classIndex;
  const savedAscSize = treeEngine.state.ascAllocated.size;

  const aiActiveNoCode = api.exportAiReadableBuild(aiBuild, { langMode: "dual", scope: "active", includeCode: false, includeV2Spec: false });
  assert.strictEqual(treeEngine.state.classIndex, savedCls, "exportAiReadableBuild must preserve unrelated treeEngine classIndex");
  assert.strictEqual(treeEngine.state.ascAllocated.size, savedAscSize, "exportAiReadableBuild must preserve unrelated treeEngine ascAllocated");

  // Required sections & details in active scope without code
  assert.ok(aiActiveNoCode.includes("### 1. Contexto de la Etapa"));
  assert.ok(aiActiveNoCode.includes("### 2. Resumen Numérico"));
  assert.ok(aiActiveNoCode.includes("### 3. Árbol Pasivo & Ascendencia"));
  assert.ok(aiActiveNoCode.includes("### 4. Gemas, Enlaces & Habilidades Otorgadas"));
  assert.ok(aiActiveNoCode.includes("### 5. Equipamiento Completo"));
  assert.ok(aiActiveNoCode.includes("### 6. Joyas del Árbol"));
  assert.ok(aiActiveNoCode.includes("### 7. Diagnóstico / Avisos Activos"));
  assert.ok(aiActiveNoCode.includes("Instilado (Amuleto)"), "Expected anointed notable label");
  assert.ok(/\+5 (STR|DEX|INT) x\d+/.test(aiActiveNoCode), "Expected aggregated generic attribute counts");
  assert.ok(!aiActiveNoCode.includes('"26297"'), "Must not dump raw attr override IDs");
  assert.ok(aiActiveNoCode.includes("★ [HABILIDAD PRINCIPAL]"), "Expected main skill badge");
  assert.ok(aiActiveNoCode.includes("[Grado II]"), "Expected Roman support tier badge");
  assert.ok(aiActiveNoCode.includes("[CORRUPTO]"), "Expected corrupted flag on item");
  assert.ok(aiActiveNoCode.includes("140") && aiActiveNoCode.includes("22–42"), "Expected real prefix values");
  assert.ok(aiActiveNoCode.includes("Runa de Hierro") || aiActiveNoCode.includes("Iron Rune"), "Expected socketed runes");
  assert.ok(aiActiveNoCode.includes("Prioridades:") && aiActiveNoCode.includes("Daño Físico Plano"), "Expected priorities sub-line");
  assert.ok(aiActiveNoCode.includes("Joya #1") && aiActiveNoCode.includes("Nodo 32701"), "Expected jewel details");
  assert.ok(!aiActiveNoCode.includes("## Etapa 1: Acto 1–2"), "scope='active' must omit inactive stage 0");
  assert.ok(!aiActiveNoCode.includes("## Código Importable (v2)"), "includeCode=false must omit Base64URL block");
  assert.ok(!aiActiveNoCode.includes("## Especificación Técnica Código v:2"), "includeV2Spec=false must omit v2 spec block");

  // Also test granted skill + validation warnings + scope='all' + includeCode=true + includeV2Spec=true
  const aiAllWithCode = api.exportAiReadableBuild(duelistCalcBuild, { langMode: "dual", scope: "all", includeCode: true, includeV2Spec: true });
  assert.ok(aiAllWithCode.includes("conduit_of_the_stormy_seas"), "Expected granted skill resolved in AI export");
  assert.ok(aiAllWithCode.includes("Variante: Otorga \"Conduit of the Stormy Seas\""), "Expected ascendancy variant info");
  assert.ok(aiAllWithCode.includes("🔴 "), "Expected active validation warnings in AI export");
  assert.ok(aiAllWithCode.includes("## Código Importable (v2)"), "includeCode=true must include Base64URL block");
  assert.ok(aiAllWithCode.includes("## Especificación Técnica Código v:2"), "includeV2Spec=true must include v2 spec block");

  const aiAllStages = api.exportAiReadableBuild(aiBuild, { langMode: "dual", scope: "all", includeCode: false });
  assert.ok(aiAllStages.includes("## Etapa 1: Acto 1–2") && aiAllStages.includes("## Etapa 2: Endgame"), "scope='all' must include all stages");

  // 16. Trade2 EN/ES alignment guard, legacy overlay purge, unverifiedMeta attrs & compact v2 codec
  console.log("16. Testing Trade2 pairing alignment, overlaySchemaVersion >= 2, unverifiedMeta attrs & compact v2 codec...");

  // 16a. pairTradeItemsEnEs: mismatched length MUST NOT cross ES names onto wrong EN IDs
  const misalignedLenPaired = pairTradeItemsEnEs(
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Uncut Spirit Gem" },
            { type: "Uncut Skill Gem" },
            { type: "Precision I", name: "Precision I" },
            { type: "Uncut Support Gem" },
            { type: "Unleash", name: "Unleash" },
            { type: "Life Leech III", name: "Life Leech III" },
          ],
        },
      ],
    },
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Gema de espíritu sin tallar" },
            { type: "Gema de habilidad sin tallar" },
            { type: "Gema de asistencia sin tallar" },
            { type: "Armamento elemental I", name: "Armamento elemental I" },
            { type: "Vampirismo", name: "Vampirismo" },
          ],
        },
      ],
    }
  );
  assert.strictEqual(misalignedLenPaired.overlaySchemaVersion, 2);
  const precisionEntry = misalignedLenPaired.extraSupports.find((g) => g.id === "ggg_gem_precision_i");
  const unleashEntry = misalignedLenPaired.extraSupports.find((g) => g.id === "ggg_gem_unleash");
  const leechEntry = misalignedLenPaired.extraSupports.find((g) => g.id === "ggg_gem_life_leech_iii");
  assert.ok(precisionEntry && unleashEntry && leechEntry, "Expected unaligned gem entries preserved by EN ID");
  assert.strictEqual(precisionEntry.nameEs, "Precision I", "Misaligned length must keep nameEs === nameEn for Precision I");
  assert.strictEqual(unleashEntry.nameEs, "Unleash", "Misaligned length must keep nameEs === nameEn for Unleash");
  assert.strictEqual(leechEntry.nameEs, "Life Leech III", "Misaligned length must keep nameEs === nameEn for Life Leech III");
  assert.strictEqual(precisionEntry.unverifiedMeta, true);
  assert.strictEqual(precisionEntry.color, undefined, "Trade2 entry must not invent hardcoded color: 'green'");

  // 16b. pairTradeItemsEnEs: same length but shifted uncut marker index MUST NOT cross ES names
  const misalignedMarkerPaired = pairTradeItemsEnEs(
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Uncut Spirit Gem" },
            { type: "Phantom Aura", name: "Phantom Aura" },
            { type: "Uncut Skill Gem" },
            { type: "Uncut Support Gem" },
            { type: "Tempest Echo", name: "Tempest Echo" },
          ],
        },
      ],
    },
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Gema de espíritu sin tallar" },
            { type: "Gema de habilidad sin tallar" },
            { type: "Aura Fantasmal", name: "Aura Fantasmal" },
            { type: "Gema de asistencia sin tallar" },
            { type: "Eco de Tempestad", name: "Eco de Tempestad" },
          ],
        },
      ],
    }
  );
  const shiftedAura = misalignedMarkerPaired.extraSkills.find((g) => g.id === "ggg_gem_phantom_aura");
  const shiftedEcho = misalignedMarkerPaired.extraSupports.find((g) => g.id === "ggg_gem_tempest_echo");
  assert.ok(shiftedAura && shiftedEcho);
  assert.strictEqual(shiftedAura.nameEs, "Phantom Aura", "Shifted uncut marker must prevent cross-index ES naming");
  assert.strictEqual(shiftedEcho.nameEs, "Tempest Echo", "Shifted uncut marker must prevent cross-index ES naming");
  assert.strictEqual(shiftedAura.unverifiedMeta, true);
  assert.strictEqual(shiftedAura.color, undefined);

  // 16c. pairTradeItemsEnEs: aligned group pairs EN/ES accurately
  const alignedPaired = pairTradeItemsEnEs(
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Phantom Spirit", name: "Phantom Spirit" },
            { type: "Uncut Spirit Gem" },
            { type: "Storm Lash", name: "Storm Lash" },
            { type: "Uncut Skill Gem" },
            { type: "Arcane Echo", name: "Arcane Echo" },
            { type: "Uncut Support Gem" },
          ],
        },
      ],
    },
    {
      result: [
        {
          id: "gem",
          entries: [
            { type: "Espíritu Fantasmal", name: "Espíritu Fantasmal" },
            { type: "Gema de espíritu sin tallar" },
            { type: "Latigazo de Tormenta", name: "Latigazo de Tormenta" },
            { type: "Gema de habilidad sin tallar" },
            { type: "Eco Arcano", name: "Eco Arcano" },
            { type: "Gema de asistencia sin tallar" },
          ],
        },
      ],
    }
  );
  const alignedSpirit = alignedPaired.extraSkills.find((g) => g.id === "ggg_gem_phantom_spirit");
  const alignedSkill = alignedPaired.extraSkills.find((g) => g.id === "ggg_gem_storm_lash");
  const alignedSup = alignedPaired.extraSupports.find((g) => g.id === "ggg_gem_arcane_echo");
  assert.strictEqual(alignedSpirit.kind, "spirit");
  assert.strictEqual(alignedSpirit.nameEs, "Espíritu Fantasmal");
  assert.strictEqual(alignedSkill.kind, "active");
  assert.strictEqual(alignedSkill.nameEs, "Latigazo de Tormenta");
  assert.strictEqual(alignedSup.nameEs, "Eco Arcano");
  assert.strictEqual(alignedSkill.unverifiedMeta, true);
  assert.strictEqual(alignedSup.unverifiedMeta, true);

  // 16d. CatalogManager: legacy overlay without overlaySchemaVersion >= 2 ignores corrupt gems
  for (const oldSchema of [undefined, 1]) {
    const legacyOverlay = {
      extraSkills: [
        { id: "ggg_gem_corrupt_skill", nameEn: "Corrupt Skill", nameEs: "Gema Corrupta", source: "ggg-trade2" },
      ],
      extraSupports: [
        { id: "ggg_gem_corrupt_sup", nameEn: "Corrupt Support", nameEs: "Soporte Corrupto", source: "ggg-trade2" },
      ],
    };
    if (oldSchema !== undefined) legacyOverlay.overlaySchemaVersion = oldSchema;
    const legacyCat = new CatalogManager(seedCatalog, { catalogOverlay: legacyOverlay });
    assert.strictEqual(legacyCat.getSkill("ggg_gem_corrupt_skill"), null, `Legacy overlay (v=${oldSchema}) must ignore extraSkills`);
    assert.strictEqual(legacyCat.getSupport("ggg_gem_corrupt_sup"), null, `Legacy overlay (v=${oldSchema}) must ignore extraSupports`);
  }

  // 16e. CatalogManager: v2 overlay keeps seed priority and zeroes unverifiedMeta attribute requirements
  const v2Cat = new CatalogManager(seedCatalog, {
    catalogOverlay: {
      overlaySchemaVersion: 2,
      extraSkills: [
        { id: "ggg_gem_charged_slash", nameEn: "Charged Slash", nameEs: "NOMBRE CRUZADO", unverifiedMeta: true, source: "ggg-trade2" },
        { id: "ggg_gem_sand_scour", nameEn: "Sand Scour", nameEs: "NOMBRE CRUZADO", unverifiedMeta: true, source: "ggg-trade2" },
        { id: "ggg_gem_intimidate", nameEn: "Intimidate", nameEs: "NOMBRE CRUZADO", unverifiedMeta: true, source: "ggg-trade2" },
        { id: "ggg_gem_unknown_trade2_skill", nameEn: "Unknown Trade2 Skill", nameEs: "Unknown Trade2 Skill", unverifiedMeta: true, source: "ggg-trade2" },
      ],
      extraSupports: [
        { id: "ggg_gem_elemental_armament_i", nameEn: "Elemental Armament I", nameEs: "NOMBRE CRUZADO", unverifiedMeta: true, source: "ggg-trade2" },
        { id: "ggg_gem_unknown_trade2_sup", nameEn: "Unknown Trade2 Support", nameEs: "Unknown Trade2 Support", unverifiedMeta: true, source: "ggg-trade2" },
        { id: "ggg_gem_unknown_trade2_sup_2", nameEn: "Unknown Trade2 Support Two", nameEs: "Unknown Trade2 Support Two", unverifiedMeta: true, source: "ggg-trade2" },
      ],
    },
  });
  assert.strictEqual(v2Cat.getSkill("charged_slash").nameEs, "Tajo Cargado");
  assert.strictEqual(v2Cat.getSkill("charged_slash").unverifiedMeta, undefined);
  assert.strictEqual(v2Cat.getSkill("ggg_gem_charged_slash"), null, "Seed charged_slash must deduplicate ggg-trade2 duplicate");
  assert.strictEqual(v2Cat.getSkill("sand_scour").nameEs, "Azote de Arena");
  assert.strictEqual(v2Cat.getSkill("intimidate").nameEs, "Intimidar");
  assert.strictEqual(v2Cat.getSupport("elemental_armament_1").nameEs, "Armamento Elemental I");

  const unvSkill = v2Cat.getSkill("ggg_gem_unknown_trade2_skill");
  const unvSup1 = v2Cat.getSupport("ggg_gem_unknown_trade2_sup");
  assert.deepStrictEqual(unvSkill.attrWeights, { str: 0, dex: 0, int: 0 });
  assert.strictEqual(unvSkill.baseReqLevel, 1);
  assert.deepStrictEqual(unvSup1.attrAdded, { str: 0, dex: 0, int: 0 });

  const v2Api = new BuildPlannerAPI(treeEngine, v2Cat);
  const lowAttrBuild = v2Api.createBuild("Low Attr Unverified Meta Test");
  const last = lowAttrBuild.stages[0];
  last.l = 80;
  last.tree = { c: 0, a: null, m: [treeEngine.classStartByIndex.get(0)], s1: [], s2: [], as: [], ac: {}, vc: {}, an: null };
  v2Api.addSkillGroup(last, {
    skillId: "ggg_gem_unknown_trade2_skill",
    lvl: 20,
    qual: 0,
    sockets: 5,
    set: "set1",
    supports: ["ggg_gem_unknown_trade2_sup", "ggg_gem_unknown_trade2_sup_2"],
  });
  const evLowAttr = v2Api.evaluateStage(lowAttrBuild, 0, "set1");
  assert.strictEqual(evLowAttr.calc.gemEval.supportReqStr, 0, "Unverified supports must not add STR req");
  assert.strictEqual(evLowAttr.calc.gemEval.supportReqDex, 0, "Unverified supports must not add DEX req");
  assert.strictEqual(evLowAttr.calc.gemEval.supportReqInt, 0, "Unverified supports must not add INT req");
  assert.strictEqual(
    evLowAttr.validation.issues.filter((i) => i.id.startsWith("gem_dex_") || i.id.startsWith("gem_int_") || i.id.startsWith("supports_")).length,
    0,
    `Expected 0 false gem/support attribute warnings, got: ${JSON.stringify(evLowAttr.validation.issues)}`
  );

  // 16f. encodeBuildV2 + decodeAnyBuild compact round-trip omitting empty slots
  const sparseBuild = api.createBuild("Compact Codec Test");
  const sparseStage = sparseBuild.stages[0];
  api.setSlotSpecificItem(sparseStage, "weapon1_main", { rarity: "rare", baseId: "glass_shank" });
  api.setSlotPriorities(sparseStage, "boots", [{ statId: "move_speed", label: "MS", estVal: 25 }]);
  const fullNormalized = codec.normalizeBuildV2(sparseBuild);
  assert.strictEqual(Object.keys(fullNormalized.stages[0].items.slots).length, codec.SLOT_IDS.length);
  const fullEncodedLen = codec.toBase64Url(JSON.stringify(fullNormalized)).length;
  const compactEncoded = codec.encodeBuildV2(sparseBuild);
  assert.strictEqual(Object.keys(sparseBuild.stages[0].items.slots).length, codec.SLOT_IDS.length, "encodeBuildV2 must not mutate input slots");
  const rawCompactJson = JSON.parse(codec.fromBase64Url(compactEncoded));
  assert.deepStrictEqual(Object.keys(rawCompactJson.stages[0].items.slots).sort(), ["boots", "weapon1_main"]);
  assert.ok(compactEncoded.length < fullEncodedLen, `Compact v2 code (${compactEncoded.length}) must be shorter than full (${fullEncodedLen})`);
  const rehydrated = codec.decodeAnyBuild(compactEncoded);
  assert.strictEqual(Object.keys(rehydrated.stages[0].items.slots).length, codec.SLOT_IDS.length, "decodeAnyBuild must re-hydrate all 18 slots");
  assert.deepStrictEqual(rehydrated, fullNormalized, "Compact v2 round-trip must match normalized build exactly");

  console.log("ALL TESTS PASSED SUCCESSFULLY!");
}

run();
