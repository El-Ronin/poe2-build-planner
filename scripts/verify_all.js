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
const codec = require(path.join(rootDir, "web", "core", "codec-v2.js"));
const calcEngine = require(path.join(rootDir, "web", "core", "calc-engine.js"));
const validator = require(path.join(rootDir, "web", "core", "validator-engine.js"));
const { BuildPlannerAPI } = require(path.join(rootDir, "web", "core", "build-api.js"));
const { DesktopStorage } = require(path.join(rootDir, "desktop", "storage.js"));
const { assertAllowedGggUrl } = require(path.join(rootDir, "desktop", "updater", "ggg-client.js"));
const { parsePatchNotesHtml, detectBuildImpact } = require(path.join(rootDir, "desktop", "updater", "patch-parser.js"));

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

  console.log("ALL TESTS PASSED SUCCESSFULLY!");
}

run();
