(function (global) {
  "use strict";

  const WORLD_PER_PX = 2.0;
  const PLAYABLE_CLASS_ORDER = [6, 7, 1, 2, 8, 9, 10, 11, 3, 4, 0, 5];

  const GENERIC_ATTR_IDS = {
    str: "26297",
    dex: "14927",
    int: "57022",
    dmg: "46793",
    def: "44242",
    cost: "5375",
  };

  const PATHFINDER_TRAVELLERS_WISDOM_ID = "46454";
  const PATHFINDER_PATH_SEEKER_ID = "16433";
  const PATH_SEEKER_SORC_EFFECT = 12795;
  const PATH_SEEKER_WARRIOR_EFFECT = 57253;
  const MANIFOLD_MASTER_ID = "50042";

  // ============================================================================
  // UTILITY HELPERS
  // ============================================================================
  function cleanStatText(raw) {
    if (!raw) return "";
    return String(raw)
      .replace(/\[[^\]|]+\|([^\]]+)\]/g, "$1")
      .replace(/\[([^\]]+)\]/g, "$1")
      .replace(/<underline>\{([^}]+)\}/g, "$1");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatNumber(n) {
    const rounded = Math.round(n * 1000) / 1000;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }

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

  function categorizeStat(line) {
    const l = line.toLowerCase();
    if (
      l.startsWith("grants skill:") ||
      l.startsWith("grants item:") ||
      l.includes("can allocate passive skills") ||
      l.includes("become weapon set skill points") ||
      l.includes("keystones") ||
      l.includes("instead") ||
      l.includes("cannot ") ||
      l.includes("unaffected") ||
      l.includes("never ")
    ) {
      return "keystones";
    }
    if (
      l.includes("life") ||
      l.includes("mana") ||
      l.includes("energy shield") ||
      l.includes("armour") ||
      l.includes("evasion") ||
      l.includes("defences") ||
      l.includes("resistance") ||
      l.includes("block") ||
      l.includes("recoup") ||
      l.includes("regeneration") ||
      l.includes("regenerate") ||
      l.includes("stun threshold") ||
      l.includes("ailment threshold") ||
      l.includes("guard") ||
      l.includes("deflect") ||
      l.includes("honour") ||
      l.includes("taken as") ||
      l.includes("damage taken")
    ) {
      return "defense";
    }
    if (
      l.includes("damage") ||
      l.includes("critical") ||
      l.includes("attack") ||
      l.includes("spell") ||
      l.includes("cast speed") ||
      l.includes("skill speed") ||
      l.includes("accuracy") ||
      l.includes("ignite") ||
      l.includes("freeze") ||
      l.includes("chill") ||
      l.includes("shock") ||
      l.includes("electrocute") ||
      l.includes("bleed") ||
      l.includes("poison") ||
      l.includes("impale") ||
      l.includes("penetrat") ||
      l.includes("exposure") ||
      l.includes("projectile") ||
      l.includes("area of effect") ||
      l.includes("stun buildup") ||
      l.includes("daze") ||
      l.includes("rage") ||
      l.includes("chain") ||
      l.includes("fork") ||
      l.includes("pierce")
    ) {
      return "offense";
    }
    return "utility";
  }

  // ============================================================================
  // CORE PLANNER ENGINE (UI-AGNOSTIC FOR NODE.JS & BROWSER)
  // ============================================================================
  class PlannerEngine {
    constructor(data) {
      this.data = data;
      this.nodes = data.nodes || {};
      this.groups = data.groups || {};
      this.classes = data.classes || [];
      this.skillOverrides = data.skillOverrides || {};

      this.adj = new Map();
      this.edges = [];
      this.masteryNeighbors = new Map();
      this.classStartByIndex = new Map();
      this.ascStartByAscId = new Map();
      this.drawableNodeIds = [];
      this.masteryNodeIds = [];
      this.stateRev = 0;

      this._buildGraph();

      this.state = {
        classIndex: 1, // Witch default
        ascendancyId: "Witch1", // Infernalist default
        level: 100,
        questPoints: 24,
        maxAscendancyPoints: 8,
        mainAllocated: new Set(),
        set1Allocated: new Set(),
        set2Allocated: new Set(),
        ascAllocated: new Set(),
        attrChoices: {}, // { nodeId: overrideId }
        variantChoices: {}, // { nodeId: effectId }
        anointedNodeId: null,
        autoAttr: "str",
        activeMode: "main",
        showAscCenter: true,
        showHiddenNodes: false,
        chainRefund: false,
        buildName: "",
        buildSkills: "",
        aiGoal: "full_build",
        aiNotes: "",
      };

      this.setClass(1, "Witch1", true);
    }

    bumpRev() {
      this.stateRev = (this.stateRev || 0) + 1;
      return this.stateRev;
    }

    _buildGraph() {
      const nodes = this.nodes;
      const edgeMap = new Map();
      this.drawableNodeIds = [];
      this.masteryNodeIds = [];

      for (const nid of Object.keys(nodes)) {
        if (nid === "root") continue;
        const n = nodes[nid];
        if (Array.isArray(n.classStartIndex)) {
          for (const ci of n.classStartIndex) {
            this.classStartByIndex.set(ci, nid);
          }
        }
        if (n.isAscendancyStart && n.ascendancyId) {
          this.ascStartByAscId.set(n.ascendancyId, nid);
        }
        if (n.isMastery) {
          this.masteryNodeIds.push(nid);
          this.masteryNeighbors.set(nid, new Set([...(n.in || []), ...(n.out || [])].map(String)));
          continue;
        }
        this.drawableNodeIds.push(nid);
        this.adj.set(nid, new Set());
      }

      const addEdge = (a, b) => {
        const sa = String(a);
        const sb = String(b);
        if (sa === "root" || sb === "root" || sa === sb) return;
        const na = nodes[sa];
        const nb = nodes[sb];
        if (!na || !nb || na.isMastery || nb.isMastery) return;

        // Never connect main tree and ascendancy nodes directly
        if (Boolean(na.ascendancyId) !== Boolean(nb.ascendancyId)) return;
        // Never connect two different ascendancies
        if (na.ascendancyId && nb.ascendancyId && na.ascendancyId !== nb.ascendancyId) return;
        // Never connect two classStart nodes
        if (Array.isArray(na.classStartIndex) && Array.isArray(nb.classStartIndex)) return;

        this.adj.get(sa).add(sb);
        this.adj.get(sb).add(sa);

        if (na.hideConnection || nb.hideConnection) return;

        const key = sa < sb ? `${sa}|${sb}` : `${sb}|${sa}`;
        if (!edgeMap.has(key)) {
          const geom = this._computeEdgeGeometry(sa, sb);
          edgeMap.set(key, geom);
        }
      };

      for (const nid of Object.keys(nodes)) {
        if (nid === "root") continue;
        const n = nodes[nid];
        if (n.isMastery) continue;
        for (const t of n.out || []) addEdge(nid, t);
        for (const t of n.in || []) addEdge(nid, t);
      }

      this.edges = Array.from(edgeMap.values());
    }

    _computeEdgeGeometry(sa, sb) {
      const na = this.nodes[sa];
      const nb = this.nodes[sb];
      let conn = null;
      for (const c of na.connections || []) {
        if (String(c.to) === sb && c.orbit && c.orbit !== 0 && c.orbitX !== undefined) {
          conn = { from: sa, to: sb, orbitX: c.orbitX, orbitY: c.orbitY };
          break;
        }
      }
      if (!conn) {
        for (const c of nb.connections || []) {
          if (String(c.to) === sa && c.orbit && c.orbit !== 0 && c.orbitX !== undefined) {
            conn = { from: sb, to: sa, orbitX: c.orbitX, orbitY: c.orbitY };
            break;
          }
        }
      }
      if (!conn && na.group === nb.group && na.orbit === nb.orbit && na.orbit > 0) {
        const g = this.groups[String(na.group)];
        if (g) {
          const r1 = Math.hypot(na.x - g.x, na.y - g.y);
          const r2 = Math.hypot(nb.x - g.x, nb.y - g.y);
          if (Math.abs(r1 - r2) < 2.0 && r1 > 5) {
            conn = { from: sa, to: sb, orbitX: g.x, orbitY: g.y };
          }
        }
      }
      if (conn) {
        const p1 = this.nodes[conn.from];
        const p2 = this.nodes[conn.to];
        const r = Math.hypot(p1.x - conn.orbitX, p1.y - conn.orbitY);
        const a1 = Math.atan2(p1.y - conn.orbitY, p1.x - conn.orbitX);
        const a2 = Math.atan2(p2.y - conn.orbitY, p2.x - conn.orbitX);
        let diff = a2 - a1;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        return {
          a: sa,
          b: sb,
          ascId: na.ascendancyId || nb.ascendancyId || null,
          isArc: true,
          cx: conn.orbitX,
          cy: conn.orbitY,
          r,
          a1,
          a2,
          anticlockwise: diff < 0,
        };
      }
      return {
        a: sa,
        b: sb,
        ascId: na.ascendancyId || nb.ascendancyId || null,
        isArc: false,
      };
    }

    getActiveClass() {
      return this.classes[this.state.classIndex] || this.classes[0];
    }

    getPlayableAscendancies(classIdx = this.state.classIndex) {
      const cls = this.classes[classIdx];
      if (!cls) return [];
      return (cls.ascendancies || []).filter((a) => Boolean(a.name));
    }

    getActiveAscendancy() {
      if (!this.state.ascendancyId) return null;
      return this.getPlayableAscendancies().find((a) => a.id === this.state.ascendancyId) || null;
    }

    getBaseAscId(asc = this.getActiveAscendancy()) {
      if (!asc) return null;
      return asc.id === "Witch3b" ? "Witch3" : asc.id;
    }

    getAscOffset() {
      const asc = this.getActiveAscendancy();
      if (!asc) return { dx: 0, dy: 0, baseAscId: null };
      const baseAscId = this.getBaseAscId(asc);
      const startId = this.ascStartByAscId.get(baseAscId);
      const startNode = startId ? this.nodes[startId] : null;
      if (!startNode) return { dx: 0, dy: 0, baseAscId };
      return {
        dx: -(asc.offsetX || 0) - startNode.x,
        dy: -(asc.offsetY || 0) - startNode.y,
        baseAscId,
      };
    }

    getNodeWorldPos(nid) {
      const n = this.nodes[nid];
      if (!n || n.x === undefined) return null;
      if (n.ascendancyId) {
        const asc = this.getActiveAscendancy();
        const baseAscId = this.getBaseAscId(asc);
        if (!asc || n.ascendancyId !== baseAscId) return null;
        const { dx, dy } = this.getAscOffset();
        return { x: n.x + dx, y: n.y + dy };
      }
      return { x: n.x, y: n.y };
    }

    isNodeInCurrentTree(nid) {
      const n = this.nodes[nid];
      if (!n || nid === "root") return false;
      if (!n.ascendancyId) return true;
      if (!this.state.showAscCenter) return false;
      const baseAscId = this.getBaseAscId();
      return Boolean(baseAscId && n.ascendancyId === baseAscId);
    }

    getEffectiveNode(nid) {
      const base = this.nodes[nid];
      if (!base) return null;
      let eff = Object.assign({}, base);

      const cls = this.getActiveClass();
      if (cls && cls.overridePairs && !Array.isArray(cls.overridePairs) && cls.overridePairs[nid] !== undefined) {
        const ov = this.skillOverrides[String(cls.overridePairs[nid])];
        if (ov) {
          eff = Object.assign(eff, ov, {
            x: base.x,
            y: base.y,
            group: base.group,
            orbit: base.orbit,
            in: base.in,
            out: base.out,
            connections: base.connections,
            ascendancyId: base.ascendancyId,
            isGenericAttribute: base.isGenericAttribute,
          });
        }
      }

      const asc = this.getActiveAscendancy();
      if (asc && asc.overridePairs && !Array.isArray(asc.overridePairs) && asc.overridePairs[nid] !== undefined) {
        const ov = this.skillOverrides[String(asc.overridePairs[nid])];
        if (ov) {
          eff = Object.assign(eff, ov, {
            x: base.x,
            y: base.y,
            group: base.group,
            orbit: base.orbit,
            in: base.in,
            out: base.out,
            connections: base.connections,
            ascendancyId: base.ascendancyId,
          });
        }
      }

      if (base.isGenericAttribute) {
        let ovId = this.state.attrChoices[nid];
        const hasTraveller = this.state.ascAllocated.has(PATHFINDER_TRAVELLERS_WISDOM_ID);
        if (!hasTraveller && (ovId === GENERIC_ATTR_IDS.dmg || ovId === GENERIC_ATTR_IDS.def || ovId === GENERIC_ATTR_IDS.cost)) {
          ovId = GENERIC_ATTR_IDS.str;
        }
        if (!ovId) {
          ovId = GENERIC_ATTR_IDS[this.state.autoAttr] || GENERIC_ATTR_IDS.str;
        }
        const ov = this.skillOverrides[String(ovId)];
        if (ov) {
          eff = Object.assign(eff, ov, {
            x: base.x,
            y: base.y,
            group: base.group,
            orbit: base.orbit,
            in: base.in,
            out: base.out,
            connections: base.connections,
            isGenericAttribute: true,
            chosenOverrideId: String(ovId),
          });
        }
      }

      return eff;
    }

    getActiveUnlockIds() {
      const ids = new Set();
      for (const id of this.state.mainAllocated) ids.add(Number(id));
      for (const id of this.state.set1Allocated) ids.add(Number(id));
      for (const id of this.state.set2Allocated) ids.add(Number(id));
      for (const id of this.state.ascAllocated) {
        ids.add(Number(id));
        const ve = this.state.variantChoices[id];
        if (ve !== undefined && ve !== null) ids.add(Number(ve));
      }
      for (const id of [...this.state.mainAllocated, ...this.state.set1Allocated, ...this.state.set2Allocated]) {
        const ve = this.state.variantChoices[id];
        if (ve !== undefined && ve !== null) ids.add(Number(ve));
      }
      return ids;
    }

    isNodeUnlocked(nid, unlockIds = null) {
      const n = this.nodes[nid];
      if (!n) return false;
      const uc = n.unlockConstraint;
      if (!uc) return true;
      const asc = this.getActiveAscendancy();
      if (uc.ascendancy && (!asc || asc.id !== uc.ascendancy)) return false;
      const activeIds = unlockIds || this.getActiveUnlockIds();
      return (uc.nodes || []).every((req) => activeIds.has(Number(req)));
    }

    getMainRootNodes() {
      const roots = [];
      const primary = this.classStartByIndex.get(this.state.classIndex);
      if (primary) roots.push(primary);
      // Pathfinder Path Seeker (16433) extra starting point
      if (this.state.ascAllocated.has(PATHFINDER_PATH_SEEKER_ID)) {
        const eff = this.state.variantChoices[PATHFINDER_PATH_SEEKER_ID];
        if (Number(eff) === PATH_SEEKER_SORC_EFFECT) {
          const sorcStart = this.classStartByIndex.get(7);
          if (sorcStart && !roots.includes(sorcStart)) roots.push(sorcStart);
        } else if (Number(eff) === PATH_SEEKER_WARRIOR_EFFECT) {
          const warStart = this.classStartByIndex.get(6);
          if (warStart && !roots.includes(warStart)) roots.push(warStart);
        }
      }
      return roots;
    }

    setClass(classIdx, ascendancyId = undefined, resetMain = true) {
      if (classIdx < 0 || classIdx >= this.classes.length) return;
      this.state.classIndex = classIdx;
      const ascs = this.getPlayableAscendancies(classIdx);
      if (ascendancyId !== undefined) {
        this.state.ascendancyId = ascs.some((a) => a.id === ascendancyId) ? ascendancyId : null;
      } else {
        this.state.ascendancyId = ascs.length > 0 ? ascs[0].id : null;
      }

      if (resetMain) {
        this.state.mainAllocated.clear();
        this.state.set1Allocated.clear();
        this.state.set2Allocated.clear();
        this.state.attrChoices = {};
        this.state.anointedNodeId = null;
        const rootId = this.classStartByIndex.get(classIdx);
        if (rootId) this.state.mainAllocated.add(rootId);
      }

      this.state.ascAllocated.clear();
      this.state.variantChoices = {};
      const baseAscId = this.getBaseAscId();
      if (baseAscId) {
        const ascStart = this.ascStartByAscId.get(baseAscId);
        if (ascStart) this.state.ascAllocated.add(ascStart);
      }

      this.pruneDisconnected();
    }

    setAscendancy(ascId) {
      const ascs = this.getPlayableAscendancies();
      if (ascId && !ascs.some((a) => a.id === ascId)) return;
      this.state.ascendancyId = ascId || null;
      this.state.ascAllocated.clear();
      const baseAscId = this.getBaseAscId();
      if (baseAscId) {
        const ascStart = this.ascStartByAscId.get(baseAscId);
        if (ascStart) this.state.ascAllocated.add(ascStart);
      }
      // Clean variant choices of ascendancy nodes
      for (const k of Object.keys(this.state.variantChoices)) {
        if (this.nodes[k] && this.nodes[k].ascendancyId) {
          delete this.state.variantChoices[k];
        }
      }
      this.pruneDisconnected();
    }

    getAllocationState(nid) {
      if (this.state.mainAllocated.has(nid)) return "main";
      if (this.state.set1Allocated.has(nid)) return "set1";
      if (this.state.set2Allocated.has(nid)) return "set2";
      if (this.state.ascAllocated.has(nid)) return "asc";
      return null;
    }

    getNodeAscCost(nid) {
      const n = this.nodes[nid];
      if (!n || !n.ascendancyId) return 0;
      if (n.isAscendancyStart || n.isFree) return 0;
      return 1;
    }

    getBudget() {
      const levelPoints = Math.max(0, Math.min(99, (Number(this.state.level) || 100) - 1));
      const questPoints = Math.max(0, Math.min(24, Number(this.state.questPoints) || 0));

      let grantedPassivePoints = 0;
      let weaponPassiveBonus = 0;
      let ascSpent = 0;

      for (const nid of this.state.ascAllocated) {
        const n = this.nodes[nid];
        if (!n) continue;
        if (n.grantedPassivePoints) grantedPassivePoints += n.grantedPassivePoints;
        if (n.weaponPassivePointsGranted) weaponPassiveBonus += n.weaponPassivePointsGranted;
        ascSpent += this.getNodeAscCost(nid);
      }

      const maxTotalPoints = levelPoints + questPoints + grantedPassivePoints;
      const maxWeaponSetPoints = Math.min(maxTotalPoints, questPoints + weaponPassiveBonus);

      const roots = new Set(this.getMainRootNodes());
      let mainSpent = 0;
      for (const nid of this.state.mainAllocated) {
        if (!roots.has(nid)) mainSpent++;
      }
      const set1Spent = this.state.set1Allocated.size;
      const set2Spent = this.state.set2Allocated.size;
      const totalUsed = mainSpent + Math.max(set1Spent, set2Spent);

      const maxAscendancyPoints = Math.max(0, Math.min(8, Number(this.state.maxAscendancyPoints) || 0));

      return {
        levelPoints,
        questPoints,
        grantedPassivePoints,
        weaponPassiveBonus,
        maxTotalPoints,
        maxWeaponSetPoints,
        maxAscendancyPoints,
        mainSpent,
        set1Spent,
        set2Spent,
        totalUsed,
        ascSpent,
        remainingMain: Math.max(0, maxTotalPoints - totalUsed),
        remainingSet1: Math.max(
          0,
          Math.min(maxWeaponSetPoints - set1Spent, maxTotalPoints - (mainSpent + set1Spent))
        ),
        remainingSet2: Math.max(
          0,
          Math.min(maxWeaponSetPoints - set2Spent, maxTotalPoints - (mainSpent + set2Spent))
        ),
        remainingAsc: Math.max(0, maxAscendancyPoints - ascSpent),
      };
    }

    canNodeUseMode(nid, mode) {
      const n = this.nodes[nid];
      if (!n || n.isMastery || nid === "root") return false;
      if (n.ascendancyId) {
        return mode === "asc";
      }
      if (mode === "set1" || mode === "set2") {
        if (n.isKeystone || n.isJewelSocket) return false;
      }
      return mode === "main" || mode === "set1" || mode === "set2";
    }

    getModePoolAndNeighbors(mode) {
      if (mode === "asc") {
        const baseAscId = this.getBaseAscId();
        const startId = baseAscId ? this.ascStartByAscId.get(baseAscId) : null;
        return {
          roots: startId ? [startId] : [],
          allocated: this.state.ascAllocated,
          canTraverse: (id) => {
            const n = this.nodes[id];
            return Boolean(n && n.ascendancyId === baseAscId && this.isNodeUnlocked(id));
          },
        };
      }

      const roots = this.getMainRootNodes();
      const baseSet = new Set(this.state.mainAllocated);
      if (mode === "set1") {
        for (const id of this.state.set1Allocated) baseSet.add(id);
      } else if (mode === "set2") {
        for (const id of this.state.set2Allocated) baseSet.add(id);
      }
      return {
        roots,
        allocated: baseSet,
        canTraverse: (id) => {
          const n = this.nodes[id];
          if (!n || n.ascendancyId || n.isMastery) return false;
          if (!this.isNodeUnlocked(id)) return false;
          if (this.state.mainAllocated.has(id)) return true;
          if (mode === "set1" && this.state.set1Allocated.has(id)) return true;
          if (mode === "set2" && this.state.set2Allocated.has(id)) return true;
          // Unallocated node check for weapon set restriction
          if (mode === "set1" || mode === "set2") {
            if (n.isKeystone || n.isJewelSocket) return false;
          }
          // Mutual exclusion between set1 and set2 on the same node
          if (mode === "set1" && this.state.set2Allocated.has(id)) return false;
          if (mode === "set2" && this.state.set1Allocated.has(id)) return false;
          // Main mode cannot traverse through set1/set2 nodes unless converting them
          if (mode === "main" && (this.state.set1Allocated.has(id) || this.state.set2Allocated.has(id))) {
            return false;
          }
          return true;
        },
      };
    }

    findShortestPath(targetId, requestedMode = this.state.activeMode) {
      const target = this.nodes[targetId];
      if (!target || target.isMastery || targetId === "root") return null;
      if (!this.isNodeUnlocked(targetId)) return null;

      const mode = target.ascendancyId ? "asc" : requestedMode === "anoint" ? "main" : requestedMode;
      if (!this.canNodeUseMode(targetId, mode)) return null;

      // Special check for Smith of Kitava Manifold Master / Weapon Mastery limit (max 2 free weapon masteries)
      if (target.ascendancyId === "Duelist1" && target.isFree && (target.in || []).includes(MANIFOLD_MASTER_ID)) {
        const activeFreeMasteries = [...this.state.ascAllocated].filter((id) => {
          const m = this.nodes[id];
          return m && m.isFree && (m.in || []).includes(MANIFOLD_MASTER_ID);
        });
        if (!this.state.ascAllocated.has(targetId) && activeFreeMasteries.length >= 2) {
          return { error: "Máximo 2 Maestrías de Arma gratis con Manifold Master.", path: [], cost: 0, mode };
        }
      }

      // Special check for Traditions of Combat (isMultipleChoiceOption)
      if (target.isMultipleChoiceOption && target.multipleChoiceParent) {
        const pId = String(target.multipleChoiceParent);
        if (!this.state.ascAllocated.has(pId)) {
          // Will need parent first
        }
      }

      const pool = this.getModePoolAndNeighbors(mode);
      if (pool.allocated.has(targetId)) {
        return { path: [], cost: 0, mode };
      }

      // Multi-source BFS from all currently allocated nodes in pool (plus roots if not yet allocated)
      const queue = [];
      const parent = new Map();
      const visited = new Set();

      const seedNodes = new Set([...pool.allocated, ...pool.roots]);
      for (const s of seedNodes) {
        if (!this.nodes[s]) continue;
        visited.add(s);
        queue.push(s);
      }

      let found = false;
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        if (cur === targetId) {
          found = true;
          break;
        }
        const nbrs = this.adj.get(cur);
        if (!nbrs) continue;
        for (const nxt of nbrs) {
          if (visited.has(nxt)) continue;
          if (!pool.canTraverse(nxt)) continue;
          visited.add(nxt);
          parent.set(nxt, cur);
          queue.push(nxt);
        }
      }

      if (!found) return null;

      const path = [];
      let curr = targetId;
      while (curr !== undefined && !pool.allocated.has(curr)) {
        path.push(curr);
        curr = parent.get(curr);
      }
      path.reverse();

      let cost = 0;
      for (const id of path) {
        if (mode === "asc") cost += this.getNodeAscCost(id);
        else cost += 1;
      }

      return { path, cost, mode };
    }

    checkBudgetForPath(pathInfo) {
      if (!pathInfo || pathInfo.error) return { ok: false, reason: pathInfo ? pathInfo.error : "Sin ruta válida." };
      const b = this.getBudget();
      const { cost, mode } = pathInfo;
      if (mode === "asc") {
        if (cost > b.remainingAsc) {
          return { ok: false, reason: `Puntos de Ascendencia insuficientes (requiere ${cost}, disponibles ${b.remainingAsc}).` };
        }
        return { ok: true };
      }
      if (mode === "main") {
        if (cost > b.remainingMain) {
          return { ok: false, reason: `Puntos pasivos insuficientes (requiere ${cost}, disponibles ${b.remainingMain}).` };
        }
        return { ok: true };
      }
      if (mode === "set1") {
        if (cost > b.remainingSet1) {
          return { ok: false, reason: `Puntos de Set I insuficientes (requiere ${cost}, disponibles ${b.remainingSet1}).` };
        }
        return { ok: true };
      }
      if (mode === "set2") {
        if (cost > b.remainingSet2) {
          return { ok: false, reason: `Puntos de Set II insuficientes (requiere ${cost}, disponibles ${b.remainingSet2}).` };
        }
        return { ok: true };
      }
      return { ok: false, reason: "Modo inválido." };
    }

    allocatePath(targetId, requestedMode = this.state.activeMode) {
      const info = this.findShortestPath(targetId, requestedMode);
      if (!info) return { ok: false, reason: "No hay camino conectado hasta este nodo." };
      if (info.error) return { ok: false, reason: info.error };

      const target = this.nodes[targetId];
      // If Traditions of Combat multipleChoiceOption, replace sibling if one is already allocated
      if (target && target.isMultipleChoiceOption && target.multipleChoiceParent) {
        const parentStr = String(target.multipleChoiceParent);
        for (const id of [...this.state.ascAllocated]) {
          const m = this.nodes[id];
          if (m && m.isMultipleChoiceOption && String(m.multipleChoiceParent) === parentStr && id !== targetId) {
            this.state.ascAllocated.delete(id);
          }
        }
      }

      const newlyAllocated = [];
      for (const id of info.path) {
        if (info.mode === "asc") this.state.ascAllocated.add(id);
        else if (info.mode === "set1") this.state.set1Allocated.add(id);
        else if (info.mode === "set2") this.state.set2Allocated.add(id);
        else this.state.mainAllocated.add(id);

        const n = this.nodes[id];
        if (n && n.isGenericAttribute && !this.state.attrChoices[id]) {
          const defKey = this.state.autoAttr === "ask" ? "str" : this.state.autoAttr;
          this.state.attrChoices[id] = GENERIC_ATTR_IDS[defKey] || GENERIC_ATTR_IDS.str;
        }
        newlyAllocated.push(id);
      }

      this.bumpRev();
      return { ok: true, allocated: newlyAllocated, mode: info.mode, cost: info.cost };
    }

    _computeConnectedSubset(roots, allowedSet) {
      const reached = new Set();
      const queue = [];
      for (const r of roots) {
        if (allowedSet.has(r) && !reached.has(r)) {
          reached.add(r);
          queue.push(r);
        }
      }
      let head = 0;
      while (head < queue.length) {
        const cur = queue[head++];
        const nbrs = this.adj.get(cur);
        if (!nbrs) continue;
        for (const nxt of nbrs) {
          if (allowedSet.has(nxt) && !reached.has(nxt)) {
            reached.add(nxt);
            queue.push(nxt);
          }
        }
      }
      return reached;
    }

    getCascadeRefund(nid) {
      const allocMode = this.getAllocationState(nid);
      if (!allocMode) return [];

      const n = this.nodes[nid];
      if (!n) return [];
      // Cannot refund primary class start or ascendancy start
      if (nid === this.classStartByIndex.get(this.state.classIndex)) return null;
      if (n.isAscendancyStart) return null;

      if (allocMode === "asc") {
        const baseAscId = this.getBaseAscId();
        const ascRoot = baseAscId ? [this.ascStartByAscId.get(baseAscId)] : [];
        const testAsc = new Set(this.state.ascAllocated);
        testAsc.delete(nid);
        // Remove nodes whose unlockConstraint depended on nid
        let changed = true;
        while (changed) {
          changed = false;
          const activeIds = new Set([...this.state.mainAllocated, ...this.state.set1Allocated, ...this.state.set2Allocated, ...testAsc].map(Number));
          for (const id of [...testAsc]) {
            const m = this.nodes[id];
            if (m && m.unlockConstraint && !(m.unlockConstraint.nodes || []).every((req) => activeIds.has(Number(req)))) {
              testAsc.delete(id);
              changed = true;
            }
          }
        }
        const reached = this._computeConnectedSubset(ascRoot, testAsc);
        const removed = [];
        for (const id of this.state.ascAllocated) {
          if (!reached.has(id)) removed.push(id);
        }
        return removed;
      }

      // Main / Set1 / Set2 simulation
      const testMain = new Set(this.state.mainAllocated);
      const testSet1 = new Set(this.state.set1Allocated);
      const testSet2 = new Set(this.state.set2Allocated);
      testMain.delete(nid);
      testSet1.delete(nid);
      testSet2.delete(nid);

      const roots = this.getMainRootNodes();
      const reachedMain = this._computeConnectedSubset(roots, testMain);

      const pool1 = new Set([...reachedMain, ...testSet1]);
      const reached1 = this._computeConnectedSubset(roots, pool1);

      const pool2 = new Set([...reachedMain, ...testSet2]);
      const reached2 = this._computeConnectedSubset(roots, pool2);

      const removed = [];
      for (const id of this.state.mainAllocated) {
        if (!reachedMain.has(id)) removed.push(id);
      }
      for (const id of this.state.set1Allocated) {
        if (!reached1.has(id)) removed.push(id);
      }
      for (const id of this.state.set2Allocated) {
        if (!reached2.has(id)) removed.push(id);
      }
      return removed;
    }

    deallocate(nid, allowCascade = false) {
      const removed = this.getCascadeRefund(nid);
      if (removed === null) {
        return { ok: false, reason: "El nodo inicial no se puede desasignar." };
      }
      if (removed.length === 0) return { ok: false, reason: "Nodo no asignado." };
      if (removed.length > 1 && !allowCascade) {
        return {
          ok: false,
          needsCascade: true,
          count: removed.length,
          removed,
          reason: `Desasignar este nodo desconectaría ${removed.length - 1} nodo(s). Usa Shift+Clic para reembolsar la rama.`,
        };
      }

      for (const id of removed) {
        this.state.mainAllocated.delete(id);
        this.state.set1Allocated.delete(id);
        this.state.set2Allocated.delete(id);
        this.state.ascAllocated.delete(id);
        delete this.state.variantChoices[id];
      }
      this.pruneDisconnected();
      return { ok: true, removed };
    }

    pruneDisconnected() {
      const roots = this.getMainRootNodes();
      let changed = true;
      while (changed) {
        changed = false;
        const unlockIds = this.getActiveUnlockIds();

        for (const id of [...this.state.mainAllocated]) {
          if (!this.isNodeUnlocked(id, unlockIds)) {
            this.state.mainAllocated.delete(id);
            changed = true;
          }
        }
        for (const id of [...this.state.set1Allocated]) {
          if (!this.isNodeUnlocked(id, unlockIds)) {
            this.state.set1Allocated.delete(id);
            changed = true;
          }
        }
        for (const id of [...this.state.set2Allocated]) {
          if (!this.isNodeUnlocked(id, unlockIds)) {
            this.state.set2Allocated.delete(id);
            changed = true;
          }
        }
        for (const id of [...this.state.ascAllocated]) {
          if (!this.isNodeUnlocked(id, unlockIds)) {
            this.state.ascAllocated.delete(id);
            changed = true;
          }
        }

        const reachedMain = this._computeConnectedSubset(roots, this.state.mainAllocated);
        if (reachedMain.size !== this.state.mainAllocated.size) {
          this.state.mainAllocated = reachedMain;
          changed = true;
        }
        const reached1 = this._computeConnectedSubset(roots, new Set([...reachedMain, ...this.state.set1Allocated]));
        for (const id of [...this.state.set1Allocated]) {
          if (!reached1.has(id)) {
            this.state.set1Allocated.delete(id);
            changed = true;
          }
        }
        const reached2 = this._computeConnectedSubset(roots, new Set([...reachedMain, ...this.state.set2Allocated]));
        for (const id of [...this.state.set2Allocated]) {
          if (!reached2.has(id)) {
            this.state.set2Allocated.delete(id);
            changed = true;
          }
        }

        const baseAscId = this.getBaseAscId();
        if (baseAscId) {
          const ascRoot = [this.ascStartByAscId.get(baseAscId)].filter(Boolean);
          const reachedAsc = this._computeConnectedSubset(ascRoot, this.state.ascAllocated);
          if (reachedAsc.size !== this.state.ascAllocated.size) {
            this.state.ascAllocated = reachedAsc;
            changed = true;
          }
        }
      }
      this.bumpRev();
    }

    setAttributeChoice(nid, overrideId) {
      if (!this.nodes[nid] || !this.nodes[nid].isGenericAttribute) return;
      this.state.attrChoices[nid] = String(overrideId);
      this.bumpRev();
    }

    setVariantChoice(nid, effectId) {
      this.state.variantChoices[nid] = Number(effectId);
      this.pruneDisconnected();
    }

    toggleAnoint(nid) {
      const n = this.nodes[nid];
      if (!n || !n.isNotable || !Array.isArray(n.recipe) || n.recipe.length === 0) {
        return { ok: false, reason: "Solo los Notables con receta de Emociones Destiladas pueden instilarse en el amuleto." };
      }
      if (this.state.anointedNodeId === nid) {
        this.state.anointedNodeId = null;
        this.bumpRev();
        return { ok: true, anointed: null };
      }
      this.state.anointedNodeId = nid;
      this.bumpRev();
      return { ok: true, anointed: nid };
    }

    resetTree() {
      this.setClass(this.state.classIndex, this.state.ascendancyId, true);
    }

    // ==========================================================================
    // STATS AGGREGATOR
    // ==========================================================================
    getActiveNodeEntries(setMode = "set1") {
      const entries = [];
      const seen = new Set();

      const addEntry = (nid, sourceType) => {
        if (seen.has(nid)) return;
        seen.add(nid);
        const eff = this.getEffectiveNode(nid);
        if (!eff) return;
        let stats = [...(eff.stats || [])];
        if (eff.isMultipleChoiceVariant && Array.isArray(eff.variantEffects)) {
          const chosenId = this.state.variantChoices[nid];
          const chosen = eff.variantEffects.find((v) => v.effect === chosenId) || eff.variantEffects[0];
          if (chosen) {
            if (Array.isArray(chosen.stats)) stats = stats.concat(chosen.stats);
            eff._chosenVariant = chosen;
          }
        }
        entries.push({ nid, node: eff, sourceType, stats });
      };

      for (const nid of this.state.mainAllocated) addEntry(nid, "Normal");
      if (setMode === "set1") {
        for (const nid of this.state.set1Allocated) addEntry(nid, "Set I");
      } else if (setMode === "set2") {
        for (const nid of this.state.set2Allocated) addEntry(nid, "Set II");
      }
      for (const nid of this.state.ascAllocated) addEntry(nid, "Ascendencia");
      if (this.state.anointedNodeId && !seen.has(this.state.anointedNodeId)) {
        addEntry(this.state.anointedNodeId, "Instilado");
      }

      return entries;
    }

    aggregateStats(setMode = "set1") {
      const cls = this.getActiveClass();
      const baseStr = cls ? cls.base_str || 0 : 7;
      const baseDex = cls ? cls.base_dex || 0 : 7;
      const baseInt = cls ? cls.base_int || 0 : 7;

      let flatStr = 0;
      let flatDex = 0;
      let flatInt = 0;
      let pctStr = 0;
      let pctDex = 0;
      let pctInt = 0;
      let pctAllAttr = 0;

      const entries = this.getActiveNodeEntries(setMode);
      const keystones = [];
      const notables = [];
      const ascNodes = [];
      const jewelSockets = [];
      const grantedSkills = [];

      const aggMap = new Map();

      for (const entry of entries) {
        const { nid, node, sourceType, stats } = entry;
        if (node.isKeystone) keystones.push(entry);
        else if (node.isJewelSocket) jewelSockets.push(entry);
        else if (node.ascendancyId && !node.isAscendancyStart) ascNodes.push(entry);
        else if (node.isNotable) notables.push(entry);

        const gSkill = (node._chosenVariant && node._chosenVariant.grantedSkill) || node.grantedSkill;
        if (gSkill) {
          grantedSkills.push({ nid, nodeName: node.name, skill: gSkill, sourceType });
        }

        for (const rawBlock of stats) {
          for (const rawLine of String(rawBlock).split("\n")) {
            const clean = cleanStatText(rawLine).trim();
            if (!clean) continue;

            // Parse attributes accurately from clean text (prevents double counting with grantedStrength/Dex/Int)
            let m;
            if ((m = clean.match(/^\+(\d+)\s+to\s+Strength$/i))) flatStr += Number(m[1]);
            else if ((m = clean.match(/^\+(\d+)\s+to\s+Dexterity$/i))) flatDex += Number(m[1]);
            else if ((m = clean.match(/^\+(\d+)\s+to\s+Intelligence$/i))) flatInt += Number(m[1]);
            else if ((m = clean.match(/^\+(\d+)\s+to\s+Strength and Dexterity$/i))) {
              flatStr += Number(m[1]);
              flatDex += Number(m[1]);
            } else if ((m = clean.match(/^\+(\d+)\s+to\s+Strength and Intelligence$/i))) {
              flatStr += Number(m[1]);
              flatInt += Number(m[1]);
            } else if ((m = clean.match(/^\+(\d+)\s+to\s+Dexterity and Intelligence$/i))) {
              flatDex += Number(m[1]);
              flatInt += Number(m[1]);
            } else if ((m = clean.match(/^\+(\d+)\s+to\s+all Attributes$/i))) {
              flatStr += Number(m[1]);
              flatDex += Number(m[1]);
              flatInt += Number(m[1]);
            } else if ((m = clean.match(/^(\d+(?:\.\d+)?)%\s+increased Strength$/i))) pctStr += Number(m[1]);
            else if ((m = clean.match(/^(\d+(?:\.\d+)?)%\s+increased Dexterity$/i))) pctDex += Number(m[1]);
            else if ((m = clean.match(/^(\d+(?:\.\d+)?)%\s+increased Intelligence$/i))) pctInt += Number(m[1]);
            else if ((m = clean.match(/^(\d+(?:\.\d+)?)%\s+increased Attributes$/i))) pctAllAttr += Number(m[1]);

            this._addStatLineToAggregator(aggMap, clean, {
              nid,
              name: node.name || "Passive",
              sourceType,
              rawLine: clean,
            });
          }
        }
      }

      const totalStr = Math.floor((baseStr + flatStr) * (1 + (pctStr + pctAllAttr) / 100));
      const totalDex = Math.floor((baseDex + flatDex) * (1 + (pctDex + pctAllAttr) / 100));
      const totalInt = Math.floor((baseInt + flatInt) * (1 + (pctInt + pctAllAttr) / 100));

      const grouped = {
        keystones: [],
        offense: [],
        defense: [],
        utility: [],
      };

      for (const item of aggMap.values()) {
        const displayText = item.renderText();
        const cat = categorizeStat(displayText);
        grouped[cat].push({
          key: item.key,
          text: displayText,
          totalValue: item.totalValue,
          count: item.sources.length,
          sources: item.sources,
          category: cat,
        });
      }

      for (const cat of Object.keys(grouped)) {
        grouped[cat].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
      }

      // Compute path efficiency
      const roots = new Set(this.getMainRootNodes());
      const nonRootMainAndSet = entries.filter(
        (e) => !roots.has(e.nid) && !e.node.isAscendancyStart && e.sourceType !== "Instilado"
      );
      const highValueCount = nonRootMainAndSet.filter(
        (e) => e.node.isNotable || e.node.isKeystone || e.node.isJewelSocket || e.sourceType === "Ascendencia"
      ).length;
      const efficiency =
        nonRootMainAndSet.length > 0 ? Math.round((highValueCount / nonRootMainAndSet.length) * 100) : 0;

      return {
        setMode,
        attributes: {
          baseStr,
          baseDex,
          baseInt,
          flatStr,
          flatDex,
          flatInt,
          pctStr: pctStr + pctAllAttr,
          pctDex: pctDex + pctAllAttr,
          pctInt: pctInt + pctAllAttr,
          totalStr,
          totalDex,
          totalInt,
          inherentLife: totalStr * 2,
          inherentAccuracy: totalDex * 5,
          inherentMana: totalInt * 2,
        },
        grouped,
        allStats: [...grouped.keystones, ...grouped.offense, ...grouped.defense, ...grouped.utility],
        keystones,
        notables,
        ascNodes,
        jewelSockets,
        grantedSkills,
        anointedEntry: this.state.anointedNodeId
          ? entries.find((e) => e.nid === this.state.anointedNodeId) || null
          : null,
        efficiency,
        totalActiveNodes: nonRootMainAndSet.length,
      };
    }

    _addStatLineToAggregator(aggMap, clean, source) {
      // Check range "Adds X to Y ..."
      const rangeMatch = clean.match(/^(.*?\bAdds\s+)(\d+(?:\.\d+)?)(\s+to\s+)(\d+(?:\.\d+)?)(.*)$/i);
      if (rangeMatch) {
        const key = `RANGE:${rangeMatch[1]}#to#${rangeMatch[5]}`;
        if (!aggMap.has(key)) {
          aggMap.set(key, {
            key,
            minVal: 0,
            maxVal: 0,
            sources: [],
            renderText() {
              return `${rangeMatch[1]}${formatNumber(this.minVal)}${rangeMatch[3]}${formatNumber(this.maxVal)}${rangeMatch[5]}`;
            },
          });
        }
        const entry = aggMap.get(key);
        entry.minVal += Number(rangeMatch[2]);
        entry.maxVal += Number(rangeMatch[4]);
        entry.sources.push(source);
        return;
      }

      // Match single numeric value in line (most PoE modifiers)
      const numMatches = [...clean.matchAll(/([+-]?\d+(?:\.\d+)?)/g)];
      if (numMatches.length === 1) {
        const m = numMatches[0];
        const rawNum = m[1];
        const hasPlus = rawNum.startsWith("+");
        const val = Number(rawNum);
        const prefix = clean.slice(0, m.index);
        const suffix = clean.slice(m.index + rawNum.length);
        const key = `NUM:${hasPlus ? "+" : ""}${prefix}#${suffix}`;

        if (!aggMap.has(key)) {
          aggMap.set(key, {
            key,
            totalValue: 0,
            hasPlus,
            prefix,
            suffix,
            sources: [],
            renderText() {
              const sign = this.hasPlus && this.totalValue >= 0 ? "+" : "";
              return `${this.prefix}${sign}${formatNumber(this.totalValue)}${this.suffix}`;
            },
          });
        }
        const entry = aggMap.get(key);
        entry.totalValue += val;
        entry.sources.push(source);
        return;
      }

      // Exact text grouping for multi-number or zero-number lines
      const key = `TEXT:${clean}`;
      if (!aggMap.has(key)) {
        aggMap.set(key, {
          key,
          totalValue: null,
          sources: [],
          renderText() {
            return clean;
          },
        });
      }
      aggMap.get(key).sources.push(source);
    }

    compareWeaponSets() {
      const s1 = this.aggregateStats("set1");
      const s2 = this.aggregateStats("set2");
      const map1 = new Map(s1.allStats.map((x) => [x.key, x]));
      const map2 = new Map(s2.allStats.map((x) => [x.key, x]));
      const allKeys = new Set([...map1.keys(), ...map2.keys()]);
      const diffs = [];
      for (const k of allKeys) {
        const a = map1.get(k);
        const b = map2.get(k);
        const textA = a ? a.text : "—";
        const textB = b ? b.text : "—";
        if (textA !== textB) {
          diffs.push({ key: k, set1Text: textA, set2Text: textB });
        }
      }
      return { set1: s1, set2: s2, diffs };
    }

    // ==========================================================================
    // SERIALIZATION & AI EXPORT
    // ==========================================================================
    encodeBuild() {
      const payload = {
        v: 1,
        c: this.state.classIndex,
        a: this.state.ascendancyId,
        l: this.state.level,
        q: this.state.questPoints,
        am: this.state.maxAscendancyPoints,
        m: [...this.state.mainAllocated],
        s1: [...this.state.set1Allocated],
        s2: [...this.state.set2Allocated],
        as: [...this.state.ascAllocated],
        ac: this.state.attrChoices,
        vc: this.state.variantChoices,
        an: this.state.anointedNodeId,
        meta: {
          n: this.state.buildName || "",
          sk: this.state.buildSkills || "",
          g: this.state.aiGoal || "full_build",
          nt: this.state.aiNotes || "",
        },
      };
      return toBase64Url(JSON.stringify(payload));
    }

    decodeBuild(inputStr) {
      let raw = String(inputStr || "").trim();
      const idx = raw.indexOf("#build=");
      if (idx !== -1) raw = raw.slice(idx + 7);
      const parsed = JSON.parse(fromBase64Url(raw));
      if (!parsed || parsed.v !== 1) throw new Error("Formato de build no compatible.");

      this.state.classIndex = Number(parsed.c) || 0;
      this.state.ascendancyId = parsed.a || null;
      this.state.level = Math.max(1, Math.min(100, Number(parsed.l) || 100));
      this.state.questPoints = Math.max(0, Math.min(24, Number(parsed.q) || 24));
      this.state.maxAscendancyPoints = Math.max(0, Math.min(8, Number(parsed.am) ?? 8));

      this.state.mainAllocated = new Set((parsed.m || []).map(String));
      this.state.set1Allocated = new Set((parsed.s1 || []).map(String));
      this.state.set2Allocated = new Set((parsed.s2 || []).map(String));
      this.state.ascAllocated = new Set((parsed.as || []).map(String));
      this.state.attrChoices = parsed.ac || {};
      this.state.variantChoices = parsed.vc || {};
      this.state.anointedNodeId = parsed.an ? String(parsed.an) : null;

      if (parsed.meta) {
        this.state.buildName = parsed.meta.n || "";
        this.state.buildSkills = parsed.meta.sk || "";
        this.state.aiGoal = parsed.meta.g || "full_build";
        this.state.aiNotes = parsed.meta.nt || "";
      }

      const rootId = this.classStartByIndex.get(this.state.classIndex);
      if (rootId) this.state.mainAllocated.add(rootId);
      const baseAscId = this.getBaseAscId();
      if (baseAscId) {
        const ascStart = this.ascStartByAscId.get(baseAscId);
        if (ascStart) this.state.ascAllocated.add(ascStart);
      }
      this.pruneDisconnected();
      return true;
    }

    generateStatsText(setMode = "set1") {
      const cls = this.getActiveClass();
      const asc = this.getActiveAscendancy();
      const budget = this.getBudget();
      const agg = this.aggregateStats(setMode);
      const lines = [];

      lines.push(`=== Path of Exile 2 — Resumen de Estadísticas (${setMode === "set2" ? "Set II" : "Set I"}) ===`);
      lines.push(
        `Clase: ${cls.name} | Ascendencia: ${asc ? asc.name : "Ninguna"} | Nivel: ${this.state.level} | Misiones: ${budget.questPoints}/24`
      );
      lines.push(
        `Puntos: Pasivos ${budget.totalUsed}/${budget.maxTotalPoints} (Normal: ${budget.mainSpent}, Set I: ${budget.set1Spent}/${budget.maxWeaponSetPoints}, Set II: ${budget.set2Spent}/${budget.maxWeaponSetPoints}) | Ascendencia: ${budget.ascSpent}/${budget.maxAscendancyPoints}`
      );
      lines.push(
        `Atributos Totales: STR ${agg.attributes.totalStr} (+${agg.attributes.inherentLife} Life) | DEX ${agg.attributes.totalDex} (+${agg.attributes.inherentAccuracy} Accuracy) | INT ${agg.attributes.totalInt} (+${agg.attributes.inherentMana} Mana)`
      );
      lines.push("");

      const catLabels = [
        ["keystones", "Keystones, Habilidades y Efectos Únicos"],
        ["offense", "Ofensiva"],
        ["defense", "Defensas"],
        ["utility", "Espíritu, Esbirros y Utilidad"],
      ];
      for (const [k, label] of catLabels) {
        if (agg.grouped[k].length === 0) continue;
        lines.push(`--- ${label} ---`);
        for (const s of agg.grouped[k]) {
          lines.push(`• ${s.text}${s.count > 1 ? ` (x${s.count} nodos)` : ""}`);
        }
        lines.push("");
      }
      return lines.join("\n");
    }

    generateAiPrompt() {
      const cls = this.getActiveClass();
      const asc = this.getActiveAscendancy();
      const budget = this.getBudget();
      const s1 = this.aggregateStats("set1");
      const comp = this.compareWeaponSets();

      const goalTextMap = {
        full_build:
          "Diseña la build completa alrededor de este árbol (habilidades activas y gemas de soporte de PoE 2, equipo recomendado, estadísticas prioritarias en ítems, espíritu/auras, frascos y rotación de combate).",
        optimize_tree:
          "Analiza las rutas de mi árbol actual, identifica nodos poco eficientes o redundantes y propón optimizaciones exactas respetando los límites de puntos de PoE 2.",
        defense:
          "Analiza las defensas actuales del árbol y propón ajustes en el árbol, equipo y capas defensivas para sobrevivir al contenido endgame.",
        dps: "Analiza los multiplicadores ofensivos del árbol y dime cómo maximizar el daño y escalar mejor con habilidades y equipo.",
        leveling:
          "Organiza un orden óptimo de progresión de nodos (Actos 1-3, Cruel y Maps) hasta alcanzar esta distribución final.",
      };

      const md = [];
      md.push(`# Path of Exile 2 — Solicitud de Análisis / Build para IA`);
      if (this.state.buildName) md.push(`**Build:** ${this.state.buildName}`);
      if (this.state.buildSkills) md.push(`**Habilidad(es) / Arma pensada:** ${this.state.buildSkills}`);
      md.push(`**Objetivo:** ${goalTextMap[this.state.aiGoal] || goalTextMap.full_build}`);
      if (this.state.aiNotes) md.push(`**Notas del jugador:** ${this.state.aiNotes}`);
      md.push("");

      md.push(`## 1. Datos Generales y Límites del Juego (PoE 2)`);
      md.push(`- **Clase:** ${cls.name}`);
      md.push(`- **Ascendencia:** ${asc ? asc.name : "Sin ascendencia seleccionada"}`);
      md.push(`- **Nivel:** ${this.state.level} (Puntos por nivel: ${budget.levelPoints}, Misiones: ${budget.questPoints}/24)`);
      md.push(
        `- **Puntos Pasivos Usados:** ${budget.totalUsed} / ${budget.maxTotalPoints} (Normal: ${budget.mainSpent}, Set I: ${budget.set1Spent}/${budget.maxWeaponSetPoints}, Set II: ${budget.set2Spent}/${budget.maxWeaponSetPoints})`
      );
      md.push(`- **Puntos de Ascendencia Usados:** ${budget.ascSpent} / ${budget.maxAscendancyPoints}`);
      md.push(`- **Huecos de Joya Desbloqueados:** ${s1.jewelSockets.length}`);
      if (s1.anointedEntry) {
        const rec = (s1.anointedEntry.node.recipe || []).join(", ");
        md.push(`- **Notable Instilado en Amuleto:** ${s1.anointedEntry.node.name}${rec ? ` (${rec})` : ""}`);
      }
      md.push("");

      md.push(`## 2. Atributos Totales del Árbol`);
      md.push(`- **Strength:** ${s1.attributes.totalStr} (otorga +${s1.attributes.inherentLife} Max Life)`);
      md.push(`- **Dexterity:** ${s1.attributes.totalDex} (otorga +${s1.attributes.inherentAccuracy} Accuracy Rating)`);
      md.push(`- **Intelligence:** ${s1.attributes.totalInt} (otorga +${s1.attributes.inherentMana} Max Mana)`);
      md.push("");

      if (s1.ascNodes.length > 0) {
        md.push(`## 3. Nodos de Ascendencia Asignados`);
        for (const e of s1.ascNodes) {
          md.push(`- **${e.node.name}**: ${e.stats.map(cleanStatText).join(" | ")}`);
        }
        md.push("");
      }

      if (s1.keystones.length > 0) {
        md.push(`## 4. Keystones Activas`);
        for (const e of s1.keystones) {
          md.push(`- **${e.node.name}**: ${e.stats.map(cleanStatText).join(" | ")}`);
        }
        md.push("");
      }

      if (s1.notables.length > 0) {
        md.push(`## 5. Notables Asignados (${s1.notables.length})`);
        md.push(s1.notables.map((e) => e.node.name).join(", "));
        md.push("");
      }

      md.push(`## 6. Resumen Agregado de Estadísticas (Set I activo)`);
      const catNames = [
        ["keystones", "Efectos Únicos y Habilidades"],
        ["offense", "Ofensiva"],
        ["defense", "Defensas"],
        ["utility", "Espíritu, Esbirros y Utilidad"],
      ];
      for (const [k, label] of catNames) {
        if (s1.grouped[k].length === 0) continue;
        md.push(`### ${label}`);
        for (const s of s1.grouped[k]) {
          md.push(`- ${s.text}`);
        }
        md.push("");
      }

      if (budget.set1Spent > 0 || budget.set2Spent > 0) {
        md.push(`## 7. Diferencias entre Set de Armas I y Set de Armas II`);
        if (comp.diffs.length === 0) {
          md.push(`- Ambos sets tienen las mismas estadísticas.`);
        } else {
          for (const d of comp.diffs) {
            md.push(`- Set I: \`${d.set1Text}\`  ⇄  Set II: \`${d.set2Text}\``);
          }
        }
        md.push("");
      }

      md.push(`## 8. Instrucciones para la Respuesta`);
      md.push(
        `Por favor ten en cuenta únicamente mecánicas actuales de **Path of Exile 2** (no PoE 1: usa Spirit, gemas de soporte con restricción por build, Weapon Set Passive Points, Dodge Roll, Stun/Ailment Threshold, etc.) y respeta el límite restante de puntos (${budget.remainingMain} pasivos / ${budget.remainingAsc} ascendencia).`
      );
      return md.join("\n");
    }
  }

  // ============================================================================
  // SPRITE ATLAS MANAGER (CANVAS 2D, NO CORS ISSUES ON FILE://)
  // ============================================================================
  class SpriteManager {
    constructor(assetBase, atlases, onLoadCallback) {
      this.assetBase = assetBase || "../poe2-skilltree-export-main/assets/";
      this.atlases = atlases || {};
      this.onLoad = onLoadCallback;
      this.images = new Map();
      this.iconLookup = new Map();

      // Build case-insensitive suffix lookup for skills / skills-disabled / mastery-effect
      this._buildIconLookup("skills");
      this._buildIconLookup("skills-disabled");
      this._buildIconLookup("mastery-effect-active");
      this._buildIconLookup("mastery-effect-disabled");

      const preload = [
        "background",
        "group-background",
        "frame",
        "skills",
        "skills-disabled",
        "jewel",
        "mastery-effect-active",
        "mastery-effect-disabled",
      ];
      for (const name of preload) this.getAtlasImage(name);
    }

    _buildIconLookup(atlasName) {
      const atlas = this.atlases[atlasName];
      if (!atlas || !atlas.frames) return;
      const map = new Map();
      for (const fullKey of Object.keys(atlas.frames)) {
        const colonIdx = fullKey.indexOf(":");
        const suffix = (colonIdx !== -1 ? fullKey.slice(colonIdx + 1) : fullKey).toLowerCase();
        if (!map.has(suffix)) map.set(suffix, fullKey);
      }
      this.iconLookup.set(atlasName, map);
    }

    getAtlasImage(atlasName) {
      const atlas = this.atlases[atlasName];
      if (!atlas || !atlas.meta || !atlas.meta.image) return null;
      if (this.images.has(atlasName)) return this.images.get(atlasName);

      const img = new Image();
      const record = { img, loaded: false, error: false };
      img.onload = () => {
        record.loaded = true;
        if (this.onLoad) this.onLoad(atlasName);
      };
      img.onerror = () => {
        record.error = true;
      };
      img.src = this.assetBase + atlas.meta.image;
      this.images.set(atlasName, record);
      return record;
    }

    getFrame(atlasName, frameKey) {
      const atlas = this.atlases[atlasName];
      if (!atlas || !atlas.frames) return null;
      return atlas.frames[frameKey] ? atlas.frames[frameKey].frame : null;
    }

    getIconFrame(atlasName, iconPath) {
      if (!iconPath) return null;
      const map = this.iconLookup.get(atlasName);
      if (!map) return null;
      const key = map.get(iconPath.toLowerCase());
      if (!key) return null;
      return this.getFrame(atlasName, key);
    }

    drawSpriteCentered(ctx, atlasName, frameRect, wx, wy, scaleFactor = 1.0) {
      if (!frameRect) return false;
      const rec = this.getAtlasImage(atlasName);
      if (!rec || !rec.loaded) return false;
      const w = frameRect.w * WORLD_PER_PX * scaleFactor;
      const h = frameRect.h * WORLD_PER_PX * scaleFactor;
      ctx.drawImage(
        rec.img,
        frameRect.x,
        frameRect.y,
        frameRect.w,
        frameRect.h,
        wx - w / 2,
        wy - h / 2,
        w,
        h
      );
      return true;
    }
  }

  // ============================================================================
  // CANVAS TREE RENDERER
  // ============================================================================
  class TreeRenderer {
    constructor(canvas, engine, sprites) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.engine = engine;
      this.sprites = sprites;

      this.cam = { x: 0, y: 0, zoom: 0.085 };
      this.hoverNodeId = null;
      this.hoverPath = null;
      this.hoverRefund = null;
      this.searchMatches = new Set();
      this.needsRender = true;
      this._bgPattern = null;
      this._cacheMeta = null;
      this._cachedUnlockIds = null;
      this._cachedOneStepReachable = null;

      this._resize();
    }

    _isCacheValid() {
      const st = this.engine.state;
      const c = this._cacheMeta;
      return (
        c !== null &&
        c.rev === (this.engine.stateRev || 0) &&
        c.classIndex === st.classIndex &&
        c.ascendancyId === st.ascendancyId &&
        c.mainSize === st.mainAllocated.size &&
        c.set1Size === st.set1Allocated.size &&
        c.set2Size === st.set2Allocated.size &&
        c.ascSize === st.ascAllocated.size &&
        c.showHidden === st.showHiddenNodes
      );
    }

    _getCachedUnlockIds() {
      if (!this._isCacheValid() || !this._cachedUnlockIds) {
        const st = this.engine.state;
        this._cacheMeta = {
          rev: this.engine.stateRev || 0,
          classIndex: st.classIndex,
          ascendancyId: st.ascendancyId,
          mainSize: st.mainAllocated.size,
          set1Size: st.set1Allocated.size,
          set2Size: st.set2Allocated.size,
          ascSize: st.ascAllocated.size,
          showHidden: st.showHiddenNodes,
        };
        this._cachedUnlockIds = this.engine.getActiveUnlockIds();
        this._cachedOneStepReachable = null;
      }
      return this._cachedUnlockIds;
    }

    _resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(100, rect.width);
      this.height = Math.max(100, rect.height);
      this.dpr = dpr;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.needsRender = true;
    }

    worldToScreen(wx, wy) {
      return {
        x: (wx - this.cam.x) * this.cam.zoom + this.width / 2,
        y: (wy - this.cam.y) * this.cam.zoom + this.height / 2,
      };
    }

    screenToWorld(sx, sy) {
      return {
        x: (sx - this.width / 2) / this.cam.zoom + this.cam.x,
        y: (sy - this.height / 2) / this.cam.zoom + this.cam.y,
      };
    }

    centerOn(wx, wy, zoom = null) {
      this.cam.x = wx;
      this.cam.y = wy;
      if (zoom !== null) this.cam.zoom = Math.max(0.018, Math.min(0.95, zoom));
      this.needsRender = true;
    }

    centerOnClassStart() {
      const rootId = this.engine.classStartByIndex.get(this.engine.state.classIndex);
      const pos = rootId ? this.engine.getNodeWorldPos(rootId) : { x: 0, y: 0 };
      if (pos) this.centerOn(pos.x, pos.y, 0.14);
    }

    fitWholeTree() {
      const d = this.engine.data;
      const w = (d.max_x || 22000) - (d.min_x || -22000);
      const h = (d.max_y || 20000) - (d.min_y || -20000);
      const z = Math.min((this.width * 0.85) / (w * 0.55), (this.height * 0.85) / (h * 0.55));
      this.centerOn(0, 0, Math.max(0.022, Math.min(0.08, z)));
    }

    hitTest(sx, sy) {
      const wp = this.screenToWorld(sx, sy);
      const unlockIds = this._getCachedUnlockIds();
      let bestId = null;
      let bestDist = Infinity;

      for (const nid of this.engine.drawableNodeIds) {
        const n = this.engine.nodes[nid];
        if (!n) continue;
        if (!this.engine.isNodeInCurrentTree(nid)) continue;
        if (!this.engine.state.showHiddenNodes && !this.engine.isNodeUnlocked(nid, unlockIds)) continue;
        const pos = this.engine.getNodeWorldPos(nid);
        if (!pos) continue;

        let hitR = 52;
        if (n.isKeystone) hitR = 98;
        else if (n.isNotable || n.isJewelSocket) hitR = 72;
        else if (Array.isArray(n.classStartIndex)) hitR = 90;

        const dist = Math.hypot(wp.x - pos.x, wp.y - pos.y);
        if (dist <= hitR && dist < bestDist) {
          bestDist = dist;
          bestId = nid;
        }
      }
      return bestId;
    }

    render() {
      this.needsRender = false;
      const ctx = this.ctx;
      const dpr = this.dpr;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Background fill + tiled background.webp
      ctx.fillStyle = "#06070a";
      ctx.fillRect(0, 0, this.width, this.height);

      const bgRec = this.sprites.getAtlasImage("background");
      if (bgRec && bgRec.loaded) {
        if (!this._bgPattern) this._bgPattern = ctx.createPattern(bgRec.img, "repeat");
        if (this._bgPattern) {
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = this._bgPattern;
          ctx.fillRect(0, 0, this.width, this.height);
          ctx.restore();
        }
      }

      // World transform
      ctx.translate(this.width / 2, this.height / 2);
      ctx.scale(this.cam.zoom, this.cam.zoom);
      ctx.translate(-this.cam.x, -this.cam.y);

      const halfW = this.width / 2 / this.cam.zoom + 350;
      const halfH = this.height / 2 / this.cam.zoom + 350;
      const minX = this.cam.x - halfW;
      const maxX = this.cam.x + halfW;
      const minY = this.cam.y - halfH;
      const maxY = this.cam.y + halfH;

      const unlockIds = this._getCachedUnlockIds();
      const baseAscId = this.engine.getBaseAscId();
      const ascOffset = this.engine.getAscOffset();

      // 2. Center Wheel: Class/Ascendancy portrait + MainCircle frame
      this._drawCenterWheel(ctx);

      // 3. Mastery Background Effects (behind lines, cull if very zoomed out)
      if (this.cam.zoom >= 0.03) {
        for (const nid of this.engine.masteryNodeIds) {
          const n = this.engine.nodes[nid];
          if (!n || !n.activeEffectImage) continue;
          if (!this.engine.isNodeInCurrentTree(nid)) continue;
          if (!this.engine.state.showHiddenNodes && !this.engine.isNodeUnlocked(nid, unlockIds)) continue;
          const pos = this.engine.getNodeWorldPos(nid);
          if (!pos || pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;

          const nbrs = this.engine.masteryNeighbors.get(nid);
          let active = false;
          if (nbrs) {
            for (const mId of nbrs) {
              if (this.engine.getAllocationState(mId)) {
                active = true;
                break;
              }
            }
          }
          const atlasName = active ? "mastery-effect-active" : "mastery-effect-disabled";
          const frame = this.sprites.getIconFrame(atlasName, n.activeEffectImage);
          if (frame) {
            ctx.save();
            ctx.globalAlpha = active ? 0.78 : 0.42;
            this.sprites.drawSpriteCentered(ctx, atlasName, frame, pos.x, pos.y, 1.0);
            ctx.restore();
          }
        }
      }

      // 4. Edges (Curved Arcs + Straight Lines)
      const hoverPathSet = new Set(this.hoverPath && this.hoverPath.path ? this.hoverPath.path : []);
      const hoverRefundSet = new Set(this.hoverRefund || []);

      for (const e of this.engine.edges) {
        if (e.ascId) {
          if (!this.engine.state.showAscCenter || e.ascId !== baseAscId) continue;
        }
        const na = this.engine.nodes[e.a];
        const nb = this.engine.nodes[e.b];
        if (!this.engine.state.showHiddenNodes) {
          if (!this.engine.isNodeUnlocked(e.a, unlockIds) || !this.engine.isNodeUnlocked(e.b, unlockIds)) continue;
        }
        const pa = this.engine.getNodeWorldPos(e.a);
        const pb = this.engine.getNodeWorldPos(e.b);
        if (!pa || !pb) continue;
        if (
          Math.max(pa.x, pb.x) < minX - 400 ||
          Math.min(pa.x, pb.x) > maxX + 400 ||
          Math.max(pa.y, pb.y) < minY - 400 ||
          Math.min(pa.y, pb.y) > maxY + 400
        ) {
          continue;
        }

        const sa = this.engine.getAllocationState(e.a);
        const sb = this.engine.getAllocationState(e.b);
        const isRefundEdge =
          hoverRefundSet.size > 0 &&
          ((hoverRefundSet.has(e.a) && (sb || hoverRefundSet.has(e.b))) ||
            (hoverRefundSet.has(e.b) && (sa || hoverRefundSet.has(e.a))));
        const isPreviewEdge =
          hoverPathSet.size > 0 &&
          ((hoverPathSet.has(e.a) && (sb || hoverPathSet.has(e.b))) ||
            (hoverPathSet.has(e.b) && (sa || hoverPathSet.has(e.a))));

        let stroke = "#3a3228";
        let lineW = 10;
        let alpha = 0.85;

        if (!this.engine.isNodeUnlocked(e.a, unlockIds) || !this.engine.isNodeUnlocked(e.b, unlockIds)) {
          stroke = "#47356e";
          alpha = 0.32;
        } else if (isRefundEdge) {
          stroke = "#e54b4b";
          lineW = 16;
          alpha = 0.95;
        } else if (sa && sb) {
          if (sa === "set1" || sb === "set1") stroke = "#e65353";
          else if (sa === "set2" || sb === "set2") stroke = "#3ad09b";
          else if (sa === "asc" || sb === "asc") stroke = "#f0c772";
          else stroke = "#e8c064";
          lineW = 15;
          alpha = 1.0;
        } else if (isPreviewEdge) {
          stroke = "#f5b841";
          lineW = 14;
          alpha = 0.95;
        } else if (sa || sb) {
          stroke = "#7a6646";
          lineW = 11;
          alpha = 0.9;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineW;
        ctx.lineCap = "round";
        ctx.beginPath();
        if (e.isArc) {
          const cx = e.ascId ? e.cx + ascOffset.dx : e.cx;
          const cy = e.ascId ? e.cy + ascOffset.dy : e.cy;
          ctx.arc(cx, cy, e.r, e.a1, e.a2, e.anticlockwise);
        } else {
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
        }
        ctx.stroke();

        // Subtle inner highlight on allocated edges
        if (sa && sb && !isRefundEdge) {
          ctx.strokeStyle = "rgba(255, 245, 210, 0.35)";
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Nodes
      const oneStepReachable = this._getOneStepReachableSet(unlockIds);
      const searchActive = this.searchMatches.size > 0;

      for (const nid of this.engine.drawableNodeIds) {
        const baseNode = this.engine.nodes[nid];
        if (!baseNode) continue;
        if (!this.engine.isNodeInCurrentTree(nid)) continue;
        const unlocked = this.engine.isNodeUnlocked(nid, unlockIds);
        if (!this.engine.state.showHiddenNodes && !unlocked) continue;

        const pos = this.engine.getNodeWorldPos(nid);
        if (!pos || pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;

        const eff = this.engine.getEffectiveNode(nid);
        const allocState = this.engine.getAllocationState(nid);
        const isCanAlloc = !allocState && oneStepReachable.has(nid);
        const isInPreview = hoverPathSet.has(nid);
        const isInRefund = hoverRefundSet.has(nid);
        const isAnointed = this.engine.state.anointedNodeId === nid;
        const isHovered = this.hoverNodeId === nid;
        const isSearchMatch = this.searchMatches.has(nid);

        ctx.save();
        if (!unlocked) ctx.globalAlpha = 0.36;
        else if (searchActive && !isSearchMatch && !allocState && !isHovered) ctx.globalAlpha = 0.42;

        // Class Start node special marker
        if (Array.isArray(baseNode.classStartIndex)) {
          const isActiveClassStart = this.engine.getMainRootNodes().includes(nid);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, isActiveClassStart ? 66 : 48, 0, Math.PI * 2);
          ctx.fillStyle = isActiveClassStart ? "rgba(232, 192, 100, 0.25)" : "rgba(25, 25, 32, 0.7)";
          ctx.fill();
          ctx.lineWidth = isActiveClassStart ? 8 : 5;
          ctx.strokeStyle = isActiveClassStart ? "#f2d28b" : "#5e5344";
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // Draw Skill Icon
        if (eff.icon) {
          const iconAtlas = allocState || isCanAlloc || isInPreview || isAnointed ? "skills" : "skills-disabled";
          const iconFrame = this.sprites.getIconFrame(iconAtlas, eff.icon);
          if (iconFrame) {
            this.sprites.drawSpriteCentered(ctx, iconAtlas, iconFrame, pos.x, pos.y, 1.0);
          }
        }

        // Draw Official Frame
        const frameKey = this._pickFrameKey(baseNode, allocState, isCanAlloc || isInPreview);
        const frameRect = this.sprites.getFrame("frame", frameKey);
        if (frameRect) {
          this.sprites.drawSpriteCentered(ctx, "frame", frameRect, pos.x, pos.y, 1.0);
        } else {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, baseNode.isKeystone ? 75 : baseNode.isNotable ? 55 : 38, 0, Math.PI * 2);
          ctx.lineWidth = 6;
          ctx.strokeStyle = allocState ? "#e8c064" : "#5c5040";
          ctx.stroke();
        }

        // Colored overlays for Weapon Set I / II, Anoint, Preview, Refund, Search
        const ringR = baseNode.isKeystone ? 98 : baseNode.isNotable || baseNode.isJewelSocket ? 68 : 46;

        if (allocState === "set1") {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
          ctx.lineWidth = 8;
          ctx.strokeStyle = "#e65353";
          ctx.stroke();
        } else if (allocState === "set2") {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
          ctx.lineWidth = 8;
          ctx.strokeStyle = "#3ad09b";
          ctx.stroke();
        }

        if (isAnointed) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR + 10, 0, Math.PI * 2);
          ctx.lineWidth = 8;
          ctx.strokeStyle = "#b07eff";
          ctx.stroke();
        }

        if (isInRefund) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR + 8, 0, Math.PI * 2);
          ctx.lineWidth = 9;
          ctx.strokeStyle = "#f04c4c";
          ctx.stroke();
        } else if (isInPreview) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR + 8, 0, Math.PI * 2);
          ctx.lineWidth = 8;
          ctx.strokeStyle = "#f7be4b";
          ctx.stroke();
        }

        if (isSearchMatch) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR + 18, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(8, 2.2 / this.cam.zoom);
          ctx.strokeStyle = "#50e3ff";
          ctx.stroke();
        }

        if (isHovered) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, ringR + 14, 0, Math.PI * 2);
          ctx.lineWidth = 6;
          ctx.strokeStyle = "#fff1c7";
          ctx.stroke();
        }

        // Generic Attribute badge when allocated and zoomed in enough
        if (allocState && baseNode.isGenericAttribute && this.cam.zoom > 0.05) {
          const ovId = eff.chosenOverrideId;
          let tag = "STR";
          let col = "#e25858";
          if (ovId === GENERIC_ATTR_IDS.dex) {
            tag = "DEX";
            col = "#43cf96";
          } else if (ovId === GENERIC_ATTR_IDS.int) {
            tag = "INT";
            col = "#5fa4ff";
          } else if (ovId === GENERIC_ATTR_IDS.dmg) {
            tag = "DMG";
            col = "#f0b24d";
          } else if (ovId === GENERIC_ATTR_IDS.def) {
            tag = "DEF";
            col = "#a9c5db";
          } else if (ovId === GENERIC_ATTR_IDS.cost) {
            tag = "CST";
            col = "#c794ff";
          }
          ctx.fillStyle = "rgba(10, 12, 18, 0.9)";
          ctx.fillRect(pos.x - 28, pos.y + 34, 56, 22);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(pos.x - 28, pos.y + 34, 56, 22);
          ctx.fillStyle = col;
          ctx.font = "bold 15px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(tag, pos.x, pos.y + 45);
        }

        ctx.restore();
      }

      ctx.restore();
    }

    _drawCenterWheel(ctx) {
      const cls = this.engine.getActiveClass();
      const asc = this.engine.getActiveAscendancy();
      if (cls) {
        const bgAtlasName = `background-${cls.name.toLowerCase()}`;
        if (this.sprites.atlases[bgAtlasName]) {
          const prefix = `class${cls.name}`;
          const ascs = cls.ascendancies || [];
          const ascIdx = asc ? ascs.findIndex((a) => a.id === asc.id) : -1;
          const frameKey = ascIdx >= 0 ? `${prefix}:Class${ascIdx + 1}` : `${prefix}:Class0`;
          const rect = this.sprites.getFrame(bgAtlasName, frameKey) || this.sprites.getFrame(bgAtlasName, `${prefix}:Class0`);
          if (rect) {
            ctx.save();
            ctx.globalAlpha = 0.88;
            this.sprites.drawSpriteCentered(ctx, bgAtlasName, rect, 0, 0, 1.0);
            ctx.restore();
          }
        }
      }

      const circleKey = asc ? "startNode:MainCircleActive" : "startNode:MainCircle";
      const circleRect = this.sprites.getFrame("group-background", circleKey);
      if (circleRect) {
        this.sprites.drawSpriteCentered(ctx, "group-background", circleRect, 0, 0, 1.0);
      }
    }

    _pickFrameKey(n, allocState, canAlloc) {
      const suffix = allocState ? "Allocated" : canAlloc ? "CanAllocate" : "Unallocated";
      if (n.isAscendancyStart) return "frame:AscendancyStartNode";
      if (n.ascendancyId) {
        if (n.isMultipleChoice || n.isMultipleChoiceOption || n.isMultipleChoiceVariant) {
          return `frame:AscendancyFrameMultichoice${suffix}`;
        }
        if (n.isNotable) return `frame:AscendancyFrameNotable${suffix}`;
        return `frame:AscendancyFrameNormal${suffix}`;
      }
      if (n.isKeystone) return `frame:KeystoneFrame${suffix}`;
      if (n.isJewelSocket) return `frame:JewelFrame${suffix}`;
      if (n.unlockConstraint && n.unlockConstraint.ascendancy === "Druid1") {
        return n.isNotable ? `frame:OracleFrameNotable${suffix}` : `frame:OracleFrame${suffix}`;
      }
      if (n.isBlighted) return `frame:BlightedNotableFrame${suffix}`;
      if (n.isNotable) return `frame:NotableFrame${suffix}`;
      if (allocState) return "frame:PSSkillFrameActive";
      if (canAlloc) return "frame:PSSkillFrameHighlighted";
      return "frame:PSSkillFrame";
    }

    _getOneStepReachableSet(unlockIds) {
      if (this._isCacheValid() && this._cachedOneStepReachable) {
        return this._cachedOneStepReachable;
      }
      const ids = unlockIds || this._getCachedUnlockIds();
      const reachable = new Set();
      const allAlloc = [
        ...this.engine.state.mainAllocated,
        ...this.engine.state.set1Allocated,
        ...this.engine.state.set2Allocated,
        ...this.engine.state.ascAllocated,
      ];
      for (const id of allAlloc) {
        const nbrs = this.engine.adj.get(id);
        if (!nbrs) continue;
        for (const nb of nbrs) {
          if (!this.engine.getAllocationState(nb) && this.engine.isNodeUnlocked(nb, ids)) {
            reachable.add(nb);
          }
        }
      }
      this._cachedOneStepReachable = reachable;
      return reachable;
    }
  }

  // ============================================================================
  // BROWSER UI CONTROLLER
  // ============================================================================
  function initBrowserApp() {
    if (!global.POE2_TREE_DATA || !global.POE2_ATLASES) {
      document.body.innerHTML =
        '<div style="padding:30px;color:#f66;font-family:sans-serif">Error: No se cargó poe2-tree-data.js. Ejecuta <code>python build_bundle.py</code> primero.</div>';
      return;
    }

    const engine = new PlannerEngine(global.POE2_TREE_DATA);
    const canvas = document.getElementById("treeCanvas");
    let renderer = null;
    const sprites = new SpriteManager(global.POE2_ASSET_BASE, global.POE2_ATLASES, () => {
      if (renderer) renderer.needsRender = true;
    });
    renderer = new TreeRenderer(canvas, engine, sprites);
    global.Poe2Planner = { engine, renderer };

    // DOM refs
    const classSelect = document.getElementById("classSelect");
    const ascendancySelect = document.getElementById("ascendancySelect");
    const levelInput = document.getElementById("levelInput");
    const questInput = document.getElementById("questInput");
    const ascMaxSelect = document.getElementById("ascMaxSelect");

    const hudPassiveCount = document.getElementById("hudPassiveCount");
    const hudSet1Count = document.getElementById("hudSet1Count");
    const hudSet2Count = document.getElementById("hudSet2Count");
    const hudAscCount = document.getElementById("hudAscCount");

    const searchInput = document.getElementById("searchInput");
    const searchCount = document.getElementById("searchCount");
    const searchClearBtn = document.getElementById("searchClearBtn");
    const autoAttrSelect = document.getElementById("autoAttrSelect");
    const toggleChainRefundBtn = document.getElementById("toggleChainRefundBtn");
    const toggleAscCenterBtn = document.getElementById("toggleAscCenterBtn");
    const toggleHiddenNodesBtn = document.getElementById("toggleHiddenNodesBtn");

    const nodeTooltip = document.getElementById("nodeTooltip");
    const attrPopover = document.getElementById("attrPopover");
    const variantModal = document.getElementById("variantModal");
    const toastEl = document.getElementById("toast");

    const quickDrawer = document.getElementById("quickSummaryDrawer");
    const drawerToggleBtn = document.getElementById("drawerToggleBtn");
    const drawerCloseBtn = document.getElementById("drawerCloseBtn");

    let currentView = "tree";
    let statsViewSet = "set1";
    let statsFilterCat = "all";
    let statsSearchTerm = "";
    let drawerStatSet = "set1";
    let toastTimer = null;

    function showToast(msg, duration = 2600) {
      toastEl.textContent = msg;
      toastEl.classList.remove("hidden");
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.add("hidden"), duration);
    }

    function populateClassSelect() {
      classSelect.innerHTML = "";
      for (const idx of PLAYABLE_CLASS_ORDER) {
        const c = engine.classes[idx];
        if (!c) continue;
        const opt = document.createElement("option");
        opt.value = String(idx);
        const hasAsc = (c.ascendancies || []).some((a) => a.name);
        opt.textContent = hasAsc ? c.name : `${c.name} (Base)`;
        classSelect.appendChild(opt);
      }
      classSelect.value = String(engine.state.classIndex);
    }

    function populateAscendancySelect() {
      ascendancySelect.innerHTML = "";
      const noneOpt = document.createElement("option");
      noneOpt.value = "";
      noneOpt.textContent = "— Sin Ascendencia —";
      ascendancySelect.appendChild(noneOpt);

      for (const a of engine.getPlayableAscendancies()) {
        const opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = a.name;
        ascendancySelect.appendChild(opt);
      }
      ascendancySelect.value = engine.state.ascendancyId || "";
    }

    function updateHud() {
      const b = engine.getBudget();
      hudPassiveCount.textContent = `${b.totalUsed} / ${b.maxTotalPoints}`;
      hudSet1Count.textContent = `${b.set1Spent} / ${b.maxWeaponSetPoints}`;
      hudSet2Count.textContent = `${b.set2Spent} / ${b.maxWeaponSetPoints}`;
      hudAscCount.textContent = `${b.ascSpent} / ${b.maxAscendancyPoints}`;

      hudPassiveCount.parentElement.classList.toggle("at-cap", b.totalUsed >= b.maxTotalPoints);
      hudSet1Count.parentElement.classList.toggle("at-cap", b.set1Spent >= b.maxWeaponSetPoints);
      hudSet2Count.parentElement.classList.toggle("at-cap", b.set2Spent >= b.maxWeaponSetPoints);
      hudAscCount.parentElement.classList.toggle("at-cap", b.ascSpent >= b.maxAscendancyPoints);

      levelInput.value = String(engine.state.level);
      questInput.value = String(engine.state.questPoints);
      ascMaxSelect.value = String(engine.state.maxAscendancyPoints);
    }

    function saveSession() {
      if (global.__poe2V2Managed) return;
      try {
        localStorage.setItem("poe2_planner_autosave_v1", engine.encodeBuild());
      } catch (_) {}
    }

    function refreshAll() {
      updateHud();
      renderQuickDrawer();
      if (currentView === "stats") renderStatsView();
      if (currentView === "export") renderExportView();
      renderer.needsRender = true;
      saveSession();
    }

    // ==========================================================================
    // SEARCH
    // ==========================================================================
    function runSearch() {
      const q = searchInput.value.trim().toLowerCase();
      renderer.searchMatches.clear();
      if (!q) {
        searchCount.textContent = "";
        searchClearBtn.classList.add("hidden");
        renderer.needsRender = true;
        return;
      }
      searchClearBtn.classList.remove("hidden");
      const unlockIds = engine.getActiveUnlockIds();
      for (const nid of Object.keys(engine.nodes)) {
        if (!engine.isNodeInCurrentTree(nid)) continue;
        if (!engine.state.showHiddenNodes && !engine.isNodeUnlocked(nid, unlockIds)) continue;
        const eff = engine.getEffectiveNode(nid);
        if (!eff || eff.isMastery || nid === "root") continue;
        const hay = [
          eff.name || "",
          ...(eff.stats || []).map(cleanStatText),
          ...(eff.recipe || []),
        ]
          .join(" ")
          .toLowerCase();
        if (hay.includes(q)) renderer.searchMatches.add(nid);
      }
      searchCount.textContent = `${renderer.searchMatches.size}`;
      renderer.needsRender = true;
    }

    searchInput.addEventListener("input", runSearch);
    searchClearBtn.addEventListener("click", () => {
      searchInput.value = "";
      runSearch();
    });

    // ==========================================================================
    // VIEW SWITCHING
    // ==========================================================================
    function switchView(view) {
      currentView = view;
      document.querySelectorAll(".nav-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.view === view);
      });
      document.querySelectorAll(".view-pane").forEach((p) => {
        p.classList.toggle("active", p.id === `view-${view}`);
      });
      if (view === "tree") {
        renderer._resize();
        renderer.needsRender = true;
      } else if (view === "stats") {
        renderStatsView();
      } else if (view === "export") {
        renderExportView();
      }
    }

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (global.__poe2V2Managed) return;
        switchView(btn.dataset.view);
      });
    });
    const goFullStatsBtn = document.getElementById("goFullStatsBtn");
    if (goFullStatsBtn) goFullStatsBtn.addEventListener("click", () => switchView("stats"));
    const goExportBtn = document.getElementById("goExportBtn");
    if (goExportBtn) goExportBtn.addEventListener("click", () => switchView("export"));

    // ==========================================================================
    // TOPBAR & HUD CONTROLS
    // ==========================================================================
    classSelect.addEventListener("change", () => {
      engine.setClass(Number(classSelect.value), undefined, true);
      populateAscendancySelect();
      runSearch();
      renderer.centerOnClassStart();
      refreshAll();
    });

    ascendancySelect.addEventListener("change", () => {
      engine.setAscendancy(ascendancySelect.value || null);
      runSearch();
      refreshAll();
    });

    levelInput.addEventListener("change", () => {
      engine.state.level = Math.max(1, Math.min(100, Number(levelInput.value) || 100));
      refreshAll();
    });

    questInput.addEventListener("change", () => {
      engine.state.questPoints = Math.max(0, Math.min(24, Number(questInput.value) || 0));
      refreshAll();
    });

    ascMaxSelect.addEventListener("change", () => {
      engine.state.maxAscendancyPoints = Math.max(0, Math.min(8, Number(ascMaxSelect.value) || 0));
      refreshAll();
    });

    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        engine.state.activeMode = btn.dataset.mode;
        document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    autoAttrSelect.addEventListener("change", () => {
      engine.state.autoAttr = autoAttrSelect.value;
    });

    toggleChainRefundBtn.addEventListener("click", () => {
      engine.state.chainRefund = !engine.state.chainRefund;
      toggleChainRefundBtn.classList.toggle("active", engine.state.chainRefund);
      toggleChainRefundBtn.textContent = `⛓ Reembolso rama: ${engine.state.chainRefund ? "ON" : "OFF"}`;
    });

    toggleAscCenterBtn.addEventListener("click", () => {
      engine.state.showAscCenter = !engine.state.showAscCenter;
      toggleAscCenterBtn.classList.toggle("active", engine.state.showAscCenter);
      runSearch();
      renderer.needsRender = true;
    });

    toggleHiddenNodesBtn.addEventListener("click", () => {
      engine.state.showHiddenNodes = !engine.state.showHiddenNodes;
      toggleHiddenNodesBtn.classList.toggle("active", engine.state.showHiddenNodes);
      runSearch();
      renderer.needsRender = true;
    });

    document.getElementById("zoomInBtn").addEventListener("click", () => {
      renderer.centerOn(renderer.cam.x, renderer.cam.y, renderer.cam.zoom * 1.3);
    });
    document.getElementById("zoomOutBtn").addEventListener("click", () => {
      renderer.centerOn(renderer.cam.x, renderer.cam.y, renderer.cam.zoom / 1.3);
    });
    document.getElementById("centerClassBtn").addEventListener("click", () => renderer.centerOnClassStart());
    document.getElementById("centerAscBtn").addEventListener("click", () => renderer.centerOn(0, 0, 0.22));
    document.getElementById("fitTreeBtn").addEventListener("click", () => renderer.fitWholeTree());
    document.getElementById("resetTreeBtn").addEventListener("click", () => {
      const canEdit = typeof global.Poe2Planner.canEdit === "function" ? global.Poe2Planner.canEdit() : true;
      if (!canEdit) {
        showToast("🔒 Modo Solo Lectura activo — cambia a Edición para modificar nodos.");
        return;
      }
      engine.resetTree();
      showToast("Árbol reiniciado.");
      refreshAll();
      if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
    });

    drawerToggleBtn.addEventListener("click", () => {
      quickDrawer.classList.toggle("collapsed");
      drawerToggleBtn.classList.toggle("hidden", !quickDrawer.classList.contains("collapsed"));
    });
    drawerCloseBtn.addEventListener("click", () => {
      quickDrawer.classList.add("collapsed");
      drawerToggleBtn.classList.remove("hidden");
    });

    document.querySelectorAll(".mini-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        drawerStatSet = btn.dataset.statset;
        document.querySelectorAll(".mini-tab").forEach((b) => b.classList.toggle("active", b === btn));
        renderQuickDrawer();
      });
    });

    // ==========================================================================
    // TOOLTIP, ATTRIBUTE POPOVER & VARIANT MODAL
    // ==========================================================================
    function showTooltip(nid, sx, sy, shiftKey) {
      const eff = engine.getEffectiveNode(nid);
      if (!eff) {
        nodeTooltip.classList.add("hidden");
        return;
      }

      const allocState = engine.getAllocationState(nid);
      const unlocked = engine.isNodeUnlocked(nid);
      const typeParts = [];
      if (eff.ascendancyId) typeParts.push("Ascendencia");
      if (eff.isKeystone) typeParts.push("Keystone");
      else if (eff.isNotable) typeParts.push("Notable");
      else if (eff.isJewelSocket) typeParts.push("Hueco de Joya");
      else if (Array.isArray(eff.classStartIndex)) typeParts.push("Inicio de Clase");
      else if (eff.isGenericAttribute) typeParts.push("Atributo Genérico (Elegible)");
      else typeParts.push("Pasiva Pequeña");
      if (eff.isFree) typeParts.push("Gratis (0 pts)");

      const headCls = eff.isKeystone ? "keystone" : eff.ascendancyId ? "ascendancy" : "";
      const statsHtml = (eff.stats || [])
        .map((s) => escapeHtml(cleanStatText(s)).replace(/\n/g, "<br>"))
        .join("<br>");

      let skillHtml = "";
      const gSkill = eff.grantedSkill;
      if (gSkill && gSkill.typeLine) {
        skillHtml = `<div class="tt-skill"><strong>Habilidad: ${escapeHtml(gSkill.typeLine)}</strong><br>${escapeHtml(
          cleanStatText(gSkill.secDescrText || "")
        )}</div>`;
      }

      let recipeHtml = "";
      if (Array.isArray(eff.recipe) && eff.recipe.length > 0) {
        recipeHtml = `<div class="tt-recipe">💧 Receta Amuleto: ${eff.recipe.map(escapeHtml).join(" · ")}</div>`;
      }

      let flavourHtml = "";
      if (Array.isArray(eff.flavourText) && eff.flavourText.length > 0) {
        flavourHtml = `<div class="tt-flavour">${eff.flavourText.map(escapeHtml).join("<br>")}</div>`;
      }

      let statusHtml = "";
      if (!unlocked) {
        statusHtml = `<div class="tt-status err">🔒 Bloqueado por requisito de nodo/ascendencia.</div>`;
      } else if (allocState) {
        const modeNames = { main: "Normal", set1: "Set de Armas I", set2: "Set de Armas II", asc: "Ascendencia" };
        const extra = engine.state.anointedNodeId === nid ? " + Instilado en Amuleto" : "";
        const refundLen = renderer.hoverRefund ? renderer.hoverRefund.length : 0;
        if (shiftKey && refundLen > 1) {
          statusHtml = `<div class="tt-status warn">✓ Asignado (${modeNames[allocState]}) — Shift+Clic reembolsará ${refundLen} nodos</div>`;
        } else {
          statusHtml = `<div class="tt-status ok">✓ Asignado (${modeNames[allocState]}${extra})</div>`;
        }
      } else if (engine.state.anointedNodeId === nid) {
        statusHtml = `<div class="tt-status ok">💧 Instilado en Amuleto (0 puntos)</div>`;
      } else if (renderer.hoverPath) {
        const check = engine.checkBudgetForPath(renderer.hoverPath);
        if (check.ok) {
          statusHtml = `<div class="tt-status warn">Camino: ${renderer.hoverPath.cost} punto(s) necesario(s)</div>`;
        } else {
          statusHtml = `<div class="tt-status err">${escapeHtml(check.reason)}</div>`;
        }
      }

      nodeTooltip.innerHTML = `
        <div class="tt-head ${headCls}">
          <div class="tt-name">${escapeHtml(eff.name || "Nodo Pasivo")}</div>
          <div class="tt-type">${escapeHtml(typeParts.join(" · "))}</div>
        </div>
        <div class="tt-body">
          ${statsHtml ? `<div class="tt-stats">${statsHtml}</div>` : ""}
          ${skillHtml}
          ${recipeHtml}
          ${flavourHtml}
          ${statusHtml}
        </div>
      `;

      nodeTooltip.classList.remove("hidden");
      const pad = 16;
      const rect = nodeTooltip.getBoundingClientRect();
      let left = sx + pad;
      let top = sy + pad;
      if (left + rect.width > window.innerWidth - 8) left = sx - rect.width - pad;
      if (top + rect.height > window.innerHeight - 8) top = window.innerHeight - rect.height - 8;
      nodeTooltip.style.left = `${Math.max(8, left)}px`;
      nodeTooltip.style.top = `${Math.max(8, top)}px`;
    }

    function openAttrPopover(nid, sx, sy) {
      const hasTraveller = engine.state.ascAllocated.has(PATHFINDER_TRAVELLERS_WISDOM_ID);
      const options = [
        { id: GENERIC_ATTR_IDS.str, label: "+5 Fuerza (Strength)", cls: "attr-str" },
        { id: GENERIC_ATTR_IDS.dex, label: "+5 Destreza (Dexterity)", cls: "attr-dex" },
        { id: GENERIC_ATTR_IDS.int, label: "+5 Inteligencia (Intelligence)", cls: "attr-int" },
      ];
      if (hasTraveller) {
        options.push(
          { id: GENERIC_ATTR_IDS.dmg, label: "5% increased Damage", cls: "" },
          { id: GENERIC_ATTR_IDS.def, label: "5% increased Defences", cls: "" },
          { id: GENERIC_ATTR_IDS.cost, label: "5% increased Cost Efficiency", cls: "" }
        );
      }

      attrPopover.innerHTML = `<div class="attr-pop-title">Elegir atributo del nodo:</div>`;
      for (const opt of options) {
        const btn = document.createElement("button");
        btn.className = "attr-choice-btn";
        btn.innerHTML = `<span class="${opt.cls}">${escapeHtml(opt.label)}</span>`;
        btn.addEventListener("click", () => {
          const canEdit = typeof global.Poe2Planner.canEdit === "function" ? global.Poe2Planner.canEdit() : true;
          if (!canEdit) {
            attrPopover.classList.add("hidden");
            showToast("🔒 Modo Solo Lectura activo — cambia a Edición para modificar nodos.");
            return;
          }
          engine.setAttributeChoice(nid, opt.id);
          attrPopover.classList.add("hidden");
          refreshAll();
          if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
        });
        attrPopover.appendChild(btn);
      }

      attrPopover.classList.remove("hidden");
      attrPopover.style.left = `${Math.min(window.innerWidth - 230, Math.max(10, sx + 10))}px`;
      attrPopover.style.top = `${Math.min(window.innerHeight - 200, Math.max(10, sy + 10))}px`;
    }

    function openVariantModal(nid) {
      const n = engine.nodes[nid];
      if (!n || !Array.isArray(n.variantEffects) || n.variantEffects.length === 0) return;
      document.getElementById("variantModalTitle").textContent = n.name || "Seleccionar Variante";
      document.getElementById("variantModalSub").textContent =
        cleanStatText((n.stats || []).join(" · ")) || "Elige una especialización para este nodo:";

      const list = document.getElementById("variantOptionsList");
      list.innerHTML = "";
      const current = engine.state.variantChoices[nid];

      for (const ve of n.variantEffects) {
        const card = document.createElement("button");
        card.className = `variant-card${current === ve.effect ? " selected" : ""}`;
        const statsTxt = (ve.stats || []).map((s) => escapeHtml(cleanStatText(s))).join("<br>");
        const skillTxt =
          ve.grantedSkill && ve.grantedSkill.secDescrText
            ? `<div class="muted-desc" style="margin-top:4px">${escapeHtml(cleanStatText(ve.grantedSkill.secDescrText))}</div>`
            : "";
        card.innerHTML = `<div>${statsTxt}</div>${skillTxt}`;
        card.addEventListener("click", () => {
          const canEdit = typeof global.Poe2Planner.canEdit === "function" ? global.Poe2Planner.canEdit() : true;
          if (!canEdit) {
            variantModal.classList.add("hidden");
            showToast("🔒 Modo Solo Lectura activo — cambia a Edición para modificar nodos.");
            return;
          }
          engine.setVariantChoice(nid, ve.effect);
          variantModal.classList.add("hidden");
          runSearch();
          refreshAll();
          if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
        });
        list.appendChild(card);
      }
      variantModal.classList.remove("hidden");
    }

    document.getElementById("variantModalClose").addEventListener("click", () => {
      variantModal.classList.add("hidden");
    });

    // ==========================================================================
    // CANVAS POINTER & WHEEL INTERACTIONS
    // ==========================================================================
    const DRAG_THRESHOLD_PX = 5;
    let activePointerId = null;
    let isPointerDown = false;
    let isPanning = false;
    let dragStart = { x: 0, y: 0 };
    let camStart = { x: 0, y: 0 };
    let movedDist = 0;

    function isTreeViewActive() {
      const treePane = document.getElementById("view-tree");
      return treePane ? treePane.classList.contains("active") : currentView === "tree";
    }

    function stopPanning() {
      if (activePointerId !== null) {
        try {
          if (typeof canvas.hasPointerCapture === "function" && canvas.hasPointerCapture(activePointerId)) {
            canvas.releasePointerCapture(activePointerId);
          } else if (typeof canvas.releasePointerCapture === "function") {
            canvas.releasePointerCapture(activePointerId);
          }
        } catch (_) {}
      }
      activePointerId = null;
      isPointerDown = false;
      isPanning = false;
      movedDist = 0;
      canvas.classList.remove("dragging");
    }

    canvas.addEventListener("pointerdown", (e) => {
      attrPopover.classList.add("hidden");
      if (e.button !== 0 && e.button !== 1) return;
      if (e.button === 1) e.preventDefault();
      stopPanning();
      dragStart = { x: e.clientX, y: e.clientY };
      camStart = { x: renderer.cam.x, y: renderer.cam.y };
      activePointerId = e.pointerId;
      isPointerDown = true;
      isPanning = false;
      movedDist = 0;
      try {
        if (typeof canvas.setPointerCapture === "function") {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (_) {}
    });

    window.addEventListener("pointermove", (e) => {
      if (isPointerDown && (e.buttons & 5) === 0) {
        stopPanning();
        return;
      }

      if (isPointerDown) {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        movedDist = Math.hypot(dx, dy);
        if (isPanning || movedDist > DRAG_THRESHOLD_PX) {
          isPanning = true;
          canvas.classList.add("dragging");
          nodeTooltip.classList.add("hidden");
          renderer.cam.x = camStart.x - dx / renderer.cam.zoom;
          renderer.cam.y = camStart.y - dy / renderer.cam.zoom;
          renderer.needsRender = true;
        }
        return;
      }

      if (!isTreeViewActive()) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) {
        if (renderer.hoverNodeId !== null) {
          renderer.hoverNodeId = null;
          renderer.hoverPath = null;
          renderer.hoverRefund = null;
          renderer.needsRender = true;
        }
        canvas.classList.remove("pointer");
        nodeTooltip.classList.add("hidden");
        return;
      }

      const hit = renderer.hitTest(sx, sy);
      if (hit !== renderer.hoverNodeId) {
        renderer.hoverNodeId = hit;
        if (hit) {
          const alloc = engine.getAllocationState(hit);
          if (!alloc) {
            renderer.hoverPath = engine.findShortestPath(hit, engine.state.activeMode);
            renderer.hoverRefund = null;
          } else {
            renderer.hoverPath = null;
            renderer.hoverRefund = engine.getCascadeRefund(hit);
          }
        } else {
          renderer.hoverPath = null;
          renderer.hoverRefund = null;
        }
        renderer.needsRender = true;
      }

      if (hit) {
        canvas.classList.add("pointer");
        showTooltip(hit, e.clientX, e.clientY, e.shiftKey || engine.state.chainRefund);
      } else {
        canvas.classList.remove("pointer");
        nodeTooltip.classList.add("hidden");
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (!isPointerDown) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      const wasShortLeftClick = !isPanning && movedDist <= DRAG_THRESHOLD_PX && e.button === 0;
      stopPanning();

      if (!wasShortLeftClick || !isTreeViewActive()) return;

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const hit = renderer.hitTest(sx, sy);
      if (!hit) return;

      const targetNode = engine.nodes[hit];
      const canEdit = typeof global.Poe2Planner.canEdit === "function" ? global.Poe2Planner.canEdit() : true;
      if (!canEdit) {
        if (targetNode && targetNode.isJewelSocket && typeof global.Poe2Planner.onJewelSocketClick === "function") {
          global.Poe2Planner.onJewelSocketClick(hit);
        } else {
          showToast("🔒 Modo Solo Lectura activo — cambia a Edición para modificar nodos.");
        }
        return;
      }

      if (engine.state.activeMode === "anoint" && targetNode && !targetNode.ascendancyId) {
        const res = engine.toggleAnoint(hit);
        showToast(res.ok ? (res.anointed ? `Instilado: ${targetNode.name}` : "Instilado retirado.") : res.reason);
        refreshAll();
        if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
        return;
      }

      const existing = engine.getAllocationState(hit);
      if (existing) {
        const res = engine.deallocate(hit, e.shiftKey || engine.state.chainRefund);
        if (!res.ok) showToast(res.reason);
        else {
          renderer.hoverRefund = null;
          refreshAll();
          if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
        }
        return;
      }

      const res = engine.allocatePath(hit, engine.state.activeMode);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }

      if (targetNode && targetNode.isGenericAttribute && engine.state.autoAttr === "ask") {
        openAttrPopover(hit, e.clientX, e.clientY);
      } else if (targetNode && targetNode.isMultipleChoiceVariant && (targetNode.variantEffects || []).length > 0) {
        openVariantModal(hit);
      }

      renderer.hoverPath = null;
      refreshAll();
      if (typeof global.Poe2Planner.onTreeMutated === "function") global.Poe2Planner.onTreeMutated();
    });

    canvas.addEventListener("pointercancel", stopPanning);
    window.addEventListener("pointercancel", stopPanning);
    canvas.addEventListener("lostpointercapture", stopPanning);
    window.addEventListener("blur", stopPanning);
    document.addEventListener("visibilitychange", stopPanning);

    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const hit = renderer.hitTest(e.clientX - rect.left, e.clientY - rect.top);
      if (!hit) return;
      const n = engine.nodes[hit];
      if (!n) return;
      const alloc = engine.getAllocationState(hit);
      if (alloc && n.isJewelSocket && typeof global.Poe2Planner.onJewelSocketClick === "function") {
        global.Poe2Planner.onJewelSocketClick(hit);
        return;
      }
      const canEdit = typeof global.Poe2Planner.canEdit === "function" ? global.Poe2Planner.canEdit() : true;
      if (!canEdit) {
        showToast("🔒 Modo Solo Lectura activo — cambia a Edición para modificar nodos.");
        return;
      }
      if (n.isGenericAttribute) {
        openAttrPopover(hit, e.clientX, e.clientY);
      } else if (n.isMultipleChoiceVariant) {
        openVariantModal(hit);
      } else if (n.isNotable && Array.isArray(n.recipe) && n.recipe.length > 0) {
        const res = engine.toggleAnoint(hit);
        showToast(res.ok ? (res.anointed ? `Instilado en Amuleto: ${n.name}` : "Instilado retirado.") : res.reason);
        refreshAll();
        if (res.ok && typeof global.Poe2Planner.onTreeMutated === "function") {
          global.Poe2Planner.onTreeMutated();
        }
      }
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const before = renderer.screenToWorld(sx, sy);
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        const nextZoom = Math.max(0.018, Math.min(0.95, renderer.cam.zoom * factor));
        renderer.cam.zoom = nextZoom;
        const after = renderer.screenToWorld(sx, sy);
        renderer.cam.x += before.x - after.x;
        renderer.cam.y += before.y - after.y;
        renderer.needsRender = true;
      },
      { passive: false }
    );

    window.addEventListener("resize", () => renderer._resize());

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (!global.__poe2V2Managed) switchView("tree");
        searchInput.focus();
        searchInput.select();
        return;
      }
      if (typing) return;
      if (e.key === "/") {
        e.preventDefault();
        if (!global.__poe2V2Managed) switchView("tree");
        searchInput.focus();
      } else if (!global.__poe2V2Managed && e.key === "1") switchView("tree");
      else if (!global.__poe2V2Managed && e.key === "2") switchView("stats");
      else if (!global.__poe2V2Managed && e.key === "3") switchView("export");
      else if (e.key.toLowerCase() === "r" && isTreeViewActive()) renderer.centerOnClassStart();
    });

    // ==========================================================================
    // QUICK DRAWER RENDERING
    // ==========================================================================
    function renderQuickDrawer() {
      const agg = engine.aggregateStats(drawerStatSet);
      const a = agg.attributes;
      document.getElementById("drawerAttrs").innerHTML = `
        <div class="mini-attr-box"><div class="lbl">STR</div><div class="val attr-str">${a.totalStr}</div></div>
        <div class="mini-attr-box"><div class="lbl">DEX</div><div class="val attr-dex">${a.totalDex}</div></div>
        <div class="mini-attr-box"><div class="lbl">INT</div><div class="val attr-int">${a.totalInt}</div></div>
      `;

      const ksNames = agg.keystones.map((e) => e.node.name).join(", ") || "Ninguna";
      const ascNames = agg.ascNodes.map((e) => e.node.name).join(", ") || "Ninguno";
      document.getElementById("drawerHighlights").innerHTML = `
        <div><strong>Keystones:</strong> ${escapeHtml(ksNames)}</div>
        <div><strong>Ascendencia:</strong> ${escapeHtml(ascNames)}</div>
        <div><strong>Joyas:</strong> ${agg.jewelSockets.length} · <strong>Notables:</strong> ${agg.notables.length}</div>
      `;

      const list = document.getElementById("drawerStatsList");
      const top = agg.allStats.slice(0, 30);
      if (top.length === 0) {
        list.innerHTML = `<div class="muted-desc">Asigna nodos en el árbol para ver aquí tus estadísticas acumuladas.</div>`;
      } else {
        list.innerHTML = top
          .map((s) => `<div class="drawer-stat-item">${escapeHtml(s.text)}</div>`)
          .join("");
      }
    }

    // ==========================================================================
    // FULL STATS SUMMARY VIEW
    // ==========================================================================
    function jumpToNode(nid) {
      const pos = engine.getNodeWorldPos(nid);
      if (!pos) return;
      if (global.__poe2V2Managed) {
        const treeTab = document.querySelector('.nav-tab[data-view="tree"]');
        if (treeTab) treeTab.click();
        else switchView("tree");
      } else {
        switchView("tree");
      }
      renderer.centerOn(pos.x, pos.y, 0.25);
      renderer.hoverNodeId = nid;
      renderer.needsRender = true;
    }

    function renderStatsView() {
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const budget = engine.getBudget();
      const activeSet = statsViewSet === "compare" ? "set1" : statsViewSet;
      const agg = engine.aggregateStats(activeSet);

      document.getElementById("statsHeaderCard").innerHTML = `
        <div>
          <h2 class="stats-build-title">${escapeHtml(engine.state.buildName || `${cls.name} — ${asc ? asc.name : "Base"}`)}</h2>
          <div class="muted-desc">Nivel ${engine.state.level} · Misiones ${budget.questPoints}/24 · Eficiencia de ruta: ${agg.efficiency}% en Notables/Keystones/Ascendencia</div>
        </div>
        <div class="stats-meta-badges">
          <span class="meta-badge">Pasivos: <strong>${budget.totalUsed} / ${budget.maxTotalPoints}</strong></span>
          <span class="meta-badge">Normal: <strong>${budget.mainSpent}</strong></span>
          <span class="meta-badge">Set I: <strong>${budget.set1Spent} / ${budget.maxWeaponSetPoints}</strong></span>
          <span class="meta-badge">Set II: <strong>${budget.set2Spent} / ${budget.maxWeaponSetPoints}</strong></span>
          <span class="meta-badge">Ascendencia: <strong>${budget.ascSpent} / ${budget.maxAscendancyPoints}</strong></span>
          <span class="meta-badge">Huecos Joya: <strong>${agg.jewelSockets.length}</strong></span>
        </div>
      `;

      const a = agg.attributes;
      document.getElementById("statsAttrCards").innerHTML = `
        <div class="attr-stat-card">
          <div>
            <h4>FUERZA (STRENGTH)</h4>
            <div class="attr-big-num attr-str">${a.totalStr}</div>
          </div>
          <div class="attr-sub-info">
            Base ${a.baseStr} + Árbol ${a.flatStr}${a.pctStr ? ` (+${a.pctStr}%)` : ""}<br/>
            <strong style="color:#f5b0b0">+${a.inherentLife} Vida Máxima inherente</strong>
          </div>
        </div>
        <div class="attr-stat-card">
          <div>
            <h4>DESTREZA (DEXTERITY)</h4>
            <div class="attr-big-num attr-dex">${a.totalDex}</div>
          </div>
          <div class="attr-sub-info">
            Base ${a.baseDex} + Árbol ${a.flatDex}${a.pctDex ? ` (+${a.pctDex}%)` : ""}<br/>
            <strong style="color:#95f0ce">+${a.inherentAccuracy} Precisión inherente</strong>
          </div>
        </div>
        <div class="attr-stat-card">
          <div>
            <h4>INTELIGENCIA (INTELLIGENCE)</h4>
            <div class="attr-big-num attr-int">${a.totalInt}</div>
          </div>
          <div class="attr-sub-info">
            Base ${a.baseInt} + Árbol ${a.flatInt}${a.pctInt ? ` (+${a.pctInt}%)` : ""}<br/>
            <strong style="color:#a9ccff">+${a.inherentMana} Maná Máximo inherente</strong>
          </div>
        </div>
      `;

      const mainEl = document.getElementById("statsMainContent");
      if (statsViewSet === "compare") {
        const comp = engine.compareWeaponSets();
        mainEl.innerHTML = `
          <div class="stat-category-card" style="grid-column: 1 / -1;">
            <div class="stat-category-header">
              <h3>Comparativa Set de Armas I vs Set de Armas II</h3>
              <span class="stat-node-count">${comp.diffs.length} diferencia(s)</span>
            </div>
            <div style="padding:10px;overflow-x:auto;">
              ${
                comp.diffs.length === 0
                  ? '<div class="muted-desc">No hay diferencias entre Set I y Set II actualmente. Asigna nodos en modo Set I o Set II para comparar variantes de arma.</div>'
                  : `<table class="compare-table">
                      <thead><tr><th>Set de Armas I</th><th>Set de Armas II</th></tr></thead>
                      <tbody>${comp.diffs
                        .map((d) => `<tr><td style="color:#ff9e9e">${escapeHtml(d.set1Text)}</td><td style="color:#7ef0c5">${escapeHtml(d.set2Text)}</td></tr>`)
                        .join("")}</tbody>
                    </table>`
              }
            </div>
          </div>
        `;
      } else {
        const q = statsSearchTerm.trim().toLowerCase();
        const cats = [
          ["keystones", "Keystones, Habilidades y Efectos Únicos"],
          ["offense", "Ofensiva: Daño, Críticos, Velocidad y Estados"],
          ["defense", "Defensas: Vida, Maná, ES, Armadura, Evasión y Resistencias"],
          ["utility", "Espíritu, Esbirros, Tótems, Frascos y Utilidad"],
        ];

        const cardsHtml = [];
        for (const [catKey, title] of cats) {
          if (statsFilterCat !== "all" && statsFilterCat !== catKey) continue;
          const items = agg.grouped[catKey].filter((item) => {
            if (!q) return true;
            if (item.text.toLowerCase().includes(q)) return true;
            return item.sources.some((s) => s.name.toLowerCase().includes(q));
          });

          const rowsHtml =
            items.length === 0
              ? `<div class="muted-desc" style="padding:10px;">Sin modificadores en esta categoría.</div>`
              : items
                  .map(
                    (item) => `
                  <div class="stat-row" data-expand="0">
                    <div class="stat-row-main">
                      <span class="stat-row-text">${escapeHtml(item.text)}</span>
                      <span class="stat-node-count">${item.count} ${item.count === 1 ? "nodo" : "nodos"}</span>
                    </div>
                    <div class="stat-sources hidden">
                      ${item.sources
                        .map(
                          (src) => `
                        <div class="stat-source-item">
                          <span><strong>${escapeHtml(src.name)}</strong> (${escapeHtml(src.sourceType)}) — ${escapeHtml(src.rawLine)}</span>
                          <button class="jump-node-btn" data-jump="${escapeHtml(src.nid)}">📍 Ver</button>
                        </div>`
                        )
                        .join("")}
                    </div>
                  </div>`
                  )
                  .join("");

          cardsHtml.push(`
            <div class="stat-category-card">
              <div class="stat-category-header">
                <h3>${title}</h3>
                <span class="stat-node-count">${items.length}</span>
              </div>
              <div class="stat-rows">${rowsHtml}</div>
            </div>
          `);
        }
        mainEl.innerHTML = cardsHtml.join("");

        mainEl.querySelectorAll(".stat-row").forEach((row) => {
          row.addEventListener("click", (e) => {
            if (e.target.closest(".jump-node-btn")) return;
            row.querySelector(".stat-sources").classList.toggle("hidden");
          });
        });
        mainEl.querySelectorAll(".jump-node-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            jumpToNode(btn.dataset.jump);
          });
        });
      }

      // Bottom inventory cards
      const invGrid = document.getElementById("statsInventoryGrid");
      const renderInvCard = (title, items) => `
        <div class="stat-category-card">
          <div class="stat-category-header">
            <h3>${title}</h3>
            <span class="stat-node-count">${items.length}</span>
          </div>
          <div class="inventory-list">
            ${
              items.length === 0
                ? `<div class="muted-desc">Ninguno asignado aún.</div>`
                : items
                    .map(
                      (e) => `
                  <div class="inventory-item">
                    <div class="inventory-item-head">
                      <strong>${escapeHtml(e.node.name)} (${escapeHtml(e.sourceType)})</strong>
                      <button class="jump-node-btn" data-jump="${escapeHtml(e.nid)}">📍 Ver</button>
                    </div>
                    <div class="muted-desc">${e.stats.map((s) => escapeHtml(cleanStatText(s))).join(" · ")}</div>
                    ${
                      e.node.recipe && e.node.recipe.length
                        ? `<div style="color:#b79df5;font-size:11px;margin-top:3px">💧 ${e.node.recipe.map(escapeHtml).join(" · ")}</div>`
                        : ""
                    }
                  </div>`
                    )
                    .join("")
            }
          </div>
        </div>
      `;

      invGrid.innerHTML = [
        renderInvCard("Keystones Activas", agg.keystones),
        renderInvCard("Nodos de Ascendencia", agg.ascNodes),
        renderInvCard("Notables Asignados & Instilado", agg.anointedEntry && !agg.notables.includes(agg.anointedEntry) ? [agg.anointedEntry, ...agg.notables] : agg.notables),
      ].join("");

      invGrid.querySelectorAll(".jump-node-btn").forEach((btn) => {
        btn.addEventListener("click", () => jumpToNode(btn.dataset.jump));
      });
    }

    document.querySelectorAll(".set-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        statsViewSet = btn.dataset.viewset;
        document.querySelectorAll(".set-tab").forEach((b) => b.classList.toggle("active", b === btn));
        renderStatsView();
      });
    });

    document.getElementById("statsSearchInput").addEventListener("input", (e) => {
      statsSearchTerm = e.target.value;
      renderStatsView();
    });

    document.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        statsFilterCat = btn.dataset.cat;
        document.querySelectorAll(".cat-pill").forEach((b) => b.classList.toggle("active", b === btn));
        renderStatsView();
      });
    });

    // ==========================================================================
    // EXPORT & BUILD MANAGER VIEW
    // ==========================================================================
    const buildNameInput = document.getElementById("buildNameInput");
    const buildSkillsInput = document.getElementById("buildSkillsInput");
    const aiGoalSelect = document.getElementById("aiGoalSelect");
    const aiNotesInput = document.getElementById("aiNotesInput");
    const shareCodeInput = document.getElementById("shareCodeInput");
    const aiPromptOutput = document.getElementById("aiPromptOutput");

    function renderExportView() {
      buildNameInput.value = engine.state.buildName;
      buildSkillsInput.value = engine.state.buildSkills;
      aiGoalSelect.value = engine.state.aiGoal;
      aiNotesInput.value = engine.state.aiNotes;
      if (!global.__poe2V2Managed) {
        shareCodeInput.value = engine.encodeBuild();
        aiPromptOutput.value = engine.generateAiPrompt();
        renderSavedBuilds();
      }
    }

    const syncExportMeta = () => {
      engine.state.buildName = buildNameInput.value;
      engine.state.buildSkills = buildSkillsInput.value;
      engine.state.aiGoal = aiGoalSelect.value;
      engine.state.aiNotes = aiNotesInput.value;
      if (!global.__poe2V2Managed) {
        shareCodeInput.value = engine.encodeBuild();
        aiPromptOutput.value = engine.generateAiPrompt();
        saveSession();
      }
    };
    [buildNameInput, buildSkillsInput, aiGoalSelect, aiNotesInput].forEach((el) =>
      el.addEventListener("input", syncExportMeta)
    );

    async function copyToClipboard(text, msg) {
      try {
        await navigator.clipboard.writeText(text);
        showToast(msg);
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(msg);
      }
    }

    document.getElementById("copyAiPromptBtn").addEventListener("click", () =>
      copyToClipboard(aiPromptOutput.value, "Prompt completo para IA copiado al portapapeles.")
    );
    document.getElementById("copyStatsOnlyBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      copyToClipboard(engine.generateStatsText("set1"), "Resumen de estadísticas copiado.");
    });
    document.getElementById("copyCodeBtn").addEventListener("click", () =>
      copyToClipboard(shareCodeInput.value, "Código de build copiado.")
    );
    document.getElementById("copyUrlBtn").addEventListener("click", () => {
      const url = `${window.location.href.split("#")[0]}#build=${shareCodeInput.value}`;
      copyToClipboard(url, "Enlace compartible (#build=...) copiado.");
    });

    document.getElementById("importCodeBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      const val = document.getElementById("importCodeInput").value;
      try {
        engine.decodeBuild(val);
        populateClassSelect();
        populateAscendancySelect();
        runSearch();
        renderer.centerOnClassStart();
        refreshAll();
        showToast("Build importada correctamente.");
      } catch (err) {
        showToast(`Error al importar: ${err.message}`);
      }
    });

    function downloadFile(filename, content, mime) {
      const blob = new Blob([content], { type: mime });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    document.getElementById("downloadMdBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      const slug = (engine.state.buildName || engine.getActiveClass().name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadFile(`poe2-build-${slug}.md`, aiPromptOutput.value, "text/markdown;charset=utf-8");
    });

    document.getElementById("downloadJsonBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      const slug = (engine.state.buildName || engine.getActiveClass().name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const out = {
        code: engine.encodeBuild(),
        budget: engine.getBudget(),
        set1Stats: engine.aggregateStats("set1"),
        set2Stats: engine.aggregateStats("set2"),
      };
      downloadFile(`poe2-build-${slug}.json`, JSON.stringify(out, null, 2), "application/json;charset=utf-8");
    });

    function getSavedBuilds() {
      try {
        return JSON.parse(localStorage.getItem("poe2_saved_builds_v1") || "[]");
      } catch (_) {
        return [];
      }
    }

    function setSavedBuilds(list) {
      localStorage.setItem("poe2_saved_builds_v1", JSON.stringify(list));
    }

    function saveCurrentBuild(forceNew = false) {
      const list = getSavedBuilds();
      const cls = engine.getActiveClass();
      const asc = engine.getActiveAscendancy();
      const name = (engine.state.buildName || `${cls.name} ${asc ? asc.name : ""}`).trim() + (forceNew ? " (Copia)" : "");
      const code = engine.encodeBuild();
      const item = {
        id: Date.now().toString(36),
        name,
        meta: `Nvl ${engine.state.level} · ${engine.getBudget().totalUsed}/${engine.getBudget().maxTotalPoints} pts`,
        code,
        updatedAt: new Date().toLocaleString(),
      };
      if (!forceNew) {
        const idx = list.findIndex((b) => b.name === name);
        if (idx !== -1) list[idx] = item;
        else list.unshift(item);
      } else {
        list.unshift(item);
      }
      setSavedBuilds(list);
      renderSavedBuilds();
      showToast(`Build "${name}" guardada.`);
    }

    document.getElementById("saveBuildBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      saveCurrentBuild(false);
    });
    document.getElementById("saveBuildCopyBtn").addEventListener("click", () => {
      if (global.__poe2V2Managed) return;
      saveCurrentBuild(true);
    });

    function renderSavedBuilds() {
      const container = document.getElementById("savedBuildsList");
      const list = getSavedBuilds();
      if (list.length === 0) {
        container.innerHTML = `<div class="muted-desc">Aún no has guardado builds localmente.</div>`;
        return;
      }
      container.innerHTML = list
        .map(
          (b) => `
        <div class="saved-build-item">
          <div>
            <strong>${escapeHtml(b.name)}</strong>
            <div class="muted-desc">${escapeHtml(b.meta)} · ${escapeHtml(b.updatedAt)}</div>
          </div>
          <div class="btn-row">
            <button class="btn-secondary" data-load="${escapeHtml(b.id)}">Cargar</button>
            <button class="btn-secondary" data-del="${escapeHtml(b.id)}">✕</button>
          </div>
        </div>`
        )
        .join("");

      container.querySelectorAll("[data-load]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = getSavedBuilds().find((x) => x.id === btn.dataset.load);
          if (!item) return;
          try {
            engine.decodeBuild(item.code);
            populateClassSelect();
            populateAscendancySelect();
            runSearch();
            renderer.centerOnClassStart();
            refreshAll();
            showToast(`Build "${item.name}" cargada.`);
          } catch (err) {
            showToast(`Error: ${err.message}`);
          }
        });
      });

      container.querySelectorAll("[data-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const filtered = getSavedBuilds().filter((x) => x.id !== btn.dataset.del);
          setSavedBuilds(filtered);
          renderSavedBuilds();
        });
      });
    }

    // ==========================================================================
    // BOOTSTRAP SESSION & RENDER LOOP
    // ==========================================================================
    try {
      if (window.location.hash && window.location.hash.includes("build=")) {
        engine.decodeBuild(window.location.hash);
      } else {
        const saved = localStorage.getItem("poe2_planner_autosave_v1");
        if (saved) engine.decodeBuild(saved);
      }
    } catch (_) {}

    global.Poe2Planner = {
      engine,
      renderer,
      populateClassSelect,
      populateAscendancySelect,
      runSearch,
      renderStatsView,
      renderQuickDrawer,
      refreshAll,
      jumpToNode,
    };

    populateClassSelect();
    populateAscendancySelect();
    renderer.centerOnClassStart();
    refreshAll();

    const treePaneEl = document.getElementById("view-tree");
    function tick() {
      const isTreeVisible = treePaneEl ? treePaneEl.classList.contains("active") : currentView === "tree";
      if (isTreeVisible) {
        if (renderer.width <= 120 || renderer.height <= 120) {
          renderer._resize();
        }
        if (renderer.needsRender) {
          renderer.render();
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // Export for both Browser and Node.js testing
  const exportsObj = { PlannerEngine, cleanStatText, categorizeStat, PLAYABLE_CLASS_ORDER, GENERIC_ATTR_IDS };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = exportsObj;
  }
  global.Poe2PlannerCore = exportsObj;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initBrowserApp);
    } else {
      initBrowserApp();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
