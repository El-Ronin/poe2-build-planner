#!/usr/bin/env python3
"""Generates web/data/poe2-seed-catalog.js with bilingual (ES+EN) PoE 2 skills, supports, bases, uniques, runes, and affixes."""

import json
import os

BRANCH_META = {
    "dagger": ("Daga", "Dagger"),
    "bow": ("Arco", "Bow"),
    "crossbow": ("Ballesta", "Crossbow"),
    "spear": ("Lanza", "Spear"),
    "quarterstaff": ("Bastón Marcial", "Quarterstaff"),
    "mace": ("Maza", "Mace"),
    "sword_axe": ("Espada y Hacha", "Sword & Axe"),
    "flail": ("Mangual", "Flail"),
    "warcry": ("Grito de Guerra", "Warcry"),
    "granted": ("Otorgada / Ascendencia", "Granted / Ascendancy"),
    "elemental": ("Elemental", "Elemental"),
    "occult": ("Ocultismo", "Occult"),
    "primal": ("Primigenio", "Primal"),
    "spirit": ("Espíritu / Aura", "Spirit / Aura"),
    "sup_str": ("Fuerza", "Strength"),
    "sup_dex": ("Destreza", "Dexterity"),
    "sup_int": ("Inteligencia", "Intelligence"),
}

DAMAGE_TYPE_MAP = {
    "physical": "physical",
    "fire": "fire",
    "cold": "cold",
    "lightning": "lightning",
    "electrocute": "lightning",
    "chaos": "chaos",
    "poison": "chaos",
    "bleed": "physical",
    "ignite": "fire",
}


def infer_damage_types(tags, attackData, spellData):
    dts = []
    for t in tags or []:
        dt = DAMAGE_TYPE_MAP.get(str(t).lower())
        if dt and dt not in dts:
            dts.append(dt)
    if attackData and isinstance(attackData.get("conversion"), dict):
        conv = attackData["conversion"]
        for key, dt in [
            ("physToFire", "fire"),
            ("physToCold", "cold"),
            ("physToLightning", "lightning"),
            ("physToChaos", "chaos"),
        ]:
            if conv.get(key, 0) > 0 and dt not in dts:
                dts.append(dt)
    if spellData and spellData.get("dmgType"):
        dt = spellData["dmgType"]
        if dt in ("physical", "fire", "cold", "lightning", "chaos") and dt not in dts:
            dts.append(dt)
    return dts


def infer_gem_colors(color, attrWeights):
    w = attrWeights or {}
    cols = []
    if w.get("str", 0) > 0:
        cols.append("red")
    if w.get("dex", 0) > 0:
        cols.append("green")
    if w.get("int", 0) > 0:
        cols.append("blue")
    if not cols:
        return [color]
    if len(cols) > 2:
        ranked = sorted(
            [("red", w.get("str", 0)), ("green", w.get("dex", 0)), ("blue", w.get("int", 0))],
            key=lambda x: x[1],
            reverse=True,
        )
        return [ranked[0][0], ranked[1][0]]
    return cols


def skill(
    id,
    nameEn,
    nameEs,
    kind="active",
    color="green",
    tags=None,
    weaponReq=None,
    spiritCost=0,
    attrWeights=None,
    attackData=None,
    spellData=None,
    buffEffects=None,
    qualityEs="",
    qualityEn="",
    baseReqLevel=1,
    gemColors=None,
    branchId=None,
    damageTypes=None,
):
    tags = tags or []
    attrWeights = attrWeights or {"str": 0, "dex": 0, "int": 0}
    resolved_colors = gemColors if gemColors else infer_gem_colors(color, attrWeights)
    resolved_branch = branchId or ("spirit" if kind == "spirit" else "elemental")
    branch_es, branch_en = BRANCH_META.get(resolved_branch, ("Elemental", "Elemental"))
    resolved_dts = damageTypes if damageTypes is not None else infer_damage_types(tags, attackData, spellData)
    return {
        "id": id,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "kind": kind,
        "color": color,
        "gemColors": resolved_colors,
        "branchId": resolved_branch,
        "branchEs": branch_es,
        "branchEn": branch_en,
        "damageTypes": resolved_dts,
        "tags": tags,
        "weaponReq": weaponReq or [],
        "spiritCost": spiritCost,
        "baseReqLevel": baseReqLevel,
        "attrWeights": attrWeights,
        "attackData": attackData,
        "spellData": spellData,
        "buffEffects": buffEffects or [],
        "qualityStat": {"textEs": qualityEs, "textEn": qualityEn},
    }


def sup(
    id,
    familyId,
    nameEn,
    nameEs,
    tier=1,
    color="green",
    spiritMultiplier=1.0,
    flatSpiritCost=0,
    requiredTags=None,
    excludedTags=None,
    modifiers=None,
    descEs="",
    descEn="",
    baseReqLevel=1,
    gemColors=None,
    damageTypes=None,
):
    attr_map = {
        "red": {"str": 5, "dex": 0, "int": 0},
        "green": {"str": 0, "dex": 5, "int": 0},
        "blue": {"str": 0, "dex": 0, "int": 5},
    }
    branch_map = {"red": "sup_str", "green": "sup_dex", "blue": "sup_int"}
    branch_id = branch_map.get(color, "sup_dex")
    branch_es, branch_en = BRANCH_META[branch_id]
    requiredTags = requiredTags or []
    modifiers = modifiers or []
    if damageTypes is None:
        dts = []
        for t in requiredTags:
            dt = DAMAGE_TYPE_MAP.get(str(t).lower())
            if dt and dt not in dts:
                dts.append(dt)
        for m in modifiers:
            mt = str(m.get("type", "")).lower()
            if "chaos" in mt or "poison" in mt:
                if "chaos" not in dts:
                    dts.append("chaos")
            elif "fire" in mt or "ignite" in mt:
                if "fire" not in dts:
                    dts.append("fire")
            elif "cold" in mt:
                if "cold" not in dts:
                    dts.append("cold")
            elif "lightning" in mt or "shock" in mt or "electrocute" in mt:
                if "lightning" not in dts:
                    dts.append("lightning")
            elif "phys" in mt or "bleed" in mt:
                if "physical" not in dts:
                    dts.append("physical")
        damageTypes = dts
    return {
        "id": id,
        "familyId": familyId,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "tier": tier,
        "color": color,
        "gemColors": gemColors if gemColors else [color],
        "branchId": branch_id,
        "branchEs": branch_es,
        "branchEn": branch_en,
        "damageTypes": damageTypes,
        "attrAdded": attr_map.get(color, {"str": 0, "dex": 5, "int": 0}),
        "spiritMultiplier": spiritMultiplier,
        "flatSpiritCost": flatSpiritCost,
        "baseReqLevel": baseReqLevel,
        "requiredTags": requiredTags,
        "excludedTags": excludedTags or [],
        "modifiers": modifiers,
        "descEs": descEs,
        "descEn": descEn,
    }


def base_item(
    id,
    nameEn,
    nameEs,
    category,
    slotGroup,
    reqLevel=1,
    reqStr=0,
    reqDex=0,
    reqInt=0,
    handedness=None,
    isMartialWeapon=False,
    maxRuneSockets=0,
    weaponStats=None,
    armourStats=None,
    implicit=None,
    baseCharmSlots=0,
):
    return {
        "id": id,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "category": category,
        "slotGroup": slotGroup,
        "handedness": handedness,
        "isMartialWeapon": isMartialWeapon,
        "maxRuneSockets": maxRuneSockets,
        "reqLevel": reqLevel,
        "reqStr": reqStr,
        "reqDex": reqDex,
        "reqInt": reqInt,
        "weaponStats": weaponStats,
        "armourStats": armourStats,
        "implicit": implicit,
        "baseCharmSlots": baseCharmSlots,
    }


def unique_item(
    id,
    nameEn,
    nameEs,
    category,
    baseId,
    reqLevel,
    reqStr,
    reqDex,
    reqInt,
    mods,
    baseCharmSlots=None,
):
    u = {
        "id": id,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "category": category,
        "baseId": baseId,
        "reqLevel": reqLevel,
        "reqStr": reqStr,
        "reqDex": reqDex,
        "reqInt": reqInt,
        "mods": mods,
    }
    if baseCharmSlots is not None:
        u["baseCharmSlots"] = baseCharmSlots
    return u


def rune_entry(
    id,
    nameEn,
    nameEs,
    kind,
    reqLevel,
    weaponStatId,
    weaponVal,
    armourStatId,
    armourVal,
    weaponDescEs,
    weaponDescEn,
    armourDescEs,
    armourDescEn,
):
    return {
        "id": id,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "kind": kind,
        "reqLevel": reqLevel,
        "allowedTargets": ["weapon", "armour"],
        "weaponStatId": weaponStatId,
        "weaponVal": weaponVal,
        "armourStatId": armourStatId,
        "armourVal": armourVal,
        "weaponDescEs": weaponDescEs,
        "weaponDescEn": weaponDescEn,
        "armourDescEs": armourDescEs,
        "armourDescEn": armourDescEn,
    }


def affix(
    id,
    kind,
    nameEn,
    nameEs,
    calcKey,
    allowedCategories,
    defaultVal=10,
    isRange=False,
    isLocal=False,
    minHint=1,
    maxHint=100,
):
    return {
        "id": id,
        "kind": kind,
        "nameEn": nameEn,
        "nameEs": nameEs,
        "calcKey": calcKey,
        "allowedCategories": allowedCategories,
        "defaultVal": defaultVal,
        "isRange": isRange,
        "isLocal": isLocal,
        "minHint": minHint,
        "maxHint": maxHint,
    }


def build_armour_bases():
    """Generates >= 24 armour bases per slot (30 per slot = 120 bases + sacramental_robes = 121) across all 6 archetypes."""
    armour_list = []

    # Helper to compute clean PoE 2-like defence scaling
    def def_stats(slot, archetype, lvl):
        slot_mult = {"body": 1.0, "helmet": 0.42, "gloves": 0.33, "boots": 0.35}[slot]
        base_power = 48 + lvl * 9.5
        raw = base_power * slot_mult
        if archetype == "str":
            return {"armour": round(raw), "evasion": 0, "es": 0}
        if archetype == "dex":
            return {"armour": 0, "evasion": round(raw * 0.92), "es": 0}
        if archetype == "int":
            return {"armour": 0, "evasion": 0, "es": round(raw * 0.42)}
        if archetype == "str_dex":
            return {"armour": round(raw * 0.56), "evasion": round(raw * 0.52), "es": 0}
        if archetype == "str_int":
            return {"armour": round(raw * 0.56), "evasion": 0, "es": round(raw * 0.25)}
        # dex_int
        return {"armour": 0, "evasion": round(raw * 0.54), "es": round(raw * 0.24)}

    def reqs(slot, archetype, lvl):
        slot_req = {"body": 1.0, "helmet": 0.75, "gloves": 0.66, "boots": 0.66}[slot]
        if lvl <= 1:
            single = 0
        elif lvl <= 6:
            single = round(14 * slot_req)
        else:
            single = round((8 + lvl * 2.35) * slot_req)
        if archetype == "str":
            return (single, 0, 0)
        if archetype == "dex":
            return (0, single, 0)
        if archetype == "int":
            return (0, 0, single)
        dual = round(single * 0.52)
        if archetype == "str_dex":
            return (dual, dual, 0)
        if archetype == "str_int":
            return (dual, 0, dual)
        return (0, dual, dual)

    # 5 tiers per archetype per slot => 30 bases per slot
    # Preserving exact IDs and stats for the 9 existing expert armour items + sacramental_robes
    helm_defs = {
        "str": [
            ("rusted_greathelm", "Rusted Greathelm", "Yelmo Grande Oxidado", 1),
            ("soldier_greathelm", "Soldier Greathelm", "Yelmo de Soldado", 18),
            ("rimmed_sallet", "Rimmed Sallet", "Celada Bordeada", 36),
            ("advanced_greathelm", "Advanced Greathelm", "Yelmo Grande Avanzado", 55),
            ("expert_helm_str", "Expert Elite Greathelm", "Yelmo Grande Experto", 75),
        ],
        "dex": [
            ("shabby_hood", "Shabby Hood", "Capucha Gastada", 1),
            ("leather_cap", "Leather Cap", "Gorro de Cuero", 12),
            ("wrapped_cap", "Wrapped Cap", "Gorro Vendado", 30),
            ("advanced_hunter_hood", "Advanced Hunter Hood", "Capucha de Cazador Avanzada", 50),
            ("expert_hunter_hood", "Expert Hunter Hood", "Capucha de Cazador Experta", 70),
        ],
        "int": [
            ("twig_circlet", "Twig Circlet", "Diadema de Ramas", 1),
            ("wicker_tiara", "Wicker Tiara", "Tiara de Mimbre", 12),
            ("beaded_circlet", "Beaded Circlet", "Diadema con Cuentas", 30),
            ("advanced_tiara", "Advanced Feathered Tiara", "Tiara Emplumada Avanzada", 55),
            ("expert_helm_int", "Expert Ancestral Tiara", "Tiara Ancestral Experta", 75),
        ],
        "str_dex": [
            ("battered_helm", "Battered Helm", "Yelmo Abollado", 6),
            ("brimstone_coif", "Brimstone Coif", "Cofia de Azufre", 24),
            ("guarded_helm", "Guarded Helm", "Yelmo Reforzado", 42),
            ("advanced_guarded_helm", "Advanced Guarded Helm", "Yelmo Reforzado Avanzado", 60),
            ("expert_guarded_helm", "Expert Cowled Helm", "Yelmo Encapuchado Experto", 74),
        ],
        "str_int": [
            ("iron_crown", "Iron Crown", "Corona de Hierro", 6),
            ("horned_crown", "Horned Crown", "Corona con Cuernos", 24),
            ("cultist_crown", "Cultist Crown", "Corona Cultista", 45),
            ("advanced_martyr_crown", "Advanced Martyr Crown", "Corona de Mártir Avanzada", 60),
            ("expert_heavy_crown", "Expert Heavy Crown", "Corona Pesada Experta", 76),
        ],
        "dex_int": [
            ("hew_mask", "Hewn Mask", "Máscara Tallada", 6),
            ("face_mask", "Face Mask", "Máscara Facial", 24),
            ("veiled_mask", "Veiled Mask", "Máscara Velada", 45),
            ("advanced_felt_cap", "Advanced Felt Cap", "Gorro de Fieltro Avanzado", 65),
            ("expert_hood_ev_es", "Expert Felt Cap", "Gorro de Fieltro Experto", 75),
        ],
    }

    body_defs = {
        "str": [
            ("rusted_cuirass", "Rusted Cuirass", "Coraza Oxidada", 1),
            ("fur_plate", "Fur Plate", "Placas de Piel", 12),
            ("iron_cuirass", "Iron Cuirass", "Coraza de Hierro", 30),
            ("advanced_vaal_cuirass", "Advanced Vaal Cuirass", "Coraza Vaal Avanzada", 55),
            ("expert_body_str", "Expert Vaal Cuirass", "Coraza Vaal Experta", 75),
        ],
        "dex": [
            ("leather_vest", "Leather Vest", "Chaleco de Cuero", 1),
            ("quilted_vest", "Quilted Vest", "Chaleco Acolchado", 12),
            ("pathfinder_coat", "Pathfinder Coat", "Abrigo de Explorador", 30),
            ("advanced_scout_vest", "Advanced Scout Vest", "Chaleco de Batidor Avanzado", 50),
            ("expert_stud_vest", "Expert Studded Vest", "Chaleco Tachonado Experto", 70),
        ],
        "int": [
            ("tattered_robe", "Tattered Robe", "Túnica Deshilachada", 1),
            ("feathered_raiment", "Feathered Raiment", "Vestidura Emplumada", 18),
            ("hexbinding_robe", "Hexweaver Robe", "Túnica Tejemaldición", 36),
            ("advanced_silk_robe", "Advanced Silk Robe", "Túnica de Seda Avanzada", 55),
            ("expert_altar_robe", "Expert Altar Robe", "Túnica del Altar Experta", 74),
        ],
        "str_dex": [
            ("chain_mail", "Chain Mail", "Cota de Malla", 6),
            ("rogue_armour", "Rogue Armour", "Armadura de Pícaro", 24),
            ("cloaked_mail", "Cloaked Mail", "Malla con Capa", 42),
            ("advanced_cloaked_mail", "Advanced Cloaked Mail", "Malla con Capa Avanzada", 60),
            ("expert_scale_mail", "Expert Scale Mail", "Cota de Escamas Experta", 76),
        ],
        "str_int": [
            ("pilgrim_vestments", "Pilgrim Vestments", "Vestimentas de Peregrino", 6),
            ("pelt_mantle", "Pelt Mantle", "Manto de Pieles", 24),
            ("ironclad_vestments", "Ironclad Vestments", "Vestimentas Acorazadas", 45),
            ("advanced_conjuror_mantle", "Advanced Conjurer Mantle", "Manto de Conjurador Avanzado", 60),
            ("expert_plague_mantle", "Expert Sacrificial Mantle", "Manto Sacrificial Experto", 78),
        ],
        "dex_int": [
            ("hermit_garb", "Hermit Garb", "Atuendo de Ermitaño", 6),
            ("waxed_jacket", "Waxed Jacket", "Chaqueta Encerada", 24),
            ("marabout_garb", "Marabout Garb", "Atuendo de Morabito", 45),
            ("advanced_waxed_jacket", "Advanced Waxed Jacket", "Chaqueta Encerada Avanzada", 65),
            ("expert_body_ev_es", "Expert Waxed Jacket", "Chaqueta Encerada Experta", 75),
        ],
    }

    gloves_defs = {
        "str": [
            ("stocky_mitts", "Stocky Mitts", "Manoplas Robustas", 1),
            ("riveted_mitts", "Riveted Mitts", "Manoplas Remachadas", 18),
            ("tempered_mitts", "Tempered Mitts", "Manoplas Templadas", 36),
            ("advanced_titan_mitts", "Advanced Titan Mitts", "Manoplas Titánicas Avanzadas", 55),
            ("expert_gloves_str", "Expert Titan Mitts", "Manoplas Titánicas Expertas", 75),
        ],
        "dex": [
            ("suede_bracers", "Suede Bracers", "Brazales de Ante", 1),
            ("firm_bracers", "Firm Bracers", "Brazales Firmes", 12),
            ("bound_bracers", "Bound Bracers", "Brazales Atados", 30),
            ("advanced_stalker_bracers", "Advanced Sectioned Bracers", "Brazales Seccionados Avanzados", 50),
            ("expert_stalker_bracers", "Expert Spined Bracers", "Brazales con Púas Expertos", 68),
        ],
        "int": [
            ("torn_gloves", "Torn Gloves", "Guantes Rasgados", 1),
            ("sombre_gloves", "Sombre Gloves", "Guantes Sombríos", 12),
            ("embroidered_gloves", "Embroidered Gloves", "Guantes Bordados", 30),
            ("advanced_silk_gloves", "Advanced Jewelled Gloves", "Guantes Joyados Avanzados", 55),
            ("expert_siren_gloves", "Expert Sirenscale Gloves", "Guantes de Sirena Expertos", 74),
        ],
        "str_dex": [
            ("ringmail_gauntlets", "Ringmail Gauntlets", "Guanteletes de Anillas", 6),
            ("layered_gauntlets", "Layered Gauntlets", "Guanteletes por Capas", 24),
            ("doubled_gauntlets", "Doubled Gauntlets", "Guanteletes Dobles", 42),
            ("advanced_spired_gauntlets", "Advanced Spired Gauntlets", "Guanteletes con Agujas Avanzados", 60),
            ("expert_spired_gauntlets", "Expert Spired Gauntlets", "Guanteletes con Agujas Expertos", 76),
        ],
        "str_int": [
            ("rope_cuffs", "Rope Cuffs", "Puños de Cuerda", 6),
            ("aged_cuffs", "Aged Cuffs", "Puños Envejecidos", 24),
            ("goldcast_cuffs", "Goldcast Cuffs", "Puños de Oro Fundido", 45),
            ("advanced_burnished_cuffs", "Advanced Burnished Cuffs", "Puños Bruñidos Avanzados", 60),
            ("expert_divine_cuffs", "Expert Gleaming Cuffs", "Puños Relucientes Expertos", 72),
        ],
        "dex_int": [
            ("gauze_wraps", "Gauze Wraps", "Vendas de Gasa", 6),
            ("linen_wraps", "Linen Wraps", "Vendas de Lino", 24),
            ("spiral_wraps", "Spiral Wraps", "Vendas en Espiral", 45),
            ("advanced_gauze_wraps", "Advanced Gauze Wraps", "Vendas de Gasa Avanzadas", 65),
            ("expert_gloves_ev_es", "Expert Gauze Wraps", "Vendas de Gasa Expertas", 75),
        ],
    }

    boots_defs = {
        "str": [
            ("rough_greaves", "Rough Greaves", "Grebas Tosca", 1),
            ("iron_greaves", "Iron Greaves", "Grebas de Hierro", 18),
            ("trimmed_greaves", "Trimmed Greaves", "Grebas Recortadas", 36),
            ("advanced_stone_greaves", "Advanced Stone Greaves", "Grebas de Piedra Avanzadas", 55),
            ("expert_boots_str", "Expert Stone Greaves", "Grebas de Piedra Expertas", 75),
        ],
        "dex": [
            ("rawhide_boots", "Rawhide Boots", "Botas de Cuero Crudo", 1),
            ("laced_boots", "Laced Boots", "Botas con Cordones", 12),
            ("embossed_boots", "Embossed Boots", "Botas Grabadas", 30),
            ("advanced_steeltoe_boots", "Advanced Steeltoe Boots", "Botas con Puntera Avanzadas", 50),
            ("expert_lizard_boots", "Expert Lizardscale Boots", "Botas de Lagarto Expertas", 70),
        ],
        "int": [
            ("straw_sandals", "Straw Sandals", "Sandalias de Paja", 1),
            ("wrapped_sandals", "Wrapped Sandals", "Sandalias Vendadas", 12),
            ("lattice_sandals", "Lattice Sandals", "Sandalias Entrelazadas", 30),
            ("advanced_silk_slippers", "Advanced Silk Slippers", "Zapatillas de Seda Avanzadas", 55),
            ("expert_feathered_sandals", "Expert Feathered Sandals", "Sandalias Emplumadas Expertas", 74),
        ],
        "str_dex": [
            ("mail_sabatons", "Mail Sabatons", "Escarpes de Malla", 6),
            ("braced_sabatons", "Braced Sabatons", "Escarpes Reforzados", 24),
            ("stacked_sabatons", "Stacked Sabatons", "Escarpes Apilados", 42),
            ("advanced_bastion_sabatons", "Advanced Bastion Sabatons", "Escarpes de Bastión Avanzados", 60),
            ("expert_bastion_sabatons", "Expert Bastion Sabatons", "Escarpes de Bastión Expertos", 76),
        ],
        "str_int": [
            ("padded_leggings", "Padded Leggings", "Polainas Acolchadas", 6),
            ("secured_leggings", "Secured Leggings", "Polainas Aseguradas", 24),
            ("pious_leggings", "Pious Leggings", "Polainas Piadosas", 45),
            ("advanced_bound_leggings", "Advanced Bound Leggings", "Polainas Atadas Avanzadas", 60),
            ("expert_sacred_leggings", "Expert Sacred Leggings", "Polainas Sagradas Expertas", 72),
        ],
        "dex_int": [
            ("frayed_shoes", "Frayed Shoes", "Zapatos Deshilachados", 6),
            ("threaded_shoes", "Threaded Shoes", "Zapatos Hilados", 24),
            ("hunting_shoes", "Hunting Shoes", "Botas de Caza", 45),
            ("advanced_hunting_shoes", "Advanced Hunting Shoes", "Botas de Caza Avanzadas", 65),
            ("expert_boots_ev_es", "Expert Hunting Shoes", "Botas de Caza Expertas", 75),
        ],
    }

    # Exact overrides for existing preset IDs so stats stay identical
    exact_overrides = {
        "expert_hood_ev_es": (75, 0, 72, 72, {"armour": 0, "evasion": 195, "es": 72}),
        "expert_helm_str": (75, 138, 0, 0, {"armour": 310, "evasion": 0, "es": 0}),
        "expert_helm_int": (75, 0, 0, 142, {"armour": 0, "evasion": 0, "es": 165}),
        "expert_body_ev_es": (75, 0, 96, 96, {"armour": 0, "evasion": 465, "es": 175}),
        "expert_body_str": (75, 185, 0, 0, {"armour": 760, "evasion": 0, "es": 0}),
        "expert_gloves_ev_es": (75, 0, 62, 62, {"armour": 0, "evasion": 145, "es": 56}),
        "expert_gloves_str": (75, 122, 0, 0, {"armour": 240, "evasion": 0, "es": 0}),
        "expert_boots_ev_es": (75, 0, 62, 62, {"armour": 0, "evasion": 155, "es": 58}),
        "expert_boots_str": (75, 122, 0, 0, {"armour": 255, "evasion": 0, "es": 0}),
    }

    for slot, table in [("helmet", helm_defs), ("body", body_defs), ("gloves", gloves_defs), ("boots", boots_defs)]:
        for archetype, entries in table.items():
            for bid, en, es, lvl in entries:
                if bid in exact_overrides:
                    rl, rs, rd, ri, ast = exact_overrides[bid]
                else:
                    rl = lvl
                    rs, rd, ri = reqs(slot, archetype, lvl)
                    ast = def_stats(slot, archetype, lvl)
                armour_list.append(base_item(bid, en, es, slot, slot, rl, rs, rd, ri, None, False, 2, None, ast))

    # Preserve Sacramental Robes with +35 Spirit implicit
    armour_list.append(
        base_item(
            "sacramental_robes",
            "Sacramental Robes",
            "Túnica Sacramental",
            "body",
            "body",
            68,
            0,
            0,
            145,
            None,
            False,
            2,
            None,
            {"armour": 0, "evasion": 0, "es": 330, "spirit": 35},
            {"statId": "imp_spirit", "val": 35, "textEs": "+35 Espíritu", "textEn": "+35 to Spirit"},
        )
    )
    return armour_list


def build_catalog():
    skills = [
        # --- DAGGER / SHADOW / POISON / CHAOS ---
        skill(
            "viper_strike", "Viper Strike", "Golpe de Víbora",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Attack", "Melee", "Strike", "Chaos", "Poison", "Duration", "Physical"],
            weaponReq=["dagger", "claw", "sword_1h"],
            attrWeights={"str": 0, "dex": 0.7, "int": 0.3},
            attackData={
                "attackDamagePctAt1": 115, "attackDamagePctAt20": 185, "apsMultiplier": 1.05,
                "conversion": {"physToChaos": 40, "physToFire": 0, "physToCold": 0, "physToLightning": 0},
                "poisonChance": 100, "poisonMoreMagnitude": 20, "hitsPerUse": 1,
            },
            qualityEs="+0.5% Velocidad de Ataque por 1% Calidad",
            qualityEn="+0.5% Attack Speed per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "pestilent_volley", "Pestilent Volley", "Salva Pestilente",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Attack", "Projectile", "AoE", "Chaos", "Poison", "Duration", "Physical"],
            weaponReq=["dagger", "bow", "crossbow", "spear"],
            attrWeights={"str": 0, "dex": 0.7, "int": 0.3},
            attackData={
                "attackDamagePctAt1": 90, "attackDamagePctAt20": 145, "apsMultiplier": 1.0,
                "conversion": {"physToChaos": 50, "physToFire": 0, "physToCold": 0, "physToLightning": 0},
                "poisonChance": 100, "poisonMoreMagnitude": 0, "hitsPerUse": 1,
            },
            qualityEs="+1% Magnitud de Veneno por 1% Calidad",
            qualityEn="+1% Poison Magnitude per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "cobra_lash", "Cobra Lash", "Látigo de Cobra",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Attack", "Projectile", "Chaining", "Chaos", "Poison", "Physical"],
            weaponReq=["dagger", "claw"],
            attrWeights={"str": 0, "dex": 0.7, "int": 0.3},
            attackData={
                "attackDamagePctAt1": 95, "attackDamagePctAt20": 155, "apsMultiplier": 1.1,
                "conversion": {"physToChaos": 50, "physToFire": 0, "physToCold": 0, "physToLightning": 0},
                "poisonChance": 80, "hitsPerUse": 1,
            },
            qualityEs="+1% Daño de Caos por 1% Calidad",
            qualityEn="+1% Chaos Damage per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "shroud", "Shroud", "Velo",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Spell", "Buff", "Duration", "Movement", "Chaos"],
            weaponReq=[],
            attrWeights={"str": 0, "dex": 0.65, "int": 0.35},
            buffEffects=["+15% Movement Speed while Shrouded"],
            qualityEs="+1% Duración de Habilidad por 1% Calidad",
            qualityEn="+1% Skill Duration per 1% Quality",
            baseReqLevel=4,
        ),
        skill(
            "assassins_mark", "Assassin's Mark", "Marca del Asesino",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Spell", "Mark", "Curse", "Duration", "Critical"],
            weaponReq=[],
            attrWeights={"str": 0, "dex": 0.65, "int": 0.35},
            buffEffects=["+20% Critical Damage Bonus against Marked Enemy"],
            qualityEs="+0.5% Probabilidad de Crítico contra Marcados por 1% Calidad",
            qualityEn="+0.5% Critical Strike Chance vs Marked per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "nightblade_ambush", "Ambush", "Emboscada",
            kind="active", color="green", gemColors=["green", "blue"], branchId="dagger",
            tags=["Attack", "Melee", "Strike", "Movement", "Critical", "Physical"],
            weaponReq=["dagger", "claw", "sword_1h"],
            attrWeights={"str": 0, "dex": 0.7, "int": 0.3},
            attackData={
                "attackDamagePctAt1": 140, "attackDamagePctAt20": 230, "apsMultiplier": 0.9,
                "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0},
                "hitsPerUse": 1,
            },
            qualityEs="+1% Bono de Daño Crítico por 1% Calidad",
            qualityEn="+1% Critical Damage Bonus per 1% Quality",
            baseReqLevel=22,
        ),
        # --- BOW ---
        skill(
            "lightning_arrow", "Lightning Arrow", "Flecha Relámpago",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "Lightning", "AoE", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 95, "attackDamagePctAt20": 155, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 50}, "poisonChance": 0, "hitsPerUse": 1},
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "poisonburst_arrow", "Poisonburst Arrow", "Flecha Explosiva Venenosa",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "AoE", "Chaos", "Poison", "Duration", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 85, "attackDamagePctAt20": 140, "apsMultiplier": 1.0, "conversion": {"physToChaos": 40, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "poisonChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Magnitud de Veneno por 1% Calidad",
            qualityEn="+1% Poison Magnitude per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "gas_arrow", "Gas Arrow", "Flecha de Gas",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "AoE", "Chaos", "Poison", "Duration", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 90, "attackDamagePctAt20": 135, "apsMultiplier": 0.95, "conversion": {"physToChaos": 60, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "poisonChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "ice_shot", "Ice Shot", "Disparo de Hielo",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "Cold", "AoE", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 95, "attackDamagePctAt20": 165, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 60, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Frío por 1% Calidad",
            qualityEn="+1% Cold Damage per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "barrage", "Barrage", "Andanada",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "Bow", "Duration", "Cooldown"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 65, "attackDamagePctAt20": 100, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 3},
            qualityEs="+1% Velocidad de Ataque por 1% Calidad",
            qualityEn="+1% Attack Speed per 1% Quality",
            baseReqLevel=22,
        ),
        skill(
            "rain_of_arrows", "Rain of Arrows", "Lluvia de Flechas",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "AoE", "Physical", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 60, "attackDamagePctAt20": 105, "apsMultiplier": 0.9, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 4},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "spiral_volley", "Spiral Volley", "Salva en Espiral",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "AoE", "Physical", "Bow"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 185, "apsMultiplier": 0.95, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Proyectiles por 1% Calidad",
            qualityEn="+1% Projectile Damage per 1% Quality",
            baseReqLevel=41,
        ),
        skill(
            "magnetic_salvo", "Magnetic Salvo", "Salva Magnética",
            kind="active", color="green", gemColors=["green"], branchId="bow",
            tags=["Attack", "Projectile", "Lightning", "AoE", "Bow", "Payoff"],
            weaponReq=["bow"],
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            attackData={"attackDamagePctAt1": 115, "attackDamagePctAt20": 190, "apsMultiplier": 0.9, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 80}, "hitsPerUse": 2},
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=46,
        ),
        # --- SPEAR ---
        skill(
            "lightning_spear", "Lightning Spear", "Lanza Relámpago",
            kind="active", color="green", gemColors=["red", "green"], branchId="spear",
            tags=["Attack", "Projectile", "Lightning", "AoE", "Spear"],
            weaponReq=["spear"],
            attrWeights={"str": 0.3, "dex": 0.7, "int": 0},
            attackData={"attackDamagePctAt1": 105, "attackDamagePctAt20": 175, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 70}, "poisonChance": 0, "hitsPerUse": 1},
            qualityEs="+1% Probabilidad de Shock por 1% Calidad",
            qualityEn="+1% Shock Chance per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "rake", "Rake", "Desgarro",
            kind="active", color="green", gemColors=["red", "green"], branchId="spear",
            tags=["Attack", "Melee", "AoE", "Physical", "Bleed", "Spear"],
            weaponReq=["spear"],
            attrWeights={"str": 0.4, "dex": 0.6, "int": 0},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 190, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "bleedChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Magnitud de Sangrado por 1% Calidad",
            qualityEn="+1% Bleed Magnitude per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "whirling_slash", "Whirling Slash", "Corte Giratorio",
            kind="active", color="green", gemColors=["red", "green"], branchId="spear",
            tags=["Attack", "Melee", "AoE", "Physical", "Spear"],
            weaponReq=["spear"],
            attrWeights={"str": 0.35, "dex": 0.65, "int": 0},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 165, "apsMultiplier": 1.05, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "twister", "Twister", "Torbellino",
            kind="active", color="green", gemColors=["red", "green"], branchId="spear",
            tags=["Attack", "Projectile", "AoE", "Physical", "Duration", "Spear"],
            weaponReq=["spear"],
            attrWeights={"str": 0.3, "dex": 0.7, "int": 0},
            attackData={"attackDamagePctAt1": 90, "attackDamagePctAt20": 150, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 2},
            qualityEs="+1% Duración de Habilidad por 1% Calidad",
            qualityEn="+1% Skill Duration per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "explosive_spear", "Explosive Spear", "Lanza Explosiva",
            kind="active", color="red", gemColors=["red", "green"], branchId="spear",
            tags=["Attack", "Projectile", "Fire", "AoE", "Ignite", "Spear"],
            weaponReq=["spear"],
            attrWeights={"str": 0.5, "dex": 0.5, "int": 0},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 185, "apsMultiplier": 0.9, "conversion": {"physToChaos": 0, "physToFire": 70, "physToCold": 0, "physToLightning": 0}, "igniteChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Daño de Fuego por 1% Calidad",
            qualityEn="+1% Fire Damage per 1% Quality",
            baseReqLevel=14,
        ),
        # --- CROSSBOW ---
        skill(
            "galvanic_shards", "Galvanic Shards", "Fragmentos Galvánicos",
            kind="active", color="green", gemColors=["red", "green"], branchId="crossbow",
            tags=["Attack", "Projectile", "Lightning", "AoE", "Crossbow"],
            weaponReq=["crossbow"],
            attrWeights={"str": 0.4, "dex": 0.6, "int": 0},
            attackData={"attackDamagePctAt1": 90, "attackDamagePctAt20": 160, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 60}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Proyectiles por 1% Calidad",
            qualityEn="+1% Projectile Damage per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "explosive_shot", "Explosive Shot", "Disparo Explosivo",
            kind="active", color="red", gemColors=["red", "green"], branchId="crossbow",
            tags=["Attack", "Projectile", "Fire", "AoE", "Ignite", "Crossbow"],
            weaponReq=["crossbow"],
            attrWeights={"str": 0.5, "dex": 0.5, "int": 0},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 180, "apsMultiplier": 0.9, "conversion": {"physToChaos": 0, "physToFire": 70, "physToCold": 0, "physToLightning": 0}, "igniteChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=22,
        ),
        skill(
            "permafrost_bolts", "Permafrost Bolts", "Virotes de Permafrost",
            kind="active", color="green", gemColors=["red", "green"], branchId="crossbow",
            tags=["Attack", "Projectile", "Cold", "Crossbow"],
            weaponReq=["crossbow"],
            attrWeights={"str": 0.35, "dex": 0.65, "int": 0},
            attackData={"attackDamagePctAt1": 85, "attackDamagePctAt20": 145, "apsMultiplier": 1.1, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 60, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Acumulación de Congelación por 1% Calidad",
            qualityEn="+1% Freeze Buildup per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "high_velocity_rounds", "High Velocity Rounds", "Proyectiles de Alta Velocidad",
            kind="active", color="green", gemColors=["red", "green"], branchId="crossbow",
            tags=["Attack", "Projectile", "Physical", "Crossbow"],
            weaponReq=["crossbow"],
            attrWeights={"str": 0.4, "dex": 0.6, "int": 0},
            attackData={"attackDamagePctAt1": 120, "attackDamagePctAt20": 210, "apsMultiplier": 0.85, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño Físico por 1% Calidad",
            qualityEn="+1% Physical Damage per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "shockburst_rounds", "Shockburst Rounds", "Proyectiles de Choque",
            kind="active", color="green", gemColors=["red", "green"], branchId="crossbow",
            tags=["Attack", "Projectile", "Lightning", "AoE", "Crossbow", "Payoff"],
            weaponReq=["crossbow"],
            attrWeights={"str": 0.35, "dex": 0.65, "int": 0},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 170, "apsMultiplier": 1.25, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 80}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=31,
        ),
        # --- MACE / WARRIOR ---
        skill(
            "rolling_slam", "Rolling Slam", "Golpe Rodante",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Physical", "Stun"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 125, "attackDamagePctAt20": 230, "apsMultiplier": 0.75, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 2},
            qualityEs="+1% Acumulación de Aturdimiento por 1% Calidad",
            qualityEn="+1% Stun Buildup per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "earthquake", "Earthquake", "Terremoto",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Physical", "Duration"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 130, "attackDamagePctAt20": 240, "apsMultiplier": 0.8, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "boneshatter", "Boneshatter", "Rompehuesos",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Strike", "AoE", "Physical", "Stun", "Payoff"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 120, "attackDamagePctAt20": 215, "apsMultiplier": 0.95, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Acumulación de Aturdimiento por 1% Calidad",
            qualityEn="+1% Stun Buildup per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "sunder", "Sunder", "Hender",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Physical"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 165, "attackDamagePctAt20": 310, "apsMultiplier": 0.65, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Área por 1% Calidad",
            qualityEn="+1% Area Damage per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "stampede", "Stampede", "Estampida",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Movement", "Physical"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 135, "attackDamagePctAt20": 245, "apsMultiplier": 0.85, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=41,
        ),
        skill(
            "hammer_of_the_gods", "Hammer of the Gods", "Martillo de los Dioses",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Physical", "Cooldown", "Duration"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 350, "attackDamagePctAt20": 680, "apsMultiplier": 0.55, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Recuperación de Enfriamiento por 1% Calidad",
            qualityEn="+1% Cooldown Recovery Rate per 1% Quality",
            baseReqLevel=52,
        ),
        skill(
            "volcanic_fissure", "Volcanic Fissure", "Fisura Volcánica",
            kind="active", color="red", gemColors=["red"], branchId="mace",
            tags=["Attack", "Melee", "Slam", "AoE", "Fire", "Ignite"],
            weaponReq=["mace_1h", "mace_2h"],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 135, "attackDamagePctAt20": 245, "apsMultiplier": 0.8, "conversion": {"physToChaos": 0, "physToFire": 70, "physToCold": 0, "physToLightning": 0}, "igniteChance": 80, "hitsPerUse": 1},
            qualityEs="+1% Daño de Fuego por 1% Calidad",
            qualityEn="+1% Fire Damage per 1% Quality",
            baseReqLevel=22,
        ),
        # --- SWORD & AXE ---
        skill(
            "cleave", "Cleave", "Hendido",
            kind="active", color="red", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "AoE", "Physical"],
            weaponReq=["sword_1h", "sword_2h", "axe_1h", "axe_2h"],
            attrWeights={"str": 0.65, "dex": 0.35, "int": 0},
            attackData={"attackDamagePctAt1": 115, "attackDamagePctAt20": 205, "apsMultiplier": 0.95, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "lacerate", "Lacerate", "Laceración",
            kind="active", color="red", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "AoE", "Physical", "Bleed"],
            weaponReq=["sword_1h", "sword_2h", "axe_1h", "axe_2h"],
            attrWeights={"str": 0.6, "dex": 0.4, "int": 0},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 180, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "bleedChance": 100, "hitsPerUse": 2},
            qualityEs="+1% Magnitud de Sangrado por 1% Calidad",
            qualityEn="+1% Bleed Magnitude per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "cyclone", "Cyclone", "Ciclón",
            kind="active", color="green", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "AoE", "Movement", "Physical"],
            weaponReq=["sword_1h", "sword_2h", "axe_1h", "axe_2h", "quarterstaff"],
            attrWeights={"str": 0.45, "dex": 0.55, "int": 0},
            attackData={"attackDamagePctAt1": 65, "attackDamagePctAt20": 115, "apsMultiplier": 2.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "sundering_slash", "Sundering Slash", "Tajo Desgarrador",
            kind="active", color="red", gemColors=["red"], branchId="sword_axe",
            tags=["Attack", "Melee", "Strike", "Physical", "Bleed"],
            weaponReq=["axe_1h", "axe_2h", "sword_2h"],
            attrWeights={"str": 0.8, "dex": 0.2, "int": 0},
            attackData={"attackDamagePctAt1": 140, "attackDamagePctAt20": 260, "apsMultiplier": 0.85, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "bleedChance": 100, "hitsPerUse": 1},
            qualityEs="+1% Daño Físico por 1% Calidad",
            qualityEn="+1% Physical Damage per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "charged_slash", "Charged Slash", "Tajo Cargado",
            kind="active", color="red", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "Strike", "Lightning", "Projectile", "Chaining"],
            weaponReq=["sword_1h", "sword_2h"],
            attrWeights={"str": 0.5, "dex": 0.5, "int": 0},
            attackData={"attackDamagePctAt1": 115, "attackDamagePctAt20": 205, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 80}, "shockChance": 50, "hitsPerUse": 1},
            qualityEs="+1% Probabilidad de Shock por 1% Calidad",
            qualityEn="+1% Shock Chance per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "sand_scour", "Sand Scour", "Azote de Arena",
            kind="active", color="red", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "Strike", "Physical", "AoE"],
            weaponReq=["sword_1h", "sword_2h"],
            attrWeights={"str": 0.5, "dex": 0.5, "int": 0},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 195, "apsMultiplier": 1.05, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "intimidate", "Intimidate", "Intimidar",
            kind="active", color="red", gemColors=["red"], branchId="warcry",
            tags=["Warcry", "AoE", "Attack", "Physical", "Duration", "Cooldown"],
            weaponReq=[],
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            buffEffects=["Intimidates nearby enemies (+10% Attack Damage taken) and empowers subsequent Attacks"],
            qualityEs="+1% Recuperación de Enfriamiento de Gritos por 1% Calidad",
            qualityEn="+1% Warcry Cooldown Recovery Rate per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "blade_conduit", "Blade Conduit", "Conducto de Filo",
            kind="active", color="red", gemColors=["red", "green"], branchId="sword_axe",
            tags=["Attack", "Melee", "Lightning", "AoE", "Duration"],
            weaponReq=["sword_1h", "sword_2h"],
            attrWeights={"str": 0.5, "dex": 0.5, "int": 0},
            attackData={"attackDamagePctAt1": 105, "attackDamagePctAt20": 190, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 80}, "hitsPerUse": 1},
            qualityEs="+1% Duración de Efecto de Habilidad por 1% Calidad",
            qualityEn="+1% Skill Effect Duration per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "conduit_of_the_stormy_seas", "Conduit of the Stormy Seas", "Conducto de los Mares Tormentosos",
            kind="active", color="red", gemColors=["red", "green"], branchId="granted",
            tags=["Attack", "Melee", "Trigger", "Lightning", "Projectile", "Chaining", "AoE", "Duration", "Cooldown"],
            weaponReq=[],
            attrWeights={"str": 0, "dex": 0, "int": 0},
            attackData={"attackDamagePctAt1": 60, "attackDamagePctAt20": 110, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 100}, "hitsPerUse": 3},
            buffEffects=["Throws electrified weapon to create a Brinerot Conduit; Strikes spawn Living Conduits and Projectiles trigger chaining Brinerot Arcs"],
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=1,
        ),
        # --- FLAIL ---
        skill(
            "censer_sweep", "Censer Sweep", "Barrido de Incensario",
            kind="active", color="red", gemColors=["red", "blue"], branchId="flail",
            tags=["Attack", "Melee", "AoE", "Physical", "Fire"],
            weaponReq=["flail"],
            attrWeights={"str": 0.55, "dex": 0, "int": 0.45},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 195, "apsMultiplier": 0.95, "conversion": {"physToChaos": 0, "physToFire": 40, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "consecrated_flail", "Consecrated Strike", "Golpe Consagrado",
            kind="active", color="red", gemColors=["red", "blue"], branchId="flail",
            tags=["Attack", "Melee", "Strike", "AoE", "Fire", "Physical"],
            weaponReq=["flail", "mace_1h", "mace_2h"],
            attrWeights={"str": 0.55, "dex": 0, "int": 0.45},
            attackData={"attackDamagePctAt1": 120, "attackDamagePctAt20": 210, "apsMultiplier": 0.9, "conversion": {"physToChaos": 0, "physToFire": 50, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño Elemental por 1% Calidad",
            qualityEn="+1% Elemental Damage per 1% Quality",
            baseReqLevel=22,
        ),
        # --- QUARTERSTAFF / MONK ---
        skill(
            "ice_strike", "Ice Strike", "Golpe de Hielo",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "Strike", "Cold", "Quarterstaff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 195, "apsMultiplier": 1.15, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 80, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Frío por 1% Calidad",
            qualityEn="+1% Cold Damage per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "tempest_flurry", "Tempest Flurry", "Ráfaga de Tempestad",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "Strike", "Lightning", "Quarterstaff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 95, "attackDamagePctAt20": 165, "apsMultiplier": 1.3, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 70}, "hitsPerUse": 1},
            qualityEs="+0.5% Velocidad de Ataque por 1% Calidad",
            qualityEn="+0.5% Attack Speed per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "tempest_bell", "Tempest Bell", "Campana de la Tempestad",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "AoE", "Physical", "Quarterstaff", "Payoff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 120, "attackDamagePctAt20": 210, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "killing_palm", "Killing Palm", "Palma Letal",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "Strike", "Movement", "Physical", "Quarterstaff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 115, "attackDamagePctAt20": 185, "apsMultiplier": 1.05, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Probabilidad de Crítico por 1% Calidad",
            qualityEn="+1% Critical Hit Chance per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "storm_wave", "Storm Wave", "Ola de Tormenta",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "AoE", "Lightning", "Quarterstaff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 105, "attackDamagePctAt20": 190, "apsMultiplier": 1.0, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 80}, "hitsPerUse": 1},
            qualityEs="+1% Probabilidad de Shock por 1% Calidad",
            qualityEn="+1% Shock Chance per 1% Quality",
            baseReqLevel=22,
        ),
        skill(
            "falling_thunder", "Falling Thunder", "Trueno Descendente",
            kind="active", color="green", gemColors=["green", "blue"], branchId="quarterstaff",
            tags=["Attack", "Melee", "Projectile", "AoE", "Lightning", "Quarterstaff"],
            weaponReq=["quarterstaff"],
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            attackData={"attackDamagePctAt1": 100, "attackDamagePctAt20": 175, "apsMultiplier": 0.95, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 50}, "hitsPerUse": 1},
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=1,
        ),
        # --- ELEMENTAL SPELLS ---
        skill(
            "spark", "Spark", "Chispa",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Projectile", "Lightning", "Duration"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.65, "critChance": 9, "dmgType": "lightning", "minAt1": 4, "maxAt1": 14, "minAt20": 110, "maxAt20": 395, "hitsPerCast": 1},
            qualityEs="+1% Velocidad de Proyectil por 1% Calidad",
            qualityEn="+1% Projectile Speed per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "arc", "Arc", "Arco Voltaico",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Chaining", "Lightning"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.7, "critChance": 9, "dmgType": "lightning", "minAt1": 6, "maxAt1": 20, "minAt20": 150, "maxAt20": 520, "hitsPerCast": 1},
            qualityEs="+1% Probabilidad de Shock por 1% Calidad",
            qualityEn="+1% Shock Chance per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "fireball", "Fireball", "Bola de Fuego",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Projectile", "Fire", "AoE", "Ignite"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.75, "critChance": 9, "dmgType": "fire", "minAt1": 10, "maxAt1": 16, "minAt20": 310, "maxAt20": 470, "hitsPerCast": 1},
            qualityEs="+1% Probabilidad de Crítico por 1% Calidad",
            qualityEn="+1% Critical Hit Chance per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "flame_wall", "Flame Wall", "Muro de Llamas",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Fire", "AoE", "Duration", "Ignite"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.7, "critChance": 5, "dmgType": "fire", "minAt1": 8, "maxAt1": 14, "minAt20": 195, "maxAt20": 295, "hitsPerCast": 1},
            qualityEs="+1% Duración de Habilidad por 1% Calidad",
            qualityEn="+1% Skill Duration per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "frostbolt", "Frostbolt", "Descarga de Escarcha",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Projectile", "Cold", "AoE"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.75, "critChance": 9, "dmgType": "cold", "minAt1": 8, "maxAt1": 14, "minAt20": 250, "maxAt20": 380, "hitsPerCast": 1},
            qualityEs="+1% Velocidad de Proyectil por 1% Calidad",
            qualityEn="+1% Projectile Speed per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "ice_nova", "Ice Nova", "Nova de Hielo",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Cold", "AoE", "Nova"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.7, "critChance": 9, "dmgType": "cold", "minAt1": 12, "maxAt1": 20, "minAt20": 290, "maxAt20": 440, "hitsPerCast": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "comet", "Comet", "Cometa",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Cold", "AoE", "Payoff"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 1.15, "critChance": 11, "dmgType": "cold", "minAt1": 40, "maxAt1": 65, "minAt20": 580, "maxAt20": 870, "hitsPerCast": 1},
            qualityEs="+1% Daño de Frío por 1% Calidad",
            qualityEn="+1% Cold Damage per 1% Quality",
            baseReqLevel=41,
        ),
        skill(
            "orb_of_storms", "Orb of Storms", "Orbe de Tormentas",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Lightning", "AoE", "Duration", "Chaining"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.65, "critChance": 8, "dmgType": "lightning", "minAt1": 6, "maxAt1": 16, "minAt20": 130, "maxAt20": 370, "hitsPerCast": 1},
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "ball_lightning", "Ball Lightning", "Bola de Rayo",
            kind="active", color="blue", gemColors=["blue"], branchId="elemental",
            tags=["Spell", "Projectile", "Lightning", "AoE"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.75, "critChance": 8, "dmgType": "lightning", "minAt1": 8, "maxAt1": 24, "minAt20": 140, "maxAt20": 420, "hitsPerCast": 2},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=31,
        ),
        # --- OCCULT ---
        skill(
            "essence_drain", "Essence Drain", "Drenaje de Esencia",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "Projectile", "Chaos", "Duration"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.7, "critChance": 7, "dmgType": "chaos", "minAt1": 12, "maxAt1": 18, "minAt20": 260, "maxAt20": 390, "hitsPerCast": 1},
            qualityEs="+1% Daño de Caos por 1% Calidad",
            qualityEn="+1% Chaos Damage per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "contagion", "Contagion", "Contagio",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "AoE", "Chaos", "Duration"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.65, "critChance": 6, "dmgType": "chaos", "minAt1": 8, "maxAt1": 12, "minAt20": 180, "maxAt20": 270, "hitsPerCast": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "hexblast", "Hexblast", "Explosión de Maldición",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "AoE", "Chaos"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.8, "critChance": 10, "dmgType": "chaos", "minAt1": 35, "maxAt1": 55, "minAt20": 460, "maxAt20": 690, "hitsPerCast": 1},
            qualityEs="+1% Daño de Caos por 1% Calidad",
            qualityEn="+1% Chaos Damage per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "despair", "Despair", "Desesperación",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "Curse", "AoE", "Chaos", "Duration"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["-25% Chaos Resistance on Cursed Enemies"],
            qualityEs="+0.5% Reducción de Resistencia Caos por 1% Calidad",
            qualityEn="+0.5% Chaos Resistance Reduction per 1% Quality",
            baseReqLevel=18,
        ),
        skill(
            "dark_effigy", "Dark Effigy", "Efigie Oscura",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "Totem", "Projectile", "Chaos", "Duration"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.8, "critChance": 7, "dmgType": "chaos", "minAt1": 10, "maxAt1": 18, "minAt20": 190, "maxAt20": 310, "hitsPerCast": 1},
            qualityEs="+1% Duración de Habilidad por 1% Calidad",
            qualityEn="+1% Skill Duration per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "bonestorm", "Bonestorm", "Tormenta de Huesos",
            kind="active", color="blue", gemColors=["blue"], branchId="occult",
            tags=["Spell", "Projectile", "Physical", "AoE"],
            weaponReq=[], attrWeights={"str": 0, "dex": 0, "int": 1.0},
            spellData={"castTime": 0.75, "critChance": 11, "dmgType": "physical", "minAt1": 12, "maxAt1": 22, "minAt20": 210, "maxAt20": 350, "hitsPerCast": 2},
            qualityEs="+1% Probabilidad de Crítico por 1% Calidad",
            qualityEn="+1% Critical Hit Chance per 1% Quality",
            baseReqLevel=14,
        ),
        # --- PRIMAL ---
        skill(
            "entangle", "Entangle", "Enredar",
            kind="active", color="blue", gemColors=["red", "blue"], branchId="primal",
            tags=["Spell", "AoE", "Physical", "Duration"],
            weaponReq=[], attrWeights={"str": 0.4, "dex": 0, "int": 0.6},
            spellData={"castTime": 0.7, "critChance": 7, "dmgType": "physical", "minAt1": 10, "maxAt1": 16, "minAt20": 220, "maxAt20": 340, "hitsPerCast": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=6,
        ),
        skill(
            "volcano", "Volcano", "Volcán",
            kind="active", color="red", gemColors=["red", "blue"], branchId="primal",
            tags=["Spell", "AoE", "Projectile", "Fire", "Duration", "Ignite"],
            weaponReq=[], attrWeights={"str": 0.5, "dex": 0, "int": 0.5},
            spellData={"castTime": 0.85, "critChance": 8, "dmgType": "fire", "minAt1": 14, "maxAt1": 24, "minAt20": 260, "maxAt20": 410, "hitsPerCast": 1},
            qualityEs="+1% Daño de Fuego por 1% Calidad",
            qualityEn="+1% Fire Damage per 1% Quality",
            baseReqLevel=18,
        ),
        skill(
            "primal_maul", "Maul", "Aplastar (Oso)",
            kind="active", color="red", gemColors=["red", "blue"], branchId="primal",
            tags=["Attack", "Melee", "Slam", "AoE", "Physical", "Stun"],
            weaponReq=["talisman", "mace_2h"],
            attrWeights={"str": 0.65, "dex": 0, "int": 0.35},
            attackData={"attackDamagePctAt1": 130, "attackDamagePctAt20": 235, "apsMultiplier": 0.85, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 0, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "shred", "Shred", "Despedazar (Lobo)",
            kind="active", color="red", gemColors=["red", "green"], branchId="primal",
            tags=["Attack", "Melee", "Strike", "Cold", "Physical"],
            weaponReq=["talisman", "claw"],
            attrWeights={"str": 0.45, "dex": 0.55, "int": 0},
            attackData={"attackDamagePctAt1": 110, "attackDamagePctAt20": 190, "apsMultiplier": 1.15, "conversion": {"physToChaos": 0, "physToFire": 0, "physToCold": 40, "physToLightning": 0}, "hitsPerUse": 1},
            qualityEs="+0.5% Velocidad de Ataque por 1% Calidad",
            qualityEn="+0.5% Attack Speed per 1% Quality",
            baseReqLevel=1,
        ),
        # --- SPIRIT / AURAS / HERALDS / MINIONS / META ---
        skill(
            "plague_bearer", "Plague Bearer", "Portador de la Plaga",
            kind="spirit", color="green", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Chaos", "AoE", "Nova", "Poison"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0.65, "int": 0.35},
            spellData={"castTime": 0.6, "critChance": 5, "dmgType": "chaos", "minAt1": 25, "maxAt1": 40, "minAt20": 420, "maxAt20": 630, "hitsPerCast": 1},
            buffEffects=["Stores Poison damage into Plague Nova burst"],
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "herald_of_plague", "Herald of Plague", "Heraldo de la Plaga",
            kind="spirit", color="green", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Herald", "Chaos", "Poison", "AoE"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0.6, "int": 0.4},
            buffEffects=["Spreads strongest Poison on kill", "Herald of Plague Active"],
            qualityEs="+1% Magnitud de Veneno por 1% Calidad",
            qualityEn="+1% Poison Magnitude per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "withering_presence", "Withering Presence", "Presencia Marchita",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Chaos", "Aura", "Duration"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Periodically inflicts Withered on nearby enemies", "+10% Chaos Damage"],
            qualityEs="+1% Duración de Marchitar por 1% Calidad",
            qualityEn="+1% Withered Duration per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "ghost_dance", "Ghost Dance", "Danza Fantasmal",
            kind="spirit", color="green", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Defence", "EnergyShield", "Evasion"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0.5, "int": 0.5},
            buffEffects=["Recovers Energy Shield based on Evasion when hit"],
            qualityEs="+1% Evasión por 1% Calidad",
            qualityEn="+1% Evasion Rating per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "skeletal_arsonist", "Skeletal Arsonist", "Esqueleto Incendiario",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Minion", "Fire", "AoE", "Persistent", "Spirit"],
            weaponReq=[], spiritCost=39,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Summons Skeletal Arsonist minions"],
            qualityEs="+1% Vida Máxima de Esbirros por 1% Calidad",
            qualityEn="+1% Minion Maximum Life per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "skeletal_sniper", "Skeletal Sniper", "Esqueleto Francotirador",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Minion", "Projectile", "Physical", "Poison", "Persistent", "Spirit"],
            weaponReq=[], spiritCost=31,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Summons Skeletal Sniper minions"],
            qualityEs="+1% Daño de Esbirros por 1% Calidad",
            qualityEn="+1% Minion Damage per 1% Quality",
            baseReqLevel=1,
        ),
        skill(
            "skeletal_reaver", "Skeletal Reaver", "Esqueleto Segador",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Minion", "Melee", "Physical", "Persistent", "Spirit"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Summons Skeletal Reaver minions"],
            qualityEs="+1% Velocidad de Ataque de Esbirros por 1% Calidad",
            qualityEn="+1% Minion Attack Speed per 1% Quality",
            baseReqLevel=18,
        ),
        skill(
            "skeletal_frost_mage", "Skeletal Frost Mage", "Esqueleto Mago de Escarcha",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Minion", "Spell", "Cold", "Persistent", "Spirit"],
            weaponReq=[], spiritCost=39,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Summons Skeletal Frost Mage minions"],
            qualityEs="+1% Daño de Esbirros por 1% Calidad",
            qualityEn="+1% Minion Damage per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "archmage", "Archmage", "Archimago",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Lightning", "Spell", "Mana"],
            weaponReq=[], spiritCost=100,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Gain 8% of Non-Channeling Spell Damage as Extra Lightning Damage per 100 Maximum Mana"],
            qualityEs="+1% Daño Extra de Rayo por 1% Calidad",
            qualityEn="+1% Extra Lightning Damage per 1% Quality",
            baseReqLevel=58,
        ),
        skill(
            "grim_feast", "Grim Feast", "Festín Sombrío",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "EnergyShield", "Minion"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Overflow Energy Shield up to 200% via Remnants"],
            qualityEs="+1% Escudo de Energía por 1% Calidad",
            qualityEn="+1% Energy Shield per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "herald_of_ash", "Herald of Ash", "Heraldo de la Ceniza",
            kind="spirit", color="red", gemColors=["red", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Herald", "Fire", "AoE", "Ignite"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0.7, "dex": 0, "int": 0.3},
            buffEffects=["Overkill Fire explosion on kill"],
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "herald_of_ice", "Herald of Ice", "Heraldo del Hielo",
            kind="spirit", color="green", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Herald", "Cold", "AoE"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0.6, "int": 0.4},
            buffEffects=["Shatter enemies explode for Cold AoE damage"],
            qualityEs="+1% Daño de Frío por 1% Calidad",
            qualityEn="+1% Cold Damage per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "herald_of_thunder", "Herald of Thunder", "Heraldo del Trueno",
            kind="spirit", color="green", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Herald", "Lightning", "AoE"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 0.6, "int": 0.4},
            buffEffects=["Strikes nearby enemies with lightning bolts on Shock kill"],
            qualityEs="+1% Daño de Rayo por 1% Calidad",
            qualityEn="+1% Lightning Damage per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "wind_dancer", "Wind Dancer", "Danzarín del Viento",
            kind="spirit", color="green", gemColors=["green"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Evasion", "Attack", "Melee", "AoE"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            buffEffects=["+10% more Evasion Rating per Gale Force stage (up to 3)"],
            qualityEs="+1% Evasión por 1% Calidad",
            qualityEn="+1% Evasion Rating per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "combat_frenzy", "Combat Frenzy", "Frenesí de Combate",
            kind="spirit", color="green", gemColors=["green"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Charges"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0, "dex": 1.0, "int": 0},
            buffEffects=["Generates Frenzy Charges on Freeze, Electrocute, or Pin"],
            qualityEs="+1% Probabilidad de Carga por 1% Calidad",
            qualityEn="+1% Charge Chance per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "cast_on_shock", "Cast on Shock", "Lanzar al Electrocutar",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Trigger", "Meta", "Lightning"],
            weaponReq=[], spiritCost=60,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Triggers socketed Spells on Shocking enemies"],
            qualityEs="+1% Ganancia de Energía por 1% Calidad",
            qualityEn="+1% Energy Gain per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "cast_on_freeze", "Cast on Freeze", "Lanzar al Congelar",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Trigger", "Meta", "Cold"],
            weaponReq=[], spiritCost=60,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Triggers socketed Spells on Freezing enemies"],
            qualityEs="+1% Ganancia de Energía por 1% Calidad",
            qualityEn="+1% Energy Gain per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "cast_on_ignite", "Cast on Ignite", "Lanzar al Quemar",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Trigger", "Meta", "Fire"],
            weaponReq=[], spiritCost=60,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Triggers socketed Spells on Igniting enemies"],
            qualityEs="+1% Ganancia de Energía por 1% Calidad",
            qualityEn="+1% Energy Gain per 1% Quality",
            baseReqLevel=31,
        ),
        skill(
            "cast_on_critical", "Cast on Critical", "Lanzar al Crítico",
            kind="spirit", color="blue", gemColors=["green", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Trigger", "Meta", "Critical"],
            weaponReq=[], spiritCost=100,
            attrWeights={"str": 0, "dex": 0.4, "int": 0.6},
            buffEffects=["Triggers socketed Spells on Critical Hits"],
            qualityEs="+1% Ganancia de Energía por 1% Calidad",
            qualityEn="+1% Energy Gain per 1% Quality",
            baseReqLevel=58,
        ),
        skill(
            "blasphemy", "Blasphemy", "Blasfemia",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Aura", "Curse", "Meta"],
            weaponReq=[], spiritCost=60,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Applies socketed Curses as an Aura"],
            qualityEs="+1% Área de Efecto por 1% Calidad",
            qualityEn="+1% Area of Effect per 1% Quality",
            baseReqLevel=26,
        ),
        skill(
            "overwhelming_presence", "Overwhelming Presence", "Presencia Abrumadora",
            kind="spirit", color="red", gemColors=["red"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Aura", "Stun"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            buffEffects=["Reduces nearby enemies' Stun and Elemental Ailment Thresholds"],
            qualityEs="+1% Área de Aura por 1% Calidad",
            qualityEn="+1% Aura Area per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "time_of_need", "Time of Need", "Hora de Necesidad",
            kind="spirit", color="red", gemColors=["red", "blue"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Duration", "Recovery"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 0.5, "dex": 0, "int": 0.5},
            buffEffects=["Periodically heals Life and removes Curses/Ailments"],
            qualityEs="+1% Recuperación de Vida por 1% Calidad",
            qualityEn="+1% Life Recovery per 1% Quality",
            baseReqLevel=10,
        ),
        skill(
            "scavenged_plating", "Scavenged Plating", "Placas Recuperadas",
            kind="spirit", color="red", gemColors=["red"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Armour", "Duration"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            buffEffects=["Gain increased Armour when Breaking Enemy Armour"],
            qualityEs="+1% Armadura por 1% Calidad",
            qualityEn="+1% Armour per 1% Quality",
            baseReqLevel=14,
        ),
        skill(
            "berserk", "Berserk", "Frenesí Berserker",
            kind="spirit", color="red", gemColors=["red"], branchId="spirit",
            tags=["Buff", "Persistent", "Spirit", "Attack", "Melee"],
            weaponReq=[], spiritCost=30,
            attrWeights={"str": 1.0, "dex": 0, "int": 0},
            buffEffects=["Increases Rage effect while losing Life per second"],
            qualityEs="+1% Efecto de Furia por 1% Calidad",
            qualityEn="+1% Rage Effect per 1% Quality",
            baseReqLevel=58,
        ),
        skill(
            "blink", "Blink", "Destello",
            kind="spirit", color="blue", gemColors=["blue"], branchId="spirit",
            tags=["Spell", "Movement", "Persistent", "Spirit", "Cooldown"],
            weaponReq=[], spiritCost=60,
            attrWeights={"str": 0, "dex": 0, "int": 1.0},
            buffEffects=["Replaces Dodge Roll with instant teleport"],
            qualityEs="+1% Recuperación de Enfriamiento por 1% Calidad",
            qualityEn="+1% Cooldown Recovery Rate per 1% Quality",
            baseReqLevel=58,
        ),
    ]

    supports = [
        # --- Existing Poison / Chaos / Attack supports (exact IDs & stats preserved) ---
        sup("deadly_poison_1", "deadly_poison", "Deadly Poison I", "Veneno mortífero I", 1, "green", 1.0, 0, ["Attack", "Spell", "Poison", "Chaos", "Physical"], [], [{"type": "more_poison_mag", "value": 75}, {"type": "more_hit_damage", "value": -25}], "+75% más Magnitud de Veneno, 25% menos Daño con golpes", "+75% more Poison Magnitude, 25% less Hit Damage", 1),
        sup("deadly_poison_2", "deadly_poison", "Deadly Poison II", "Veneno mortífero II", 2, "green", 1.1, 0, ["Attack", "Spell", "Poison", "Chaos", "Physical"], [], [{"type": "more_poison_mag", "value": 100}, {"type": "more_hit_damage", "value": -25}], "+100% más Magnitud de Veneno, 25% menos Daño con golpes", "+100% more Poison Magnitude, 25% less Hit Damage", 28),
        sup("swift_affliction_1", "swift_affliction", "Swift Affliction I", "Aflicción veloz I", 1, "green", 1.0, 0, ["Duration", "Poison", "Bleed", "Ignite", "Chaos"], [], [{"type": "more_poison_mag", "value": 30}, {"type": "more_ailment_mag", "value": 30}, {"type": "ailment_duration_pct", "value": -20}], "+30% más Magnitud de Ailments Dañinos, 20% menos Duración de Ailments", "+30% more Damaging Ailment Magnitude, 20% less Ailment Duration", 1),
        sup("swift_affliction_2", "swift_affliction", "Swift Affliction II", "Aflicción veloz II", 2, "green", 1.1, 0, ["Duration", "Poison", "Bleed", "Ignite", "Chaos"], [], [{"type": "more_poison_mag", "value": 40}, {"type": "more_ailment_mag", "value": 40}, {"type": "ailment_duration_pct", "value": -10}], "+40% más Magnitud de Ailments Dañinos, 10% menos Duración", "+40% more Damaging Ailment Magnitude, 10% less Duration", 30),
        sup("rapid_attacks_1", "rapid_attacks", "Rapid Attacks I", "Ataques rápidos I", 1, "green", 1.0, 0, ["Attack"], [], [{"type": "more_attack_speed", "value": 20}], "+20% más Velocidad de Ataque", "+20% more Attack Speed", 1),
        sup("rapid_attacks_2", "rapid_attacks", "Rapid Attacks II", "Ataques rápidos II", 2, "green", 1.0, 0, ["Attack"], [], [{"type": "more_attack_speed", "value": 30}, {"type": "more_hit_damage", "value": -10}], "+30% más Velocidad de Ataque, 10% menos Daño con golpes", "+30% more Attack Speed, 10% less Hit Damage", 22),
        sup("rapid_attacks_3", "rapid_attacks", "Rapid Attacks III", "Ataques rápidos III", 3, "green", 1.0, 0, ["Attack"], [], [{"type": "more_attack_speed", "value": 40}, {"type": "more_hit_damage", "value": -20}], "+40% más Velocidad de Ataque, 20% menos Daño con golpes", "+40% more Attack Speed, 20% less Hit Damage", 48),
        sup("corrosion", "corrosion", "Corrosion", "Corrosión", 1, "green", 1.0, 0, ["Attack", "Spell", "Poison"], [], [{"type": "armour_break_on_poison", "value": 80}], "Los venenos aplican Ruptura de Armadura equivalente al 80% del daño de veneno", "Poisons Break Armour equal to 80% of Poison damage dealt", 1),
        sup("comorbidity", "comorbidity", "Comorbidity", "Comorbilidad", 1, "green", 1.0, 0, ["Poison"], [], [{"type": "extra_poison_stacks", "value": 1}, {"type": "ailment_duration_pct", "value": -30}], "+1 Veneno máximo, 30% menos Duración de Veneno (acelera ciclos de Veneno Necrótico)", "+1 max Poison stack, 30% less Poison Duration", 1),
        sup("escalating_poison", "escalating_poison", "Escalating Poison", "Veneno Intensificado", 1, "green", 1.0, 0, ["Poison"], [], [{"type": "more_poison_mag", "value": 15}], "+15% más Magnitud de Veneno por cada veneno activo (base +15%)", "+15% more Poison Magnitude ramping per active poison", 1),
        sup("bursting_plague", "bursting_plague", "Bursting Plague", "Plaga pustulosa", 2, "green", 1.0, 0, ["Poison", "Chaos"], [], [{"type": "more_poison_mag", "value": 15}], "Al acumular veneno explota infligiendo daño de Caos en área (+15% más eficacia)", "Explodes in Chaos AoE when Poison reaches threshold", 16),
        sup("chaos_infusion", "chaos_infusion", "Chaos Infusion", "Infusión de Caos", 1, "blue", 1.0, 0, ["Attack", "Spell"], [], [{"type": "extra_chaos_pct", "value": 25}, {"type": "more_non_chaos", "value": -30}], "Gana 25% de Daño como Daño Extra de Caos, 30% menos Daño no-Caos", "Gain 25% of Damage as Extra Chaos Damage, 30% less Non-Chaos Damage", 14),
        sup("magnified_area_1", "magnified_area", "Magnified Area I", "Área magnificada I", 1, "blue", 1.0, 0, ["AoE", "Nova"], [], [{"type": "more_aoe", "value": 30}], "+30% más Área de Efecto", "+30% more Area of Effect", 1),
        sup("magnified_area_2", "magnified_area", "Magnified Area II", "Área magnificada II", 2, "blue", 1.0, 0, ["AoE", "Nova"], [], [{"type": "more_aoe", "value": 45}], "+45% más Área de Efecto", "+45% more Area of Effect", 26),
        sup("concentrated_effect", "concentrated_effect", "Concentrated Effect", "Efecto Concentrado", 2, "blue", 1.0, 0, ["AoE"], [], [{"type": "more_damage", "value": 35}, {"type": "more_aoe", "value": -35}], "+35% más Daño de Área, 35% menos Área de Efecto", "+35% more Area Damage, 35% less Area of Effect", 26),
        sup("acceleration", "acceleration", "Acceleration", "Aceleración", 1, "green", 1.0, 0, ["Projectile"], [], [{"type": "proj_speed_pct", "value": 40}], "+40% más Velocidad de Proyectiles", "+40% more Projectile Speed", 1),
        sup("pierce", "pierce", "Pierce", "Perforar", 1, "green", 1.0, 0, ["Projectile"], [], [{"type": "pierce_count", "value": 2}], "Los proyectiles perforan hasta 2 objetivos adicionales", "Projectiles Pierce 2 additional targets", 1),
        sup("vicious_projectiles", "vicious_projectiles", "Vicious Projectiles", "Proyectiles Viciosos", 2, "green", 1.0, 0, ["Attack", "Projectile"], [], [{"type": "more_damage", "value": 25}, {"type": "more_poison_mag", "value": 20}, {"type": "more_attack_speed", "value": -10}], "+25% más Daño Físico/Caos de Proyectiles, +20% Magnitud Ailments, 10% menos Vel. Ataque", "+25% more Projectile Attack Damage, 10% less Attack Speed", 22),
        sup("close_combat", "close_combat", "Close Combat", "Combate Cercano", 2, "green", 1.0, 0, ["Attack", "Melee"], [], [{"type": "more_damage", "value": 25}], "+25% más Daño Cuerpo a Cuerpo a corta distancia", "+25% more Melee Damage at close range", 16),
        sup("persistence", "persistence", "Persistence", "Persistencia", 1, "red", 1.0, 0, ["Duration"], [], [{"type": "skill_duration_pct", "value": 40}], "+40% más Duración de Efectos de Habilidad", "+40% more Skill Effect Duration", 1),
        sup("ingenuity", "ingenuity", "Ingenuity", "Ingenio", 2, "blue", 1.0, 0, ["Cooldown", "Mark", "Buff"], [], [{"type": "cooldown_recovery_pct", "value": 30}], "+30% más Recuperación de Enfriamiento", "+30% more Cooldown Recovery Rate", 20),
        sup("conceal", "conceal", "Conceal", "Ocultar", 1, "green", 1.0, 0, ["Buff", "Movement"], [], [{"type": "skill_duration_pct", "value": 25}], "+25% Duración de Sigilo/Velo", "+25% Stealth Duration", 1),
        # --- Existing General PoE 2 Supports ---
        sup("brutality", "brutality", "Brutality", "Brutalidad", 1, "red", 1.0, 0, ["Attack", "Spell", "Physical"], [], [{"type": "more_phys_damage", "value": 35}], "+35% más Daño Físico, no inflige Daño Elemental o Caos", "+35% more Physical Damage, deal no Elemental or Chaos Damage", 1),
        sup("heft", "heft", "Heft", "Peso", 1, "red", 1.0, 0, ["Attack", "Physical"], [], [{"type": "more_max_phys", "value": 30}], "+30% más Daño Físico Máximo", "+30% more Maximum Physical Damage", 1),
        sup("fist_of_war", "fist_of_war", "Fist of War", "Puño de Guerra", 2, "red", 1.0, 0, ["Slam"], [], [{"type": "more_damage", "value": 40}, {"type": "more_aoe", "value": 30}], "Cada pocos segundos potencia el Slam con +40% más Daño y +30% Área", "Ancestrally boosts Slams with +40% more Damage and +30% Area", 22),
        sup("martial_tempo", "martial_tempo", "Martial Tempo", "Ritmo Marcial", 1, "green", 1.0, 0, ["Attack"], [], [{"type": "more_attack_speed", "value": 25}], "+25% más Velocidad de Ataque", "+25% more Attack Speed", 1),
        sup("primal_armament", "primal_armament", "Primal Armament", "Armamento Primigenio", 1, "red", 1.0, 0, ["Attack"], [], [{"type": "more_ele_damage", "value": 25}], "+25% más Daño Elemental con Ataques", "+25% more Weapon Elemental Damage", 1),
        sup("lightning_infusion", "lightning_infusion", "Lightning Infusion", "Infusión de Rayo", 1, "green", 1.0, 0, ["Attack", "Spell"], [], [{"type": "extra_lightning_pct", "value": 25}], "Gana 25% de Daño como Daño Extra de Rayo", "Gain 25% of Damage as Extra Lightning Damage", 1),
        sup("fire_infusion", "fire_infusion", "Fire Infusion", "Infusión de Fuego", 1, "red", 1.0, 0, ["Attack", "Spell"], [], [{"type": "extra_fire_pct", "value": 25}], "Gana 25% de Daño como Daño Extra de Fuego", "Gain 25% of Damage as Extra Fire Damage", 1),
        sup("cold_infusion", "cold_infusion", "Cold Infusion", "Infusión de Frío", 1, "green", 1.0, 0, ["Attack", "Spell"], [], [{"type": "extra_cold_pct", "value": 25}], "Gana 25% de Daño como Daño Extra de Frío", "Gain 25% of Damage as Extra Cold Damage", 1),
        sup("arcane_tempo", "arcane_tempo", "Arcane Tempo", "Ritmo Arcano", 1, "blue", 1.0, 0, ["Spell"], [], [{"type": "more_cast_speed", "value": 25}], "+25% más Velocidad de Casteo", "+25% more Cast Speed", 1),
        sup("considered_casting", "considered_casting", "Considered Casting", "Lanzamiento Meditado", 2, "blue", 1.0, 0, ["Spell"], [], [{"type": "more_damage", "value": 35}, {"type": "more_cast_speed", "value": -15}], "+35% más Daño de Hechizos, 15% menos Velocidad de Casteo", "+35% more Spell Damage, 15% less Cast Speed", 22),
        sup("controlled_destruction", "controlled_destruction", "Controlled Destruction", "Destrucción Controlada", 1, "blue", 1.0, 0, ["Spell"], [], [{"type": "more_damage", "value": 30}, {"type": "more_crit_chance", "value": -100}], "+30% más Daño de Hechizos, no puede asestar Críticos", "+30% more Spell Damage, never deals Critical Hits", 14),
        sup("inevitable_critical", "inevitable_critical", "Inevitable Critical", "Crítico Inevitable", 2, "blue", 1.0, 0, ["Attack", "Spell"], [], [{"type": "more_crit_chance", "value": 50}], "+50% más Probabilidad de Crítico (aumenta hasta que crite)", "+50% more Critical Hit Chance", 20),
        sup("supercritical", "supercritical", "Supercritical", "Supercrítico", 2, "blue", 1.0, 0, ["Attack", "Spell"], [], [{"type": "crit_dmg_bonus", "value": 80}, {"type": "more_crit_chance", "value": -20}], "+80% Bono de Daño Crítico, 20% menos Probabilidad de Crítico", "+80% Critical Damage Bonus, 20% less Critical Chance", 26),
        sup("scattershot", "scattershot", "Scattershot", "Disparo Disperso", 1, "green", 1.0, 0, ["Projectile"], [], [{"type": "more_damage", "value": -20}, {"type": "more_attack_speed", "value": -15}], "+2 Proyectiles adicionales, 20% menos Daño", "+2 Additional Projectiles, 20% less Damage", 1),
        sup("fork", "fork", "Fork", "Bifurcación", 2, "green", 1.0, 0, ["Projectile"], [], [], "Los proyectiles se bifurcan al golpear", "Projectiles Fork on Hit", 18),
        sup("chain", "chain", "Chain", "Encadenar", 2, "green", 1.0, 0, ["Projectile", "Chaining"], [], [{"type": "more_damage", "value": -25}], "+2 Encadenamientos, 25% menos Daño con golpes", "+2 Chains, 25% less Hit Damage", 20),
        sup("deep_cuts", "deep_cuts", "Deep Cuts", "Cortes Profundos", 1, "red", 1.0, 0, ["Attack", "Physical", "Bleed"], [], [{"type": "more_bleed_mag", "value": 75}, {"type": "more_hit_damage", "value": -25}], "+75% más Magnitud de Sangrado, 25% menos Daño con golpes", "+75% more Bleed Magnitude, 25% less Hit Damage", 1),
        sup("searing_flame", "searing_flame", "Searing Flame", "Llama Abrasadora", 1, "red", 1.0, 0, ["Fire", "Ignite"], [], [{"type": "more_ignite_mag", "value": 75}, {"type": "more_hit_damage", "value": -25}], "+75% más Magnitud de Ignición, 25% menos Daño con golpes", "+75% more Ignite Magnitude, 25% less Hit Damage", 1),
        sup("clarity", "clarity", "Clarity", "Claridad", 1, "blue", 1.0, 10, ["Persistent", "Spirit"], [], [{"type": "mana_regen_pct", "value": 30}], "+30% Regeneración de Maná mientras el aura está activa (+10 Espíritu)", "+30% increased Mana Regeneration Rate (+10 Spirit)", 10),
        sup("vitality", "vitality", "Vitality", "Vitalidad", 1, "red", 1.0, 20, ["Persistent", "Spirit"], [], [{"type": "life_regen_pct", "value": 1}], "Regenera 1% de Vida por segundo (+20 Espíritu)", "Regenerate 1% of Life per second (+20 Spirit)", 10),
        sup("precision", "precision", "Precision", "Precisión", 1, "green", 1.0, 10, ["Persistent", "Spirit"], [], [{"type": "accuracy_pct", "value": 30}], "+30% Precisión (+10 Espíritu)", "+30% increased Accuracy Rating (+10 Spirit)", 10),
        sup("cannibalism", "cannibalism", "Cannibalism", "Canibalismo", 1, "red", 1.0, 15, ["Persistent", "Spirit"], [], [], "Recupera 4% de Vida al matar (+15 Espíritu)", "Recover 4% of Life on Kill (+15 Spirit)", 10),
        sup("feeding_frenzy", "feeding_frenzy", "Feeding Frenzy", "Frenesí Alimenticio", 1, "blue", 1.0, 0, ["Minion"], [], [{"type": "more_minion_dmg", "value": 25}], "Los esbirros tienen +25% más Daño y Velocidad", "Minions deal 25% more Damage and Attack faster", 10),
        sup("meat_shield", "meat_shield", "Meat Shield", "Escudo de Carne", 1, "blue", 1.0, 0, ["Minion"], [], [], "Los esbirros tienen +50% más Vida y provocan enemigos cercanos", "Minions have 50% more Life and Taunt", 10),
        # --- Additional PoE 2 Supports (bringing total to 60+) ---
        sup("envenom", "envenom", "Envenom", "Envenenar", 1, "green", 1.0, 0, ["Attack", "Spell"], [], [{"type": "poison_chance", "value": 60}], "+60% Probabilidad de Envenenar al golpear", "60% chance to Poison on Hit", 1),
        sup("lacerate_sup", "lacerate_sup", "Lacerate", "Lacerar", 1, "red", 1.0, 0, ["Attack", "Physical"], [], [{"type": "bleed_chance", "value": 50}], "+50% Probabilidad de Sangrado al golpear", "50% chance to cause Bleeding on Hit", 1),
        sup("aftershock", "aftershock", "Aftershock", "Réplica", 2, "red", 1.0, 0, ["Slam"], [], [{"type": "more_damage", "value": 20}], "Los Slams tienen probabilidad de crear una réplica", "Slams have a chance to cause an Aftershock", 22),
        sup("crater", "crater", "Crater", "Cráter", 3, "red", 1.0, 0, ["Slam", "AoE"], [], [{"type": "more_aoe", "value": 25}, {"type": "extra_fire_pct", "value": 20}], "Crea fisuras ardientes (+25% Área, +20% Fuego Extra)", "Creates burning fissures (+25% Area, +20% Extra Fire)", 48),
        sup("impact_shockwave", "impact_shockwave", "Impact Shockwave", "Onda de Choque", 2, "red", 1.0, 0, ["Attack", "Melee", "Strike"], [], [{"type": "more_aoe", "value": 20}], "Los golpes crean una onda de choque al Aturdir", "Melee Strikes unleash a shockwave on Heavy Stun", 20),
        sup("elemental_focus", "elemental_focus", "Elemental Focus", "Foco Elemental", 2, "blue", 1.0, 0, ["Attack", "Spell", "Fire", "Cold", "Lightning"], [], [{"type": "more_damage", "value": 25}], "+25% más Daño Elemental, no puede infligir Estados Elementales", "25% more Elemental Damage, cannot inflict Elemental Ailments", 26),
        sup("rising_tempest", "rising_tempest", "Rising Tempest", "Tempestad Creciente", 3, "blue", 1.0, 0, ["Spell", "Fire", "Cold", "Lightning"], [], [{"type": "more_damage", "value": 36}], "+12% más Daño por cada elemento distinto casteado recientemente", "12% more Damage per elemental type used recently", 48),
        sup("spell_echo", "spell_echo", "Spell Echo", "Eco de Hechizo", 3, "blue", 1.0, 0, ["Spell", "AoE"], [], [{"type": "more_cast_speed", "value": 30}, {"type": "more_damage", "value": -10}], "Los hechizos se repiten (+30% Vel. Casteo, 10% menos Daño)", "Spells repeat once (+30% Cast Speed, 10% less Damage)", 48),
        sup("hourglass", "hourglass", "Hourglass", "Reloj de Arena", 2, "blue", 1.0, 0, ["Spell", "Cooldown"], [], [{"type": "more_damage", "value": 40}], "+40% más Daño con enfriamiento adicional", "40% more Damage, adds a Cooldown", 26),
        sup("ambrosia", "ambrosia", "Ambrosia", "Ambrosía", 3, "green", 1.0, 0, ["Attack", "Bow", "Crossbow"], [], [{"type": "extra_lightning_pct", "value": 40}], "Consume cargas de Frasco de Maná para ganar Daño Extra de Rayo", "Consumes Mana Flask charges for Extra Lightning Damage", 48),
        sup("conduction", "conduction", "Conduction", "Conducción", 1, "blue", 1.0, 0, ["Lightning"], [], [{"type": "shock_chance", "value": 100}], "+100% Probabilidad de aplicar Shock", "100% increased Chance to Shock", 1),
        sup("overcharge", "overcharge", "Overcharge", "Sobrecarga", 2, "blue", 1.0, 0, ["Lightning"], [], [{"type": "more_damage", "value": -20}], "Shocks más potentes (+75% Magnitud Shock, 20% menos Daño)", "Stronger Shocks (+75% Shock Magnitude, 20% less Damage)", 20),
        sup("glaciation", "glaciation", "Glaciation", "Glaciación", 1, "blue", 1.0, 0, ["Cold"], [], [{"type": "freeze_buildup", "value": 50}], "+50% Acumulación de Congelación", "50% more Freeze Buildup", 1),
        sup("hypothermia", "hypothermia", "Hypothermia", "Hipotermia", 2, "blue", 1.0, 0, ["Cold"], [], [{"type": "more_damage", "value": 25}], "+25% más Daño de Frío contra enemigos Enfriados", "25% more Cold Damage vs Chilled enemies", 22),
        sup("impetus", "impetus", "Impetus", "Ímpetu", 2, "blue", 1.0, 0, ["Trigger", "Meta"], [], [{"type": "energy_gain", "value": 40}], "+40% Ganancia de Energía en habilidades Meta", "40% more Energy gained by Meta Skills", 26),
        sup("bidding", "bidding", "Bidding", "Mandato", 2, "blue", 1.0, 0, ["Minion"], [], [{"type": "more_minion_dmg", "value": 30}], "+30% más Daño de habilidades de mando de esbirros", "30% more Minion Command Skill Damage", 22),
        # --- Duelist / Elemental / Warcry / Utility Supports ---
        sup("elemental_armament_1", "elemental_armament", "Elemental Armament I", "Armamento Elemental I", 1, "red", 1.0, 0, ["Attack"], [], [{"type": "more_ele_damage", "value": 20}], "+20% más Daño Elemental con Ataques", "+20% more Elemental Damage with Attacks", 1),
        sup("elemental_armament_2", "elemental_armament", "Elemental Armament II", "Armamento Elemental II", 2, "red", 1.0, 0, ["Attack"], [], [{"type": "more_ele_damage", "value": 25}], "+25% más Daño Elemental con Ataques", "+25% more Elemental Damage with Attacks", 22),
        sup("elemental_armament_3", "elemental_armament", "Elemental Armament III", "Armamento Elemental III", 3, "red", 1.0, 0, ["Attack"], [], [{"type": "more_ele_damage", "value": 30}], "+30% más Daño Elemental con Ataques", "+30% more Elemental Damage with Attacks", 48),
        sup("lightning_attunement", "lightning_attunement", "Lightning Attunement", "Sintonía con el Rayo", 1, "blue", 1.0, 0, ["Attack", "Spell"], [], [{"type": "extra_lightning_pct", "value": 25}], "Gana 25% de Daño como Daño Extra de Rayo", "Gain 25% of Damage as Extra Lightning Damage", 1),
        sup("vampirism", "vampirism", "Vampirism", "Vampirismo", 2, "red", 1.0, 0, ["Strike"], [], [{"type": "life_leech_boost", "value": 20}], "Otorga Potencia Vampírica (robo de vida mejorado) cada 6s", "Grants Vampiric Boost (enhanced Life Leech) every 6s", 18),
        sup("living_lightning_1", "living_lightning", "Living Lightning I", "Rayo Viviente I", 1, "blue", 1.0, 0, ["Lightning", "Attack", "Spell"], [], [{"type": "summon_living_lightning", "value": 3}], "Invoca hasta 3 Rayos Vivientes temporales al golpear con Rayo", "Summons up to 3 temporary Living Lightning minions on Lightning hit", 1),
        sup("living_lightning_2", "living_lightning", "Living Lightning II", "Rayo Viviente II", 2, "blue", 1.0, 0, ["Lightning", "Attack", "Spell"], [], [{"type": "summon_living_lightning", "value": 5}, {"type": "more_minion_dmg", "value": 25}], "Invoca hasta 5 Rayos Vivientes temporales (+25% más Daño de esbirros)", "Summons up to 5 temporary Living Lightning minions (+25% more Minion Damage)", 26),
        sup("stun_1", "stun", "Stun I", "Aturdimiento I", 1, "red", 1.0, 0, ["Attack", "Spell"], [], [{"type": "stun_buildup_pct", "value": 50}], "+50% más Acumulación de Aturdimiento Pesado (Heavy Stun)", "+50% more Heavy Stun Buildup", 1),
        sup("stun_2", "stun", "Stun II", "Aturdimiento II", 2, "red", 1.0, 0, ["Attack", "Spell"], [], [{"type": "stun_buildup_pct", "value": 80}], "+80% más Acumulación de Aturdimiento Pesado (Heavy Stun)", "+80% more Heavy Stun Buildup", 22),
        sup("find_weakness", "find_weakness", "Find Weakness", "Encontrar Debilidad", 2, "green", 1.0, 0, ["Attack", "Spell"], [], [{"type": "critical_weakness_on_full_life", "value": 1}], "Aplica Debilidad Crítica al golpear enemigos con Vida llena", "Applies Critical Weakness when hitting enemies on Full Life", 18),
        sup("raging_cry", "raging_cry", "Raging Cry", "Grito Furioso", 1, "red", 1.0, 0, ["Warcry"], [], [{"type": "rage_per_enemy", "value": 4}], "Genera +4 de Furia (Rage) por cada enemigo en presencia", "Generates 4 Rage per enemy in Presence", 6),
        sup("second_wind", "second_wind", "Second Wind", "Segundo Aliento", 2, "green", 1.0, 0, ["Cooldown", "Warcry"], [], [{"type": "extra_cooldown_uses", "value": 1}], "+1 uso de Enfriamiento adicional", "+1 additional Cooldown Use", 18),
        sup("lifetap", "lifetap", "Lifetap", "Fuente de Vida", 1, "red", 1.0, 0, [], ["Persistent", "Spirit"], [{"type": "cost_as_life_pct", "value": 100}], "Los costes de la habilidad se pagan con Vida en lugar de Maná", "Skill costs Life instead of Mana", 1),
        sup("electrocute", "electrocute", "Electrocute", "Electrocutar", 2, "blue", 1.0, 0, ["Lightning", "Attack", "Spell"], [], [{"type": "electrocute_buildup_pct", "value": 100}], "El daño de Rayo acumula Parálisis (Electrocute) en lugar de Shock", "Lightning Damage builds up Electrocute instead of Shock", 18),
        sup("energy_barrier", "energy_barrier", "Energy Barrier", "Barrera de Energía", 1, "blue", 1.0, 0, [], ["Persistent", "Spirit"], [{"type": "es_recharge_on_stun", "value": 1}], "Inicia la recarga de Escudo de Energía si quedas aturdido usando la habilidad", "Starts Energy Shield recharge when stunned while using the skill", 1),
    ]

    bases = []

    # --- WEAPONS (Lv 1 to 78+, ALL PoE 2 families) ---
    # Daggers (1H martial, maxRuneSockets 2) — preserving exact IDs for glass_shank, advanced_poignard, expert_poignard, expert_criss_dagger
    bases.extend([
        base_item("glass_shank", "Glass Shank", "Daga de Vidrio", "dagger", "weapon", 1, 0, 11, 9, "1h", True, 2, {"physMin": 6, "physMax": 13, "aps": 1.5, "critChance": 10}, None, {"statId": "imp_crit_chance", "val": 20, "textEs": "+20% Prob. Crítico Local", "textEn": "20% increased Critical Hit Chance"}),
        base_item("crone_knife", "Crone Knife", "Cuchillo de Vieja", "dagger", "weapon", 10, 0, 22, 16, "1h", True, 2, {"physMin": 11, "physMax": 22, "aps": 1.5, "critChance": 10.5}, None),
        base_item("skinning_knife", "Skinning Knife", "Cuchillo de Desollar", "dagger", "weapon", 22, 0, 39, 26, "1h", True, 2, {"physMin": 17, "physMax": 34, "aps": 1.55, "critChance": 11.0}, None),
        base_item("moon_dagger", "Moon Dagger", "Daga Lunar", "dagger", "weapon", 34, 0, 56, 38, "1h", True, 2, {"physMin": 22, "physMax": 45, "aps": 1.55, "critChance": 11.5}, None),
        base_item("advanced_poignard", "Advanced Poignard", "Puñal Avanzado", "dagger", "weapon", 45, 0, 72, 48, "1h", True, 2, {"physMin": 26, "physMax": 54, "aps": 1.55, "critChance": 11.5}, None, {"statId": "imp_crit_chance", "val": 30, "textEs": "+30% Prob. Crítico Local", "textEn": "30% increased Critical Hit Chance"}),
        base_item("advanced_kris", "Advanced Blood Kris", "Kris Sangriento Avanzado", "dagger", "weapon", 58, 0, 92, 62, "1h", True, 2, {"physMin": 34, "physMax": 68, "aps": 1.55, "critChance": 12.0}, None),
        base_item("expert_poignard", "Expert Poignard", "Puñal Experto", "dagger", "weapon", 75, 0, 118, 78, "1h", True, 2, {"physMin": 42, "physMax": 86, "aps": 1.6, "critChance": 12.0}, None, {"statId": "imp_crit_chance", "val": 30, "textEs": "+30% Prob. Crítico Local", "textEn": "30% increased Critical Hit Chance"}),
        base_item("expert_criss_dagger", "Expert Criss Dagger", "Daga Kris Experta", "dagger", "weapon", 78, 0, 125, 84, "1h", True, 2, {"physMin": 46, "physMax": 92, "aps": 1.55, "critChance": 13.0}, None, {"statId": "imp_crit_dmg", "val": 30, "textEs": "+30% Bono de Daño Crítico", "textEn": "+30% to Critical Damage Bonus"}),
    ])

    # Claws (1H martial)
    bases.extend([
        base_item("nailed_fist", "Nailed Fist", "Puño Clavado", "claw", "weapon", 1, 0, 11, 7, "1h", True, 2, {"physMin": 5, "physMax": 12, "aps": 1.55, "critChance": 8.0}, None, {"statId": "life_on_hit", "val": 4, "textEs": "+4 Vida por Golpe", "textEn": "Gain 4 Life per Enemy Hit"}),
        base_item("sharktooth_claw", "Sharktooth Claw", "Garra de Tiburón", "claw", "weapon", 14, 0, 30, 15, "1h", True, 2, {"physMin": 12, "physMax": 26, "aps": 1.55, "critChance": 8.5}, None, {"statId": "life_on_hit", "val": 8, "textEs": "+8 Vida por Golpe", "textEn": "Gain 8 Life per Enemy Hit"}),
        base_item("double_claw", "Double Claw", "Garra Doble", "claw", "weapon", 30, 0, 56, 26, "1h", True, 2, {"physMin": 20, "physMax": 44, "aps": 1.6, "critChance": 9.0}, None, {"statId": "life_on_hit", "val": 12, "textEs": "+12 Vida por Golpe", "textEn": "Gain 12 Life per Enemy Hit"}),
        base_item("advanced_void_claw", "Advanced Void Claw", "Garra del Vacío Avanzada", "claw", "weapon", 50, 0, 88, 36, "1h", True, 2, {"physMin": 29, "physMax": 64, "aps": 1.6, "critChance": 9.2}, None, {"statId": "life_on_hit", "val": 18, "textEs": "+18 Vida por Golpe", "textEn": "Gain 18 Life per Enemy Hit"}),
        base_item("expert_claw", "Expert Void Claw", "Garra del Vacío Experta", "claw", "weapon", 75, 0, 130, 50, "1h", True, 2, {"physMin": 40, "physMax": 88, "aps": 1.6, "critChance": 9.5}, None, {"statId": "life_on_hit", "val": 24, "textEs": "+24 Vida por Golpe", "textEn": "Gain 24 Life per Enemy Hit"}),
    ])

    # Swords 1H (1H martial)
    bases.extend([
        base_item("rusted_sword", "Rusted Sword", "Espada Oxidada", "sword_1h", "weapon", 1, 9, 9, 0, "1h", True, 2, {"physMin": 6, "physMax": 12, "aps": 1.45, "critChance": 6.5}, None),
        base_item("broadsword", "Broadsword", "Espada Ancha", "sword_1h", "weapon", 12, 18, 14, 0, "1h", True, 2, {"physMin": 12, "physMax": 24, "aps": 1.45, "critChance": 6.8}, None),
        base_item("war_sword", "War Sword", "Espada de Guerra", "sword_1h", "weapon", 26, 36, 28, 0, "1h", True, 2, {"physMin": 20, "physMax": 38, "aps": 1.45, "critChance": 7.0}, None),
        base_item("elegant_sword", "Elegant Sword", "Espada Elegante", "sword_1h", "weapon", 42, 54, 48, 0, "1h", True, 2, {"physMin": 29, "physMax": 56, "aps": 1.5, "critChance": 7.5}, None),
        base_item("advanced_war_sword", "Advanced War Sword", "Espada de Guerra Avanzada", "sword_1h", "weapon", 58, 72, 62, 0, "1h", True, 2, {"physMin": 38, "physMax": 74, "aps": 1.5, "critChance": 7.5}, None),
        base_item("expert_bastard_sword", "Expert Runic Sword", "Espada Rúnica Experta", "sword_1h", "weapon", 75, 92, 82, 0, "1h", True, 2, {"physMin": 48, "physMax": 92, "aps": 1.5, "critChance": 8.0}, None),
    ])

    # Swords 2H (2H martial)
    bases.extend([
        base_item("corroded_blade", "Corroded Blade", "Hoja Corroída", "sword_2h", "weapon", 1, 14, 10, 0, "2h", True, 2, {"physMin": 10, "physMax": 22, "aps": 1.2, "critChance": 6.0}, None),
        base_item("bastard_sword", "Bastard Sword", "Espada Bastarda", "sword_2h", "weapon", 16, 32, 22, 0, "2h", True, 2, {"physMin": 22, "physMax": 46, "aps": 1.2, "critChance": 6.5}, None),
        base_item("highland_blade", "Highland Blade", "Hoja de las Tierras Altas", "sword_2h", "weapon", 34, 62, 42, 0, "2h", True, 2, {"physMin": 38, "physMax": 76, "aps": 1.2, "critChance": 6.8}, None),
        base_item("advanced_reaver_sword", "Advanced Reaver Sword", "Espada Segadora Avanzada", "sword_2h", "weapon", 54, 96, 62, 0, "2h", True, 2, {"physMin": 56, "physMax": 110, "aps": 1.25, "critChance": 7.0}, None),
        base_item("expert_greatsword", "Expert Exquisite Greatsword", "Mandoble Exquisito Experto", "sword_2h", "weapon", 76, 128, 86, 0, "2h", True, 2, {"physMin": 78, "physMax": 152, "aps": 1.25, "critChance": 7.5}, None),
    ])

    # Axes 1H (1H martial)
    bases.extend([
        base_item("rusted_hatchet", "Rusted Hatchet", "Hacha de Mano Oxidada", "axe_1h", "weapon", 1, 14, 0, 0, "1h", True, 2, {"physMin": 7, "physMax": 14, "aps": 1.35, "critChance": 5.5}, None),
        base_item("boarding_axe", "Boarding Axe", "Hacha de Abordaje", "axe_1h", "weapon", 14, 30, 12, 0, "1h", True, 2, {"physMin": 14, "physMax": 29, "aps": 1.35, "critChance": 5.5}, None),
        base_item("tomahawk", "Tomahawk", "Tomahawk", "axe_1h", "weapon", 30, 56, 22, 0, "1h", True, 2, {"physMin": 24, "physMax": 48, "aps": 1.35, "critChance": 5.8}, None),
        base_item("advanced_siege_axe", "Advanced Siege Axe", "Hacha de Asedio Avanzada", "axe_1h", "weapon", 52, 92, 34, 0, "1h", True, 2, {"physMin": 38, "physMax": 76, "aps": 1.35, "critChance": 6.0}, None),
        base_item("expert_axe_1h", "Expert Vaal Hatchet", "Hacha Vaal Experta", "axe_1h", "weapon", 75, 124, 48, 0, "1h", True, 2, {"physMin": 52, "physMax": 102, "aps": 1.4, "critChance": 6.0}, None),
    ])

    # Axes 2H (2H martial)
    bases.extend([
        base_item("stone_axe", "Stone Axe", "Hacha de Piedra", "axe_2h", "weapon", 1, 18, 0, 0, "2h", True, 2, {"physMin": 12, "physMax": 24, "aps": 1.1, "critChance": 5.0}, None),
        base_item("jade_chopper", "Jade Chopper", "Cuchilla de Jade", "axe_2h", "weapon", 18, 42, 16, 0, "2h", True, 2, {"physMin": 28, "physMax": 54, "aps": 1.1, "critChance": 5.2}, None),
        base_item("timber_axe", "Timber Axe", "Hacha de Leñador", "axe_2h", "weapon", 36, 76, 28, 0, "2h", True, 2, {"physMin": 46, "physMax": 88, "aps": 1.1, "critChance": 5.5}, None),
        base_item("advanced_labrys", "Advanced Labrys", "Labrys Avanzada", "axe_2h", "weapon", 56, 118, 38, 0, "2h", True, 2, {"physMin": 68, "physMax": 128, "aps": 1.15, "critChance": 5.5}, None),
        base_item("expert_axe_2h", "Expert Despot Axe", "Hacha de Déspota Experta", "axe_2h", "weapon", 77, 158, 52, 0, "2h", True, 2, {"physMin": 92, "physMax": 170, "aps": 1.15, "critChance": 5.5}, None),
    ])

    # Maces 1H (1H martial) — preserving expert_mace_1h exact stats
    bases.extend([
        base_item("wooden_club", "Wooden Club", "Garrote de Madera", "mace_1h", "weapon", 1, 14, 0, 0, "1h", True, 2, {"physMin": 8, "physMax": 15, "aps": 1.2, "critChance": 5.0}, None),
        base_item("smithing_hammer", "Smithing Hammer", "Martillo de Herrero", "mace_1h", "weapon", 12, 30, 0, 0, "1h", True, 2, {"physMin": 16, "physMax": 30, "aps": 1.2, "critChance": 5.0}, None),
        base_item("war_pick", "War Pick", "Pico de Guerra", "mace_1h", "weapon", 26, 56, 0, 0, "1h", True, 2, {"physMin": 26, "physMax": 50, "aps": 1.25, "critChance": 5.0}, None),
        base_item("brigand_mace", "Brigand Mace", "Maza de Bandido", "mace_1h", "weapon", 42, 86, 0, 0, "1h", True, 2, {"physMin": 36, "physMax": 70, "aps": 1.25, "critChance": 5.0}, None),
        base_item("advanced_brigand_mace", "Advanced Brigand Mace", "Maza de Bandido Avanzada", "mace_1h", "weapon", 58, 118, 0, 0, "1h", True, 2, {"physMin": 46, "physMax": 90, "aps": 1.25, "critChance": 5.0}, None),
        base_item("expert_mace_1h", "Expert Brigand Mace", "Maza de Bandido Experta", "mace_1h", "weapon", 75, 145, 0, 0, "1h", True, 2, {"physMin": 58, "physMax": 112, "aps": 1.25, "critChance": 5.0}, None),
    ])

    # Maces 2H (2H martial) — preserving expert_mace_2h exact stats
    bases.extend([
        base_item("felled_greatclub", "Felled Greatclub", "Gran Garrote Talado", "mace_2h", "weapon", 1, 18, 0, 0, "2h", True, 2, {"physMin": 14, "physMax": 26, "aps": 1.0, "critChance": 5.0}, None),
        base_item("oak_greathammer", "Oak Greathammer", "Gran Martillo de Roble", "mace_2h", "weapon", 16, 46, 0, 0, "2h", True, 2, {"physMin": 28, "physMax": 54, "aps": 1.0, "critChance": 5.0}, None),
        base_item("temple_maul", "Temple Maul", "Mazo del Templo", "mace_2h", "weapon", 33, 86, 0, 0, "2h", True, 2, {"physMin": 46, "physMax": 88, "aps": 1.05, "critChance": 5.0}, None),
        base_item("advanced_greathammer", "Advanced Cultist Greathammer", "Gran Martillo Cultista Avanzado", "mace_2h", "weapon", 55, 142, 0, 0, "2h", True, 2, {"physMin": 72, "physMax": 136, "aps": 1.05, "critChance": 5.0}, None),
        base_item("expert_mace_2h", "Expert Cultist Greathammer", "Gran Martillo Cultista Experto", "mace_2h", "weapon", 77, 198, 0, 0, "2h", True, 3, {"physMin": 96, "physMax": 182, "aps": 1.05, "critChance": 5.0}, None),
    ])

    # Spears (1H martial) — preserving expert_spear exact stats
    bases.extend([
        base_item("hardwood_spear", "Hardwood Spear", "Lanza de Madera Dura", "spear", "weapon", 1, 6, 12, 0, "1h", True, 2, {"physMin": 6, "physMax": 13, "aps": 1.4, "critChance": 7.0}, None),
        base_item("hunting_spear", "Hunting Spear", "Lanza de Caza", "spear", "weapon", 14, 14, 28, 0, "1h", True, 2, {"physMin": 12, "physMax": 28, "aps": 1.4, "critChance": 7.2}, None),
        base_item("barbed_spear", "Barbed Spear", "Lanza de Púas", "spear", "weapon", 30, 22, 54, 0, "1h", True, 2, {"physMin": 20, "physMax": 46, "aps": 1.45, "critChance": 7.5}, None),
        base_item("advanced_winged_spear", "Advanced Winged Spear", "Lanza Alada Avanzada", "spear", "weapon", 52, 34, 92, 0, "1h", True, 2, {"physMin": 32, "physMax": 72, "aps": 1.45, "critChance": 7.8}, None),
        base_item("expert_spear", "Expert Winged Spear", "Lanza Alada Experta", "spear", "weapon", 75, 45, 132, 0, "1h", True, 2, {"physMin": 44, "physMax": 98, "aps": 1.45, "critChance": 8.0}, None),
    ])

    # Flails (1H martial, maxRuneSockets 2)
    bases.extend([
        base_item("wooden_flail", "Wooden Flail", "Mangual de Madera", "flail", "weapon", 1, 10, 0, 8, "1h", True, 2, {"physMin": 6, "physMax": 14, "aps": 1.3, "critChance": 7.5}, None),
        base_item("chain_flail", "Chain Flail", "Mangual de Cadenas", "flail", "weapon", 16, 24, 0, 18, "1h", True, 2, {"physMin": 14, "physMax": 30, "aps": 1.3, "critChance": 8.0}, None),
        base_item("censer_flail", "Censer Flail", "Mangual Incensario", "flail", "weapon", 33, 44, 0, 34, "1h", True, 2, {"physMin": 24, "physMax": 52, "aps": 1.35, "critChance": 8.5}, None),
        base_item("advanced_holy_flail", "Advanced Holy Flail", "Mangual Sagrado Avanzado", "flail", "weapon", 54, 68, 0, 52, "1h", True, 2, {"physMin": 36, "physMax": 76, "aps": 1.35, "critChance": 9.0}, None),
        base_item("expert_flail", "Expert Sanctified Flail", "Mangual Santificado Experto", "flail", "weapon", 75, 92, 0, 72, "1h", True, 2, {"physMin": 48, "physMax": 100, "aps": 1.35, "critChance": 9.5}, None),
    ])

    # Quarterstaves (2H martial) — preserving expert_quarterstaff exact stats
    bases.extend([
        base_item("wrapped_quarterstaff", "Wrapped Quarterstaff", "Bastón Vendado", "quarterstaff", "weapon", 1, 0, 10, 10, "2h", True, 2, {"physMin": 8, "physMax": 15, "aps": 1.35, "critChance": 10.0}, None),
        base_item("long_quarterstaff", "Long Quarterstaff", "Bastón Largo", "quarterstaff", "weapon", 14, 0, 22, 22, "2h", True, 2, {"physMin": 16, "physMax": 30, "aps": 1.35, "critChance": 10.5}, None),
        base_item("crescent_quarterstaff", "Crescent Quarterstaff", "Bastón Creciente", "quarterstaff", "weapon", 30, 0, 42, 42, "2h", True, 2, {"physMin": 28, "physMax": 54, "aps": 1.4, "critChance": 11.0}, None),
        base_item("advanced_gothic_quarterstaff", "Advanced Gothic Quarterstaff", "Bastón Gótico Avanzado", "quarterstaff", "weapon", 52, 0, 68, 68, "2h", True, 2, {"physMin": 44, "physMax": 84, "aps": 1.4, "critChance": 11.2}, None),
        base_item("expert_quarterstaff", "Expert Gothic Quarterstaff", "Bastón Gótico Experto", "quarterstaff", "weapon", 75, 0, 96, 96, "2h", True, 2, {"physMin": 62, "physMax": 118, "aps": 1.4, "critChance": 11.5}, None),
    ])

    # Bows (2H martial) — preserving expert_dualstring_bow exact stats
    bases.extend([
        base_item("crude_bow", "Crude Bow", "Arco Tosco", "bow", "weapon", 1, 0, 14, 0, "2h", True, 2, {"physMin": 6, "physMax": 13, "aps": 1.25, "critChance": 5.0}, None),
        base_item("shortbow", "Shortbow", "Arco Corto", "bow", "weapon", 12, 0, 28, 0, "2h", True, 2, {"physMin": 12, "physMax": 24, "aps": 1.25, "critChance": 5.5}, None),
        base_item("dualstring_bow", "Dualstring Bow", "Arco Doble Cuerda", "bow", "weapon", 28, 0, 62, 0, "2h", True, 2, {"physMin": 20, "physMax": 42, "aps": 1.15, "critChance": 6.0}, None, {"statId": "extra_arrow", "val": 1, "textEs": "Dispara 1 flecha adicional", "textEn": "Bow Attacks fire an additional Arrow"}),
        base_item("advanced_dualstring_bow", "Advanced Dualstring Bow", "Arco Doble Cuerda Avanzado", "bow", "weapon", 52, 0, 118, 0, "2h", True, 2, {"physMin": 36, "physMax": 74, "aps": 1.2, "critChance": 6.2}, None, {"statId": "extra_arrow", "val": 1, "textEs": "Dispara 1 flecha adicional", "textEn": "Bow Attacks fire an additional Arrow"}),
        base_item("expert_dualstring_bow", "Expert Dualstring Bow", "Arco Doble Cuerda Experto", "bow", "weapon", 78, 0, 174, 0, "2h", True, 2, {"physMin": 52, "physMax": 106, "aps": 1.2, "critChance": 6.5}, None, {"statId": "extra_arrow", "val": 1, "textEs": "Dispara 1 flecha adicional", "textEn": "Bow Attacks fire an additional Arrow"}),
    ])

    # Crossbows (2H martial) — preserving expert_crossbow exact stats
    bases.extend([
        base_item("makeshift_crossbow", "Makeshift Crossbow", "Ballesta Improvisada", "crossbow", "weapon", 1, 8, 8, 0, "2h", True, 2, {"physMin": 8, "physMax": 16, "aps": 1.3, "critChance": 5.0}, None),
        base_item("sturdy_crossbow", "Sturdy Crossbow", "Ballesta Robusta", "crossbow", "weapon", 14, 18, 18, 0, "2h", True, 2, {"physMin": 16, "physMax": 32, "aps": 1.3, "critChance": 5.0}, None),
        base_item("varnish_crossbow", "Varnished Crossbow", "Ballesta Barnizada", "crossbow", "weapon", 30, 36, 36, 0, "2h", True, 2, {"physMin": 28, "physMax": 54, "aps": 1.35, "critChance": 5.2}, None),
        base_item("advanced_crossbow", "Advanced Bombard Crossbow", "Ballesta de Bombardeo Avanzada", "crossbow", "weapon", 52, 62, 62, 0, "2h", True, 2, {"physMin": 44, "physMax": 86, "aps": 1.35, "critChance": 5.5}, None),
        base_item("expert_crossbow", "Expert Bombard Crossbow", "Ballesta de Bombardeo Experta", "crossbow", "weapon", 76, 86, 86, 0, "2h", True, 2, {"physMin": 64, "physMax": 124, "aps": 1.35, "critChance": 5.5}, None),
    ])

    # Talismans (2H martial, maxRuneSockets 2)
    bases.extend([
        base_item("crude_talisman", "Crude Talisman", "Talismán de Guerra Tosco", "talisman", "weapon", 1, 10, 0, 10, "2h", True, 2, {"physMin": 10, "physMax": 20, "aps": 1.15, "critChance": 6.5}, None),
        base_item("bone_talisman", "Bone Talisman", "Talismán de Hueso", "talisman", "weapon", 18, 28, 0, 28, "2h", True, 2, {"physMin": 22, "physMax": 42, "aps": 1.15, "critChance": 7.0}, None),
        base_item("fanged_talisman", "Fanged Talisman", "Talismán con Colmillos", "talisman", "weapon", 38, 52, 0, 52, "2h", True, 2, {"physMin": 38, "physMax": 74, "aps": 1.2, "critChance": 7.5}, None),
        base_item("advanced_talisman", "Advanced Primal Talisman", "Talismán Primigenio Avanzado", "talisman", "weapon", 58, 78, 0, 78, "2h", True, 2, {"physMin": 56, "physMax": 108, "aps": 1.2, "critChance": 8.0}, None),
        base_item("expert_talisman", "Expert Apex Talisman", "Talismán Ápice Experto", "talisman", "weapon", 76, 102, 0, 102, "2h", True, 2, {"physMin": 74, "physMax": 144, "aps": 1.2, "critChance": 8.5}, None),
    ])

    # Wands (1H caster) — preserving attuned_wand exact stats
    bases.extend([
        base_item("withered_wand", "Withered Wand", "Varita Marchita", "wand", "weapon", 1, 0, 0, 14, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.3, "critChance": 8.0}, None),
        base_item("bone_wand", "Bone Wand", "Varita de Hueso", "wand", "weapon", 14, 0, 0, 36, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.3, "critChance": 8.0}, None),
        base_item("volatile_wand", "Volatile Wand", "Varita Volátil", "wand", "weapon", 30, 0, 0, 70, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.3, "critChance": 8.5}, None),
        base_item("galvanic_wand", "Galvanic Wand", "Varita Galvánica", "wand", "weapon", 48, 0, 0, 112, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.3, "critChance": 8.5}, None),
        base_item("attuned_wand", "Siphoning Wand", "Varita Sifón", "wand", "weapon", 65, 0, 0, 148, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.3, "critChance": 8.0}, None),
        base_item("dueling_wand", "Dueling Wand", "Varita de Duelo", "wand", "weapon", 76, 0, 0, 168, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.35, "critChance": 9.0}, None),
    ])

    # Staves (2H caster) — preserving chiming_staff exact stats
    bases.extend([
        base_item("ashen_staff", "Ashen Staff", "Báculo de Ceniza", "staff", "weapon", 1, 0, 0, 16, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 8.0}, None),
        base_item("gelid_staff", "Gelid Staff", "Báculo Gélido", "staff", "weapon", 16, 0, 0, 44, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 8.0}, None),
        base_item("voltaic_staff", "Voltaic Staff", "Báculo Voltaico", "staff", "weapon", 33, 0, 0, 82, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 8.5}, None),
        base_item("reaping_staff", "Reaping Staff", "Báculo Segador", "staff", "weapon", 50, 0, 0, 128, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 8.5}, None),
        base_item("chiming_staff", "Chiming Staff", "Báculo Resonante", "staff", "weapon", 65, 0, 0, 165, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 8.0}, None),
        base_item("pyrophyte_staff", "Pyrophyte Staff", "Báculo Pirofita", "staff", "weapon", 76, 0, 0, 186, "2h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 9.0}, None),
    ])

    # Sceptres (1H caster, +100 Spirit from Lv 1!) — preserving rattling_sceptre exact stats
    bases.extend([
        base_item("campaign_sceptre", "Rattling Sceptre (Novice)", "Cetro Repicante (Novato)", "sceptre", "weapon", 1, 6, 0, 12, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
        base_item("ochre_sceptre", "Ochre Sceptre", "Cetro Ocre", "sceptre", "weapon", 14, 14, 0, 28, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
        base_item("shrine_sceptre", "Shrine Sceptre", "Cetro de Santuario", "sceptre", "weapon", 30, 22, 0, 56, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
        base_item("omen_sceptre", "Omen Sceptre", "Cetro de Presagio", "sceptre", "weapon", 45, 32, 0, 82, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
        base_item("rattling_sceptre", "Rattling Sceptre", "Cetro Repicante", "sceptre", "weapon", 60, 40, 0, 110, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
        base_item("stoic_sceptre", "Stoic Sceptre", "Cetro Estoico", "sceptre", "weapon", 75, 48, 0, 136, "1h", False, 0, {"physMin": 1, "physMax": 1, "aps": 1.2, "critChance": 5.0}, {"spirit": 100}, {"statId": "imp_spirit", "val": 100, "textEs": "+100 Espíritu", "textEn": "Grants 100 Spirit"}),
    ])

    # --- OFFHAND (Lv 1-76) ---
    # Shields: STR Tower, STR/DEX Targe, STR/INT Crest — preserving expert_shield exact stats
    bases.extend([
        base_item("splintered_tower_shield", "Splintered Tower Shield", "Escudo Torre Astillado", "shield", "offhand", 1, 12, 0, 0, "offhand", False, 2, None, {"armour": 24, "evasion": 0, "es": 0, "block": 24}),
        base_item("barricade_tower_shield", "Barricade Tower Shield", "Escudo Torre de Barricada", "shield", "offhand", 22, 48, 0, 0, "offhand", False, 2, None, {"armour": 115, "evasion": 0, "es": 0, "block": 25}),
        base_item("rampart_tower_shield", "Rampart Tower Shield", "Escudo Torre de Muralla", "shield", "offhand", 45, 92, 0, 0, "offhand", False, 2, None, {"armour": 225, "evasion": 0, "es": 0, "block": 26}),
        base_item("expert_shield", "Expert Tower Shield", "Escudo Torre Experto", "shield", "offhand", 75, 138, 0, 0, "offhand", False, 2, None, {"armour": 360, "evasion": 0, "es": 0, "block": 26}),
        # STR/DEX Targe
        base_item("hardwood_targe", "Hardwood Targe", "Targe de Madera Dura", "shield", "offhand", 6, 12, 12, 0, "offhand", False, 2, None, {"armour": 22, "evasion": 20, "es": 0, "block": 24}),
        base_item("crescent_targe", "Crescent Targe", "Targe Creciente", "shield", "offhand", 30, 36, 36, 0, "offhand", False, 2, None, {"armour": 88, "evasion": 82, "es": 0, "block": 25}),
        base_item("expert_targe", "Expert Pelage Targe", "Targe de Pelaje Experto", "shield", "offhand", 72, 76, 76, 0, "offhand", False, 2, None, {"armour": 210, "evasion": 195, "es": 0, "block": 26}),
        # STR/INT Crest Shield
        base_item("blazon_crest_shield", "Blazon Crest Shield", "Escudo Blasón", "shield", "offhand", 8, 14, 0, 14, "offhand", False, 2, None, {"armour": 26, "evasion": 0, "es": 14, "block": 24}),
        base_item("sigil_crest_shield", "Sigil Crest Shield", "Escudo de Sigilo", "shield", "offhand", 34, 38, 0, 38, "offhand", False, 2, None, {"armour": 96, "evasion": 0, "es": 46, "block": 25}),
        base_item("expert_crest_shield", "Expert Omen Crest Shield", "Escudo de Presagio Experto", "shield", "offhand", 74, 78, 0, 78, "offhand", False, 2, None, {"armour": 215, "evasion": 0, "es": 98, "block": 26}),
    ])

    # Bucklers (DEX) — preserving expert_buckler exact stats
    bases.extend([
        base_item("leather_buckler", "Leather Buckler", "Broquel de Cuero", "buckler", "offhand", 1, 0, 12, 0, "offhand", False, 2, None, {"armour": 0, "evasion": 20, "es": 0, "block": 20}),
        base_item("wooden_buckler", "Wooden Buckler", "Broquel de Madera", "buckler", "offhand", 20, 0, 44, 0, "offhand", False, 2, None, {"armour": 0, "evasion": 85, "es": 0, "block": 21}),
        base_item("ridgeline_buckler", "Ridged Buckler", "Broquel Acanalado", "buckler", "offhand", 45, 0, 88, 0, "offhand", False, 2, None, {"armour": 0, "evasion": 180, "es": 0, "block": 22}),
        base_item("expert_buckler", "Expert Ornate Buckler", "Broquel Ornamentado Experto", "buckler", "offhand", 75, 0, 132, 0, "offhand", False, 2, None, {"armour": 0, "evasion": 290, "es": 0, "block": 22}),
    ])

    # Focuses (INT) — preserving expert_focus exact stats
    bases.extend([
        base_item("twig_focus", "Twig Focus", "Foco de Ramas", "focus", "offhand", 1, 0, 0, 14, "offhand", False, 0, None, {"armour": 0, "evasion": 0, "es": 14, "block": 0}),
        base_item("woven_focus", "Woven Focus", "Foco Tejido", "focus", "offhand", 20, 0, 0, 48, "offhand", False, 0, None, {"armour": 0, "evasion": 0, "es": 38, "block": 0}),
        base_item("antler_focus", "Antler Focus", "Foco de Astas", "focus", "offhand", 45, 0, 0, 96, "offhand", False, 0, None, {"armour": 0, "evasion": 0, "es": 72, "block": 0}),
        base_item("expert_focus", "Expert Crystal Focus", "Foco de Cristal Experto", "focus", "offhand", 75, 0, 0, 148, "offhand", False, 0, None, {"armour": 0, "evasion": 0, "es": 115, "block": 0}),
    ])

    # Quivers (DEX) — preserving primed_quiver exact stats
    bases.extend([
        base_item("broadhead_quiver", "Broadhead Quiver", "Carcaj de Punta Ancha", "quiver", "offhand", 1, 0, 0, 0, "offhand", False, 0, None, None, {"statId": "flat_phys_to_attacks", "val": [2, 4], "textEs": "Añade 2–4 Daño Físico a Ataques", "textEn": "Adds 2 to 4 Physical Damage to Attacks"}),
        base_item("fire_quiver", "Fire Quiver", "Carcaj Ígneo", "quiver", "offhand", 12, 0, 0, 0, "offhand", False, 0, None, None, {"statId": "wed_pct", "val": 10, "textEs": "+10% Daño Elemental con Ataques", "textEn": "10% increased Elemental Damage with Attacks"}),
        base_item("penetrating_quiver", "Penetrating Quiver", "Carcaj Penetrante", "quiver", "offhand", 24, 0, 0, 0, "offhand", False, 0, None, None, {"statId": "pierce_count", "val": 1, "textEs": "Los proyectiles perforan 1 objetivo", "textEn": "Arrows Pierce an additional Target"}),
        base_item("visceral_quiver", "Visceral Quiver", "Carcaj Visceral", "quiver", "offhand", 40, 0, 0, 0, "offhand", False, 0, None, None, {"statId": "crit_dmg_bonus", "val": 20, "textEs": "+20% Bono de Daño Crítico", "textEn": "+20% to Critical Damage Bonus"}),
        base_item("primed_quiver", "Primed Quiver", "Carcaj Preparado", "quiver", "offhand", 64, 0, 0, 0, "offhand", False, 0, None, None, {"statId": "atk_spd", "val": 10, "textEs": "+10% Velocidad de Ataque", "textEn": "10% increased Attack Speed"}),
    ])

    # --- ARMOUR (30 per slot = 120 + sacramental_robes) ---
    bases.extend(build_armour_bases())

    # --- JEWELLERY ---
    # Amulets (all 10 PoE 2 bases) — preserving solar_amulet, stellar_amulet, jade_amulet
    bases.extend([
        base_item("crimson_amulet", "Crimson Amulet", "Amuleto Carmesí", "amulet", "amulet", 1, 0, 0, 0, None, False, 0, None, None, {"statId": "life_regen", "val": 4, "textEs": "Regenera 4 Vida/s", "textEn": "Regenerate 4 Life per second"}),
        base_item("azure_amulet", "Azure Amulet", "Amuleto Azur", "amulet", "amulet", 1, 0, 0, 0, None, False, 0, None, None, {"statId": "mana_regen_pct", "val": 25, "textEs": "+25% Regeneración de Maná", "textEn": "25% increased Mana Regeneration Rate"}),
        base_item("amber_amulet", "Amber Amulet", "Amuleto de Ámbar", "amulet", "amulet", 8, 0, 0, 0, None, False, 0, None, None, {"statId": "str", "val": 15, "textEs": "+15 Fuerza", "textEn": "+15 to Strength"}),
        base_item("jade_amulet", "Jade Amulet", "Amuleto de Jade", "amulet", "amulet", 8, 0, 0, 0, None, False, 0, None, None, {"statId": "dex", "val": 15, "textEs": "+15 Destreza", "textEn": "+15 to Dexterity"}),
        base_item("lapis_amulet", "Lapis Amulet", "Amuleto de Lapislázuli", "amulet", "amulet", 8, 0, 0, 0, None, False, 0, None, None, {"statId": "int", "val": 15, "textEs": "+15 Inteligencia", "textEn": "+15 to Intelligence"}),
        base_item("stellar_amulet", "Stellar Amulet", "Amuleto Estelar", "amulet", "amulet", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "all_attr", "val": 7, "textEs": "+7 a todos los Atributos", "textEn": "+7 to all Attributes"}),
        base_item("lunar_amulet", "Lunar Amulet", "Amuleto Lunar", "amulet", "amulet", 14, 0, 0, 0, None, False, 0, None, None, {"statId": "flat_es", "val": 25, "textEs": "+25 Escudo de Energía Máximo", "textEn": "+25 to maximum Energy Shield"}),
        base_item("bloodstone_amulet", "Bloodstone Amulet", "Amuleto de Heliotropo", "amulet", "amulet", 18, 0, 0, 0, None, False, 0, None, None, {"statId": "flat_life", "val": 35, "textEs": "+35 Vida Máxima", "textEn": "+35 to maximum Life"}),
        base_item("gold_amulet", "Gold Amulet", "Amuleto de Oro", "amulet", "amulet", 24, 0, 0, 0, None, False, 0, None, None, {"statId": "rarity_pct", "val": 15, "textEs": "+15% Rareza de Ítems encontrados", "textEn": "15% increased Rarity of Items found"}),
        base_item("solar_amulet", "Solar Amulet", "Amuleto Solar", "amulet", "amulet", 30, 0, 0, 0, None, False, 0, None, {"spirit": 15}, {"statId": "imp_spirit", "val": 15, "textEs": "+15 Espíritu", "textEn": "+15 to Spirit"}),
    ])

    # Rings (all 12 PoE 2 bases) — preserving amethyst_ring, prismatic_ring, ruby_ring, unset_ring
    bases.extend([
        base_item("iron_ring", "Iron Ring", "Anillo de Hierro", "ring", "ring", 1, 0, 0, 0, None, False, 0, None, None, {"statId": "flat_phys_to_attacks", "val": [1, 4], "textEs": "Añade 1–4 Daño Físico a Ataques", "textEn": "Adds 1 to 4 Physical Damage to Attacks"}),
        base_item("lazuli_ring", "Lazuli Ring", "Anillo de Lazuli", "ring", "ring", 1, 0, 0, 0, None, False, 0, None, None, {"statId": "flat_mana", "val": 25, "textEs": "+25 Maná Máximo", "textEn": "+25 to maximum Mana"}),
        base_item("ruby_ring", "Ruby Ring", "Anillo de Rubí", "ring", "ring", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "fire_res", "val": 25, "textEs": "+25% Resistencia al Fuego", "textEn": "+25% to Fire Resistance"}),
        base_item("sapphire_ring", "Sapphire Ring", "Anillo de Zafiro", "ring", "ring", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "cold_res", "val": 25, "textEs": "+25% Resistencia al Frío", "textEn": "+25% to Cold Resistance"}),
        base_item("topaz_ring", "Topaz Ring", "Anillo de Topacio", "ring", "ring", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "lightning_res", "val": 25, "textEs": "+25% Resistencia al Rayo", "textEn": "+25% to Lightning Resistance"}),
        base_item("amethyst_ring", "Amethyst Ring", "Anillo de Amatista", "ring", "ring", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "chaos_res", "val": 13, "textEs": "+13% Resistencia al Caos", "textEn": "+13% to Chaos Resistance"}),
        base_item("emerald_ring", "Emerald Ring", "Anillo de Esmeralda", "ring", "ring", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "accuracy_flat", "val": 140, "textEs": "+140 Precisión", "textEn": "+140 to Accuracy Rating"}),
        base_item("pearl_ring", "Pearl Ring", "Anillo de Perla", "ring", "ring", 20, 0, 0, 0, None, False, 0, None, None, {"statId": "cast_spd", "val": 8, "textEs": "+8% Velocidad de Casteo", "textEn": "8% increased Cast Speed"}),
        base_item("gold_ring", "Gold Ring", "Anillo de Oro", "ring", "ring", 24, 0, 0, 0, None, False, 0, None, None, {"statId": "rarity_pct", "val": 12, "textEs": "+12% Rareza de Ítems encontrados", "textEn": "12% increased Rarity of Items found"}),
        base_item("prismatic_ring", "Prismatic Ring", "Anillo Prismático", "ring", "ring", 35, 0, 0, 0, None, False, 0, None, None, {"statId": "all_ele_res", "val": 10, "textEs": "+10% a todas las Resistencias Elementales", "textEn": "+10% to all Elemental Resistances"}),
        base_item("breach_ring", "Breach Ring", "Anillo de Brecha", "ring", "ring", 40, 0, 0, 0, None, False, 0, None, None, {"statId": "max_quality", "val": 50, "textEs": "Calidad máxima hasta 50%", "textEn": "Maximum Quality is 50%"}),
        base_item("unset_ring", "Unset Ring", "Anillo Sin Engaste", "ring", "ring", 45, 0, 0, 0, None, False, 0, None, None, {"statId": "extra_skill_slot", "val": 1, "textEs": "+1 Ranura de Habilidad", "textEn": "Grants 1 additional Skill Slot"}),
    ])

    # Belts (all 11 PoE 2 bases) — preserving fine_belt, utility_belt, heavy_belt
    bases.extend([
        base_item("rawhide_belt", "Rawhide Belt", "Cinturón de Cuero Crudo", "belt", "belt", 1, 0, 0, 0, None, False, 0, None, None, {"statId": "life_flask_rec", "val": 25, "textEs": "+25% Recuperación de Frascos de Vida", "textEn": "25% increased Life Flask Recovery"}, baseCharmSlots=1),
        base_item("linen_belt", "Linen Belt", "Cinturón de Lino", "belt", "belt", 4, 0, 0, 0, None, False, 0, None, None, {"statId": "mana_flask_rec", "val": 25, "textEs": "+25% Recuperación de Frascos de Maná", "textEn": "25% increased Mana Flask Recovery"}, baseCharmSlots=1),
        base_item("heavy_belt", "Heavy Belt", "Cinturón Pesado", "belt", "belt", 8, 0, 0, 0, None, False, 0, None, None, {"statId": "str", "val": 25, "textEs": "+25 Fuerza", "textEn": "+25 to Strength"}, baseCharmSlots=1),
        base_item("wide_belt", "Wide Belt", "Cinturón Ancho", "belt", "belt", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "flask_charges_pct", "val": 25, "textEs": "+25% Cargas de Frascos ganadas", "textEn": "25% increased Flask Charges gained"}, baseCharmSlots=1),
        base_item("fine_belt", "Fine Belt", "Cinturón Fino", "belt", "belt", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "flask_rec", "val": 15, "textEs": "+15% Recuperación de Frascos", "textEn": "15% increased Flask Recovery"}, baseCharmSlots=2),
        base_item("long_belt", "Long Belt", "Cinturón Largo", "belt", "belt", 20, 0, 0, 0, None, False, 0, None, None, {"statId": "charm_dur", "val": 20, "textEs": "+20% Duración de Talismanes", "textEn": "20% increased Charm Effect Duration"}, baseCharmSlots=1),
        base_item("plate_belt", "Plate Belt", "Cinturón de Placas", "belt", "belt", 24, 0, 0, 0, None, False, 0, None, None, {"statId": "armour_flat", "val": 120, "textEs": "+120 Armadura", "textEn": "+120 to Armour"}, baseCharmSlots=1),
        base_item("ornate_belt", "Ornate Belt", "Cinturón Ornamentado", "belt", "belt", 30, 0, 0, 0, None, False, 0, None, None, {"statId": "charm_charges", "val": 15, "textEs": "+15% Reducción de Cargas de Talismán", "textEn": "15% reduced Charm Charges used"}, baseCharmSlots=2),
        base_item("mail_belt", "Mail Belt", "Cinturón de Malla", "belt", "belt", 36, 0, 0, 0, None, False, 0, None, None, {"statId": "reduced_flask_charges", "val": 15, "textEs": "15% menos Cargas de Frascos usadas", "textEn": "15% reduced Flask Charges used"}, baseCharmSlots=2),
        base_item("utility_belt", "Utility Belt", "Cinturón Utilitario", "belt", "belt", 45, 0, 0, 0, None, False, 0, None, None, {"statId": "charm_slots", "val": 3, "textEs": "3 Ranuras de Talismán", "textEn": "Has 3 Charm Slots"}, baseCharmSlots=3),
        base_item("double_belt", "Double Belt", "Cinturón Doble", "belt", "belt", 50, 0, 0, 0, None, False, 0, None, None, {"statId": "charm_charges_gained", "val": 25, "textEs": "+25% Cargas de Talismán ganadas", "textEn": "25% increased Charm Charges gained"}, baseCharmSlots=2),
    ])

    # --- FLASKS (all 9 PoE 2 tiers) ---
    flask_tiers = [
        ("lesser", "Lesser", "Menor", 1),
        ("medium", "Medium", "Mediano", 6),
        ("greater", "Greater", "Mayor", 12),
        ("grand", "Grand", "Grande", 18),
        ("giant", "Giant", "Gigante", 24),
        ("colossal", "Colossal", "Colosal", 30),
        ("gargantuan", "Gargantuan", "Gargantuesco", 40),
        ("transcendent", "Transcendent", "Trascendente", 50),
        ("ultimate", "Ultimate", "Definitivo", 60),
    ]
    for key, en, es, lvl in flask_tiers:
        bases.append(base_item(f"{key}_life_flask", f"{en} Life Flask", f"Frasco de Vida {es}", "life_flask", "life_flask", lvl, 0, 0, 0))
    for key, en, es, lvl in flask_tiers:
        bases.append(base_item(f"{key}_mana_flask", f"{en} Mana Flask", f"Frasco de Maná {es}", "mana_flask", "mana_flask", lvl, 0, 0, 0))

    # --- CHARMS (all 12 PoE 2 charms) ---
    bases.extend([
        base_item("staunching_charm", "Staunching Charm", "Talismán de Hemostasia", "charm", "charm", 8, 0, 0, 0, None, False, 0, None, None, {"statId": "bleed_immune", "val": 1, "textEs": "Inmunidad a Sangrado al activar", "textEn": "Grants Bleed Immunity when triggered"}),
        base_item("antidote_charm", "Antidote Charm", "Talismán de Antídoto", "charm", "charm", 10, 0, 0, 0, None, False, 0, None, None, {"statId": "poison_immune", "val": 1, "textEs": "Inmunidad a Veneno al activar", "textEn": "Grants Poison Immunity when triggered"}),
        base_item("thawing_charm", "Thawing Charm", "Talismán de Deshielo", "charm", "charm", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "cold_immune", "val": 1, "textEs": "Inmunidad a Congelación al activar", "textEn": "Grants Freeze Immunity when triggered"}),
        base_item("dousing_charm", "Dousing Charm", "Talismán de Extinción", "charm", "charm", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "ignite_immune", "val": 1, "textEs": "Inmunidad a Ignición al activar", "textEn": "Grants Ignite Immunity when triggered"}),
        base_item("grounding_charm", "Grounding Charm", "Talismán de Puesta a Tierra", "charm", "charm", 12, 0, 0, 0, None, False, 0, None, None, {"statId": "shock_immune", "val": 1, "textEs": "Inmunidad a Shock al activar", "textEn": "Grants Shock Immunity when triggered"}),
        base_item("stone_charm", "Stone Charm", "Talismán de Piedra", "charm", "charm", 14, 0, 0, 0, None, False, 0, None, None, {"statId": "stun_immune", "val": 1, "textEs": "Inmunidad a Aturdimiento al activar", "textEn": "Grants Stun Immunity when triggered"}),
        base_item("silver_charm", "Silver Charm", "Talismán de Plata", "charm", "charm", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "slow_immune", "val": 1, "textEs": "Inmunidad a Ralentización al activar", "textEn": "Immune to Slows when triggered"}),
        base_item("ruby_charm", "Ruby Charm", "Talismán de Rubí", "charm", "charm", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "fire_res", "val": 25, "textEs": "+25% Res. Fuego al activar", "textEn": "+25% Fire Resistance when triggered"}),
        base_item("sapphire_charm", "Sapphire Charm", "Talismán de Zafiro", "charm", "charm", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "cold_res", "val": 25, "textEs": "+25% Res. Frío al activar", "textEn": "+25% Cold Resistance when triggered"}),
        base_item("topaz_charm", "Topaz Charm", "Talismán de Topacio", "charm", "charm", 16, 0, 0, 0, None, False, 0, None, None, {"statId": "lightning_res", "val": 25, "textEs": "+25% Res. Rayo al activar", "textEn": "+25% Lightning Resistance when triggered"}),
        base_item("amethyst_charm", "Amethyst Charm", "Talismán de Amatista", "charm", "charm", 20, 0, 0, 0, None, False, 0, None, None, {"statId": "chaos_res", "val": 25, "textEs": "+25% Res. Caos al activar", "textEn": "+25% Chaos Resistance when triggered"}),
        base_item("golden_charm", "Golden Charm", "Talismán Dorado", "charm", "charm", 28, 0, 0, 0, None, False, 0, None, None, {"statId": "rarity_pct", "val": 20, "textEs": "+20% Rareza de Ítems al activar", "textEn": "20% increased Rarity of Items found when triggered"}),
    ])

    # --- JEWELS (8 PoE 2 jewel bases) ---
    bases.extend([
        base_item("ruby_jewel", "Ruby", "Rubí", "jewel", "jewel", 1, 0, 0, 0),
        base_item("emerald_jewel", "Emerald", "Esmeralda", "jewel", "jewel", 1, 0, 0, 0),
        base_item("sapphire_jewel", "Sapphire", "Zafiro", "jewel", "jewel", 1, 0, 0, 0),
        base_item("diamond_jewel", "Diamond", "Diamante", "jewel", "jewel", 1, 0, 0, 0),
        base_item("timelost_ruby_jewel", "Time-Lost Ruby", "Rubí Perdido en el Tiempo", "jewel", "jewel", 20, 0, 0, 0),
        base_item("timelost_emerald_jewel", "Time-Lost Emerald", "Esmeralda Perdida en el Tiempo", "jewel", "jewel", 20, 0, 0, 0),
        base_item("timelost_sapphire_jewel", "Time-Lost Sapphire", "Zafiro Perdido en el Tiempo", "jewel", "jewel", 20, 0, 0, 0),
        base_item("timelost_diamond_jewel", "Time-Lost Diamond", "Diamante Perdido en el Tiempo", "jewel", "jewel", 20, 0, 0, 0),
    ])

    # --- UNIQUES (68+ authentic PoE 2 uniques covering EVERY selectable slot category) ---
    uniques = [
        # Daggers (2)
        unique_item("ungils_gauche", "Ungil's Gauche", "Daga de Parada de Ungil", "dagger", "glass_shank", 12, 0, 22, 16, [
            {"statId": "local_flat_phys", "val": [8, 16]}, {"statId": "local_aps_pct", "val": 12}, {"statId": "crit_dmg_bonus", "val": 25},
        ]),
        unique_item("arakaalis_fang", "Arakaali's Fang", "Colmillo de Arakaali", "dagger", "expert_poignard", 65, 0, 102, 68, [
            {"statId": "local_phys_pct", "val": 150}, {"statId": "local_flat_chaos", "val": [25, 50]}, {"statId": "poison_mag", "val": 35},
        ]),
        # Claws (2)
        unique_item("last_resort", "Last Resort", "Último Recurso", "claw", "nailed_fist", 6, 0, 16, 10, [
            {"statId": "local_phys_pct", "val": 80}, {"statId": "local_aps_pct", "val": 20}, {"statId": "str", "val": 10},
        ]),
        unique_item("hand_of_wisdom", "Hand of Wisdom and Action", "Mano de Sabiduría y Acción", "claw", "expert_claw", 68, 0, 108, 68, [
            {"statId": "dex", "val": 30}, {"statId": "int", "val": 30}, {"statId": "atk_spd", "val": 15},
        ]),
        # Swords 1H (2)
        unique_item("redbeak", "Redbeak", "Pico Rojo", "sword_1h", "rusted_sword", 1, 9, 9, 0, [
            {"statId": "local_phys_pct", "val": 60}, {"statId": "atk_dmg_pct", "val": 100}, {"statId": "flat_life", "val": 25},
        ]),
        unique_item("the_tempestuous_steel", "The Tempestuous Steel", "El Acero Tempestuoso", "sword_1h", "war_sword", 32, 42, 34, 0, [
            {"statId": "local_phys_pct", "val": 110}, {"statId": "wed_pct", "val": 40}, {"statId": "local_aps_pct", "val": 15},
        ]),
        # Swords 2H (2)
        unique_item("shivering_blade", "Shivering Blade", "Hoja Tiritante", "sword_2h", "bastard_sword", 18, 36, 24, 0, [
            {"statId": "local_phys_pct", "val": 90}, {"statId": "local_flat_cold", "val": [20, 36]}, {"statId": "cold_res", "val": 25},
        ]),
        unique_item("starforge", "Starforge", "Forjaestelar", "sword_2h", "expert_greatsword", 74, 128, 86, 0, [
            {"statId": "local_phys_pct", "val": 180}, {"statId": "flat_life", "val": 100}, {"statId": "local_aps_pct", "val": 10},
        ]),
        # Axes 1H (2)
        unique_item("limpsplit", "Limpsplit", "Hendedora", "axe_1h", "rusted_hatchet", 8, 22, 0, 0, [
            {"statId": "local_phys_pct", "val": 85}, {"statId": "str", "val": 18}, {"statId": "fire_res", "val": 15},
        ]),
        unique_item("jack_the_axe", "Jack, the Axe", "Jack, el Hacha", "axe_1h", "expert_axe_1h", 64, 108, 42, 0, [
            {"statId": "local_phys_pct", "val": 140}, {"statId": "local_aps_pct", "val": 16}, {"statId": "flat_life", "val": 45},
        ]),
        # Axes 2H (2)
        unique_item("limbsplit_2h", "Limbsplit", "Parteextremidades", "axe_2h", "stone_axe", 13, 38, 0, 0, [
            {"statId": "local_phys_pct", "val": 110}, {"statId": "str", "val": 25}, {"statId": "plus_melee_lvl", "val": 1},
        ]),
        unique_item("wideswing", "Wideswing", "Tajo Amplio", "axe_2h", "expert_axe_2h", 60, 125, 42, 0, [
            {"statId": "local_phys_pct", "val": 150}, {"statId": "local_flat_phys", "val": [25, 48]}, {"statId": "str", "val": 30},
        ]),
        # Maces 1H (2)
        unique_item("gorebreaker", "Gorebreaker", "Rompesangre", "mace_1h", "wooden_club", 1, 14, 0, 0, [
            {"statId": "local_phys_pct", "val": 120}, {"statId": "local_aps_pct", "val": -10}, {"statId": "str", "val": 15},
        ]),
        unique_item("frostbreath", "Frostbreath", "Aliento de Escarcha", "mace_1h", "expert_mace_1h", 54, 102, 0, 0, [
            {"statId": "local_flat_cold", "val": [30, 58]}, {"statId": "local_aps_pct", "val": 14}, {"statId": "cold_res", "val": 30},
        ]),
        # Maces 2H (2)
        unique_item("hoor_greathammer", "Hrimnor's Hymn", "Himno de Hrimnor", "mace_2h", "oak_greathammer", 16, 46, 0, 0, [
            {"statId": "local_phys_pct", "val": 140}, {"statId": "str", "val": 25}, {"statId": "cold_res", "val": 25},
        ]),
        unique_item("chobers_chaber", "Chober Chaber", "Chober Chaber", "mace_2h", "expert_mace_2h", 58, 140, 0, 0, [
            {"statId": "local_phys_pct", "val": 155}, {"statId": "flat_spirit", "val": 40}, {"statId": "plus_melee_lvl", "val": 2},
        ]),
        # Spears (2)
        unique_item("skysliver", "Skysliver", "Astilla Celeste", "spear", "hardwood_spear", 8, 12, 22, 0, [
            {"statId": "local_flat_lightning", "val": [1, 38]}, {"statId": "local_aps_pct", "val": 18}, {"statId": "lightning_res", "val": 18},
        ]),
        unique_item("tangletongue", "Tangletongue", "Lengua Enredada", "spear", "expert_spear", 62, 38, 105, 0, [
            {"statId": "local_crit_chance", "val": 4.0}, {"statId": "local_phys_pct", "val": 120}, {"statId": "crit_dmg_bonus", "val": 35},
        ]),
        # Flails (2)
        unique_item("the_everlasting_censer", "The Brass Censer", "El Incensario de Bronce", "flail", "wooden_flail", 12, 20, 0, 16, [
            {"statId": "local_flat_fire", "val": [10, 22]}, {"statId": "fire_res", "val": 22}, {"statId": "flat_life", "val": 35},
        ]),
        unique_item("sanctified_toll", "Sanctified Toll", "Tañido Santificado", "flail", "expert_flail", 66, 82, 0, 66, [
            {"statId": "local_phys_pct", "val": 135}, {"statId": "local_flat_fire", "val": [28, 52]}, {"statId": "flat_spirit", "val": 30},
        ]),
        # Quarterstaves (2)
        unique_item("pillar_caged_god", "Pillar of the Caged God", "Pilar del Dios Enjaulado", "quarterstaff", "wrapped_quarterstaff", 12, 0, 18, 18, [
            {"statId": "all_attr", "val": 25}, {"statId": "atk_dmg_pct", "val": 35}, {"statId": "atk_spd", "val": 10},
        ]),
        unique_item("matsya", "Matsya", "Matsya", "quarterstaff", "expert_quarterstaff", 56, 0, 74, 74, [
            {"statId": "local_flat_cold", "val": [28, 52]}, {"statId": "local_flat_lightning", "val": [6, 84]}, {"statId": "local_aps_pct", "val": 18},
        ]),
        # Bows (2)
        unique_item("quill_rain", "Quill Rain", "Lluvia de Plumas", "bow", "shortbow", 1, 0, 18, 0, [
            {"statId": "local_aps_pct", "val": 60}, {"statId": "dex", "val": 20}, {"statId": "plus_proj_lvl", "val": 1},
        ]),
        unique_item("widowhail", "Widowhail", "Granizo de Viuda", "bow", "expert_dualstring_bow", 52, 0, 118, 0, [
            {"statId": "wed_pct", "val": 100}, {"statId": "local_aps_pct", "val": 15}, {"statId": "dex", "val": 30},
        ]),
        # Crossbows (2)
        unique_item("mist_whisper", "Mist Whisper", "Susurro de Niebla", "crossbow", "makeshift_crossbow", 10, 16, 16, 0, [
            {"statId": "local_flat_cold", "val": [12, 24]}, {"statId": "local_aps_pct", "val": 18}, {"statId": "cold_res", "val": 20},
        ]),
        unique_item("rampart_raptor", "Rampart Raptor", "Raptor de la Muralla", "crossbow", "expert_crossbow", 62, 72, 72, 0, [
            {"statId": "local_phys_pct", "val": 140}, {"statId": "local_aps_pct", "val": 22}, {"statId": "atk_dmg_pct", "val": 30},
        ]),
        # Talismans (2)
        unique_item("ursine_totem", "Ursine War-Talisman", "Talismán de Guerra Ursino", "talisman", "crude_talisman", 14, 24, 0, 24, [
            {"statId": "local_phys_pct", "val": 95}, {"statId": "flat_life", "val": 45}, {"statId": "str", "val": 20},
        ]),
        unique_item("primal_apex", "Apex of the Hunt", "Ápice de la Cacería", "talisman", "expert_talisman", 68, 92, 0, 92, [
            {"statId": "local_phys_pct", "val": 160}, {"statId": "extra_chaos_pct", "val": 25}, {"statId": "all_attr", "val": 20},
        ]),
        # Wands (2)
        unique_item("lifesprig", "Lifesprig", "Brote de Vida", "wand", "withered_wand", 1, 0, 0, 14, [
            {"statId": "plus_spell_lvl", "val": 2}, {"statId": "cast_spd", "val": 10}, {"statId": "flat_life", "val": 25},
        ]),
        unique_item("sanguine_diviner", "Sanguine Diviner", "Adivino Sanguíneo", "wand", "attuned_wand", 55, 0, 0, 128, [
            {"statId": "spell_dmg_pct", "val": 85}, {"statId": "plus_chaos_lvl", "val": 2}, {"statId": "cast_spd", "val": 18},
        ]),
        # Staves (2)
        unique_item("searing_touch", "The Searing Touch", "El Toque Abrasador", "staff", "ashen_staff", 14, 0, 0, 38, [
            {"statId": "spell_dmg_pct", "val": 60}, {"statId": "cast_spd", "val": 14}, {"statId": "fire_res", "val": 25},
        ]),
        unique_item("whispering_ice", "The Whispering Ice", "El Hielo Susurrante", "staff", "chiming_staff", 62, 0, 0, 152, [
            {"statId": "int", "val": 50}, {"statId": "spell_dmg_pct", "val": 90}, {"statId": "plus_spell_lvl", "val": 3},
        ]),
        # Sceptres (2)
        unique_item("font_of_power", "Font of Power", "Fuente de Poder", "sceptre", "campaign_sceptre", 18, 18, 0, 36, [
            {"statId": "flat_spirit", "val": 40}, {"statId": "flat_mana", "val": 65}, {"statId": "all_ele_res", "val": 12},
        ]),
        unique_item("sacred_flame", "Sacred Flame", "Llama Sagrada", "sceptre", "rattling_sceptre", 68, 42, 0, 118, [
            {"statId": "flat_spirit", "val": 65}, {"statId": "plus_minion_lvl", "val": 3}, {"statId": "all_ele_res", "val": 15},
        ]),
        # Shields (2)
        unique_item("wulfsbane", "Wulfsbane", "Matabestias", "shield", "splintered_tower_shield", 10, 22, 0, 0, [
            {"statId": "flat_life", "val": 45}, {"statId": "str", "val": 20}, {"statId": "local_def_pct", "val": 80},
        ]),
        unique_item("the_surrender", "The Surrender", "La Rendición", "shield", "expert_shield", 65, 128, 0, 0, [
            {"statId": "local_def_pct", "val": 130}, {"statId": "flat_life", "val": 80}, {"statId": "fire_res", "val": 30},
        ]),
        # Bucklers (2)
        unique_item("dionadair", "Dionadair", "Dionadair", "buckler", "leather_buckler", 14, 0, 28, 0, [
            {"statId": "local_def_pct", "val": 75}, {"statId": "dex", "val": 18}, {"statId": "flat_life", "val": 35},
        ]),
        unique_item("svalinn", "Svalinn", "Svalinn", "buckler", "expert_buckler", 62, 0, 108, 0, [
            {"statId": "local_def_pct", "val": 90}, {"statId": "all_ele_res", "val": 14}, {"statId": "flat_life", "val": 60},
        ]),
        # Quivers (2)
        unique_item("blackgleam", "Blackgleam", "Destello Negro", "quiver", "fire_quiver", 12, 0, 0, 0, [
            {"statId": "wed_pct", "val": 35}, {"statId": "atk_spd", "val": 10}, {"statId": "flat_life", "val": 25},
        ]),
        unique_item("asphyxias_wrath", "Asphyxia's Wrath", "Ira de Asfixia", "quiver", "primed_quiver", 52, 0, 0, 0, [
            {"statId": "atk_spd", "val": 15}, {"statId": "crit_dmg_bonus", "val": 30}, {"statId": "cold_res", "val": 25},
        ]),
        # Focuses (2)
        unique_item("threaded_light", "Threaded Light", "Luz Hilada", "focus", "twig_focus", 16, 0, 0, 38, [
            {"statId": "spell_dmg_pct", "val": 50}, {"statId": "flat_spirit", "val": 30}, {"statId": "local_def_pct", "val": 70},
        ]),
        unique_item("carrion_call", "Carrion Call", "Llamado Carroñero", "focus", "expert_focus", 64, 0, 0, 130, [
            {"statId": "local_def_pct", "val": 120}, {"statId": "chaos_dmg_pct", "val": 55}, {"statId": "chaos_res", "val": 25},
        ]),
        # Helmets (3) — preserving alphas_howl
        unique_item("goldrim", "Goldrim", "Borde Dorado", "helmet", "shabby_hood", 1, 0, 0, 0, [
            {"statId": "all_ele_res", "val": 32}, {"statId": "evasion_pct", "val": 20},
        ]),
        unique_item("thrillsteel", "Thrillsteel", "Acero de Éxtasis", "helmet", "soldier_greathelm", 24, 34, 0, 0, [
            {"statId": "local_def_pct", "val": 85}, {"statId": "atk_spd", "val": 12}, {"statId": "move_speed", "val": 10},
        ]),
        unique_item("alphas_howl", "Alpha's Howl", "Aullido del Alfa", "helmet", "expert_hood_ev_es", 56, 0, 84, 0, [
            {"statId": "flat_spirit", "val": 100}, {"statId": "cold_res", "val": 40},
        ]),
        # Body Armours (3) — preserving ghostwrithe
        unique_item("tabula_rasa", "Tabula Rasa", "Tabula Rasa", "body", "tattered_robe", 1, 0, 0, 0, [
            {"statId": "extra_skill_slot", "val": 1},
        ]),
        unique_item("ghostwrithe", "Ghostwrithe", "Sudario Espectral", "body", "expert_body_ev_es", 18, 0, 0, 35, [
            {"statId": "chaos_res", "val": 35},
            {"statId": "life_to_es_pct", "val": 50, "textEs": "50% de Vida Máxima convertida a Escudo de Energía", "textEn": "50% of Maximum Life Converted to Energy Shield"},
        ]),
        unique_item("morior_invictus", "Morior Invictus", "Morior Invictus", "body", "expert_body_str", 68, 130, 0, 0, [
            {"statId": "local_def_pct", "val": 140}, {"statId": "all_ele_res", "val": 20}, {"statId": "all_attr", "val": 25},
        ]),
        # Gloves (3) — preserving plaguefinger, snakebite
        unique_item("lochtonial_caress", "Lochtonial Caress", "Caricia Lochtonial", "gloves", "stocky_mitts", 1, 0, 0, 0, [
            {"statId": "atk_spd", "val": 10}, {"statId": "cast_spd", "val": 10}, {"statId": "flat_life", "val": 25},
        ]),
        unique_item("plaguefinger", "Plaguefinger", "Dedo de Plaga", "gloves", "expert_gloves_ev_es", 48, 0, 45, 45, [
            {"statId": "all_dmg_poison", "val": 1, "textEs": "Todo el daño con golpes contribuye a la Magnitud de Veneno", "textEn": "All Damage from Hits Contributes to Poison Magnitude"},
            {"statId": "atk_spd", "val": 8}, {"statId": "poison_chance", "val": 25}, {"statId": "chaos_res", "val": 23},
        ]),
        unique_item("snakebite", "Snakebite", "Mordedura de Serpiente", "gloves", "expert_gloves_ev_es", 52, 0, 68, 0, [
            {"statId": "extra_poison_stacks", "val": 1, "textEs": "+1 Veneno máximo en objetivos", "textEn": "Targets can be affected by +1 of your Poisons at the same time"},
            {"statId": "atk_spd", "val": 12}, {"statId": "poison_chance", "val": 30},
        ]),
        # Boots (3)
        unique_item("wanderlust", "Wanderlust", "Ansia de Viajar", "boots", "straw_sandals", 1, 0, 0, 0, [
            {"statId": "move_speed", "val": 20}, {"statId": "es_pct", "val": 25},
        ]),
        unique_item("wake_of_destruction", "Wake of Destruction", "Estela de Destrucción", "boots", "iron_greaves", 28, 32, 0, 0, [
            {"statId": "move_speed", "val": 15}, {"statId": "lightning_res", "val": 30}, {"statId": "wed_pct", "val": 30},
        ]),
        unique_item("trampletoe", "Trampletoe", "Pisotón", "boots", "expert_boots_str", 64, 96, 0, 0, [
            {"statId": "move_speed", "val": 25}, {"statId": "flat_life", "val": 75}, {"statId": "fire_res", "val": 30},
        ]),
        # Amulets (3) — preserving astramentis
        unique_item("carnage_heart", "Carnage Heart", "Corazón de Carnicería", "amulet", "crimson_amulet", 16, 0, 0, 0, [
            {"statId": "all_attr", "val": 22}, {"statId": "all_ele_res", "val": 14},
        ]),
        unique_item("astramentis", "Astramentis", "Astramentis", "amulet", "stellar_amulet", 20, 0, 0, 0, [
            {"statId": "all_attr", "val": 95},
        ]),
        unique_item("beacon_of_azis", "Beacon of Azis", "Faro de Azis", "amulet", "solar_amulet", 62, 0, 0, 0, [
            {"statId": "flat_spirit", "val": 40}, {"statId": "flat_mana", "val": 85}, {"statId": "crit_dmg_bonus", "val": 25},
        ]),
        # Rings (3) — preserving mings_heart
        unique_item("blackheart", "Blackheart", "Corazón Negro", "ring", "iron_ring", 1, 0, 0, 0, [
            {"statId": "flat_chaos_to_attacks", "val": [3, 6]}, {"statId": "chaos_res", "val": 12}, {"statId": "flat_life", "val": 20},
        ]),
        unique_item("mings_heart", "Ming's Heart", "Corazón de Ming", "ring", "amethyst_ring", 48, 0, 0, 0, [
            {"statId": "extra_chaos_pct", "val": 35}, {"statId": "max_life_pct", "val": -20}, {"statId": "chaos_res", "val": 25},
        ]),
        unique_item("thiefs_torment", "Thief's Torment", "Tormento del Ladrón", "ring", "emerald_ring", 56, 0, 0, 0, [
            {"statId": "all_ele_res", "val": 16}, {"statId": "atk_spd", "val": 10}, {"statId": "flat_life", "val": 50},
        ]),
        # Belts (3) — preserving ingenuity_belt, headhunter
        unique_item("meginords_girdle", "Meginord's Girdle", "Faja de Meginord", "belt", "heavy_belt", 16, 0, 0, 0, [
            {"statId": "str", "val": 40}, {"statId": "cold_res", "val": 25}, {"statId": "flat_life", "val": 50},
        ], baseCharmSlots=1),
        unique_item("headhunter", "Headhunter", "Cazacabezas", "belt", "heavy_belt", 60, 0, 0, 0, [
            {"statId": "flat_life", "val": 60}, {"statId": "str", "val": 35}, {"statId": "dex", "val": 35},
        ], baseCharmSlots=2),
        unique_item("ingenuity_belt", "Ingenuity", "Ingenio", "belt", "utility_belt", 64, 0, 0, 0, [
            {"statId": "ring_bonus_pct", "val": 50, "textEs": "+50% bonificaciones de Anillos equipados", "textEn": "50% increased bonuses gained from Equipped Rings"},
        ], baseCharmSlots=2),
        # Life Flasks (2)
        unique_item("blood_of_the_karui", "Blood of the Karui", "Sangre de los Karui", "life_flask", "colossal_life_flask", 26, 0, 0, 0, [
            {"statId": "flask_rec", "val": 60}, {"statId": "flat_life", "val": 20},
        ]),
        unique_item("olfroths_resolve", "Olroth's Resolve", "Resolución de Olroth", "life_flask", "ultimate_life_flask", 60, 0, 0, 0, [
            {"statId": "flask_rec", "val": 40}, {"statId": "es_pct", "val": 10},
        ]),
        # Mana Flasks (2)
        unique_item("laviangas_spirit", "Lavianga's Spirit", "Espíritu de Lavianga", "mana_flask", "grand_mana_flask", 18, 0, 0, 0, [
            {"statId": "flask_rec", "val": 50}, {"statId": "flat_mana", "val": 25},
        ]),
        unique_item("melting_maelstrom", "Melting Maelstrom", "Vorágine Fundente", "mana_flask", "ultimate_mana_flask", 60, 0, 0, 0, [
            {"statId": "flask_rec", "val": 80}, {"statId": "chaos_res", "val": 15},
        ]),
        # Charms (2)
        unique_item("ngamahus_chosen", "Ngamahu's Chosen", "Elegido de Ngamahu", "charm", "ruby_charm", 22, 0, 0, 0, [
            {"statId": "charm_dur", "val": 35}, {"statId": "fire_res", "val": 15},
        ]),
        unique_item("rite_of_passage", "Rite of Passage", "Rito de Paso", "charm", "golden_charm", 58, 0, 0, 0, [
            {"statId": "charm_dur", "val": 45}, {"statId": "all_attr", "val": 12},
        ]),
        # Jewels (2)
        unique_item("against_the_darkness", "Against the Darkness", "Contra la Oscuridad", "jewel", "timelost_diamond_jewel", 48, 0, 0, 0, [
            {"statId": "extra_chaos_pct", "val": 8}, {"statId": "all_ele_res", "val": 8},
        ]),
        unique_item("prism_of_belief", "Prism of Belief", "Prisma de Creencia", "jewel", "diamond_jewel", 60, 0, 0, 0, [
            {"statId": "poison_mag", "val": 20}, {"statId": "crit_dmg_bonus", "val": 20},
        ]),
    ]

    # --- RUNES (10 standard Runes) & SOUL CORES (15 Vaal Soul Cores) ---
    runes = [
        # 10 Standard Runes (exact existing stats preserved for iron/storm/glacial/desert)
        rune_entry("iron_rune", "Iron Rune", "Runa de Hierro", "rune", 1, "local_phys_pct", 20, "local_def_pct", 20, "+20% Daño Físico local", "20% increased Physical Damage", "+20% Armadura/Evasión/ES local", "20% increased Armour, Evasion and Energy Shield"),
        rune_entry("desert_rune", "Desert Rune", "Runa del Desierto", "rune", 1, "local_flat_fire", [7, 11], "fire_res", 12, "Añade 7–11 Daño de Fuego", "Adds 7 to 11 Fire Damage", "+12% Res. Fuego", "+12% to Fire Resistance"),
        rune_entry("glacial_rune", "Glacial Rune", "Runa Glacial", "rune", 1, "local_flat_cold", [6, 10], "cold_res", 12, "Añade 6–10 Daño de Frío", "Adds 6 to 10 Cold Damage", "+12% Res. Frío", "+12% to Cold Resistance"),
        rune_entry("storm_rune", "Storm Rune", "Runa de Tormenta", "rune", 1, "local_flat_lightning", [1, 20], "lightning_res", 12, "Añade 1–20 Daño de Rayo", "Adds 1 to 20 Lightning Damage", "+12% Res. Rayo", "+12% to Lightning Resistance"),
        rune_entry("body_rune", "Body Rune", "Runa Corporal", "rune", 12, "life_on_kill", 25, "flat_life", 25, "Recupera 25 Vida al matar", "Gain 25 Life per Enemy Killed", "+25 Vida Máxima", "+25 to maximum Life"),
        rune_entry("mind_rune", "Mind Rune", "Runa Mental", "rune", 12, "mana_on_kill", 25, "flat_mana", 25, "Recupera 25 Maná al matar", "Gain 25 Mana per Enemy Killed", "+25 Maná Máximo", "+25 to maximum Mana"),
        rune_entry("rebirth_rune", "Rebirth Rune", "Runa de Renacimiento", "rune", 20, "life_on_kill", 20, "life_regen_pct", 0.3, "Gana 20 Vida al matar", "Gain 20 Life per Enemy Killed", "Regenera 0.3% Vida/s", "Regenerate 0.3% of Life per second"),
        rune_entry("inspiration_rune", "Inspiration Rune", "Runa de Inspiración", "rune", 20, "mana_on_kill", 15, "mana_regen_pct", 15, "Gana 15 Maná al matar", "Gain 15 Mana per Enemy Killed", "+15% Regeneración de Maná", "15% increased Mana Regeneration Rate"),
        rune_entry("stone_rune", "Stone Rune", "Runa de Piedra", "rune", 24, "stun_buildup", 25, "stun_threshold", 40, "+25% Acumulación de Aturdimiento", "25% increased Stun Buildup", "+40 Umbral de Aturdimiento", "+40 to Stun Threshold"),
        rune_entry("vision_rune", "Vision Rune", "Runa de Visión", "rune", 24, "accuracy_flat", 80, "ailment_threshold", 35, "+80 Precisión", "+80 to Accuracy Rating", "+35 Umbral de Estados Alterados", "+35 to Ailment Threshold"),
        # 15 Vaal Soul Cores (exact existing stats preserved for azcapa/ticaba)
        rune_entry("soul_core_azcapa", "Soul Core of Azcapa", "Núcleo de Alma de Azcapa", "soul_core", 45, "flat_spirit", 15, "flat_spirit", 15, "+15 Espíritu", "+15 to Spirit", "+15 Espíritu", "+15 to Spirit"),
        rune_entry("soul_core_ticaba", "Soul Core of Ticaba", "Núcleo de Alma de Ticaba", "soul_core", 45, "crit_dmg_bonus", 12, "chaos_res", 7, "+12% Bono Daño Crítico", "+12% Critical Damage Bonus", "+7% Res. Caos", "+7% to Chaos Resistance"),
        rune_entry("soul_core_tacati", "Soul Core of Tacati", "Núcleo de Alma de Tacati", "soul_core", 45, "poison_chance", 15, "chaos_res", 11, "+15% Probabilidad de Envenenar", "15% chance to Poison on Hit", "+11% Res. Caos", "+11% to Chaos Resistance"),
        rune_entry("soul_core_citaqualotl", "Soul Core of Citaqualotl", "Núcleo de Alma de Citaqualotl", "soul_core", 45, "wed_pct", 30, "all_ele_res", 5, "+30% Daño Elemental con Ataques", "30% increased Elemental Damage with Attacks", "+5% a todas las Res. Elementales", "+5% to all Elemental Resistances"),
        rune_entry("soul_core_puhuarte", "Soul Core of Puhuarte", "Núcleo de Alma de Puhuarte", "soul_core", 45, "ignite_chance", 30, "max_fire_res", 1, "+30% Probabilidad de Ignición", "30% increased Chance to Ignite", "+1% Res. Fuego Máxima", "+1% to Maximum Fire Resistance"),
        rune_entry("soul_core_tzamoto", "Soul Core of Tzamoto", "Núcleo de Alma de Tzamoto", "soul_core", 45, "freeze_buildup", 20, "max_cold_res", 1, "+20% Acumulación de Congelación", "20% increased Freeze Buildup", "+1% Res. Frío Máxima", "+1% to Maximum Cold Resistance"),
        rune_entry("soul_core_xopec", "Soul Core of Xopec", "Núcleo de Alma de Xopec", "soul_core", 45, "shock_chance", 30, "max_light_res", 1, "+30% Probabilidad de Shock", "30% increased Chance to Shock", "+1% Res. Rayo Máxima", "+1% to Maximum Lightning Resistance"),
        rune_entry("soul_core_zalatl", "Soul Core of Zalatl", "Núcleo de Alma de Zalatl", "soul_core", 45, "reduced_attr_req", 20, "max_mana_pct", 2, "-20% Requisitos de Atributos", "20% reduced Attribute Requirements", "+2% Maná Máximo", "2% increased maximum Mana"),
        rune_entry("soul_core_jiquani", "Soul Core of Jiquani", "Núcleo de Alma de Jiquani", "soul_core", 45, "life_on_kill_pct", 2, "max_life_pct", 2, "Recupera 2% Vida al matar", "Recover 2% of Life on Kill", "+2% Vida Máxima", "2% increased maximum Life"),
        rune_entry("soul_core_opiloti", "Soul Core of Opiloti", "Núcleo de Alma de Opiloti", "soul_core", 45, "bleed_chance", 15, "charm_charges_gained", 10, "+15% Probabilidad de Sangrado", "15% chance to cause Bleeding on Hit", "+10% Cargas de Talismán", "10% increased Charm Charges gained"),
        rune_entry("soul_core_quipolatl", "Soul Core of Quipolatl", "Núcleo de Alma de Quipolatl", "soul_core", 45, "local_aps_pct", 5, "slow_potency_red", 10, "+5% Velocidad de Ataque (Local)", "5% increased Attack Speed", "10% menos potencia de Ralentización", "10% reduced Slowing Potency of Debuffs"),
        rune_entry("soul_core_topotante", "Soul Core of Topotante", "Núcleo de Alma de Topotante", "soul_core", 45, "ele_pen", 15, "ailment_threshold_pct", 15, "Penetra 15% Res. Elementales", "Attacks with this Weapon Penetrate 15% Elemental Resistances", "+15% Umbral de Estados Alterados", "15% increased Elemental Ailment Threshold"),
        rune_entry("soul_core_atmos", "Soul Core of Atmos", "Núcleo de Alma de Atmos", "soul_core", 45, "flat_crit_bonus", 10, "all_ele_res", 4, "+10% Bono Crítico", "+10% Critical Damage Bonus", "+4% a todas las Res. Elementales", "+4% to all Elemental Resistances"),
        rune_entry("soul_core_cholotl", "Soul Core of Cholotl", "Núcleo de Alma de Cholotl", "soul_core", 45, "proj_speed_pct", 20, "move_speed", 3, "+20% Velocidad de Proyectil", "20% increased Projectile Speed", "+3% Velocidad de Movimiento", "3% increased Movement Speed"),
        rune_entry("soul_core_zantipi", "Soul Core of Zantipi", "Núcleo de Alma de Zantipi", "soul_core", 45, "rarity_pct", 15, "rarity_pct", 15, "+15% Rareza de Ítems encontrados", "15% increased Rarity of Items found", "+15% Rareza de Ítems encontrados", "15% increased Rarity of Items found"),
    ]

    weapons_martial = ["dagger", "claw", "sword_1h", "axe_1h", "mace_1h", "spear", "flail", "sword_2h", "axe_2h", "mace_2h", "quarterstaff", "bow", "crossbow", "talisman"]
    weapons_caster = ["wand", "staff", "sceptre", "focus"]
    armours = ["helmet", "body", "gloves", "boots", "shield", "buckler"]
    jewellery = ["amulet", "ring", "belt"]
    all_gear = weapons_martial + weapons_caster + armours + jewellery + ["quiver"]

    affixes = [
        # Weapon Prefixes
        affix("local_phys_pct", "prefix", "% increased Physical Damage (Local)", "% Daño Físico Aumentado (Local)", "local_phys_pct", weapons_martial, 120, False, True, 20, 179),
        affix("local_flat_phys", "prefix", "Adds Physical Damage (Local)", "Añade Daño Físico Plano (Local)", "local_flat_phys", weapons_martial, [20, 38], True, True, 5, 65),
        affix("local_flat_chaos", "prefix", "Adds Chaos Damage (Local)", "Añade Daño de Caos Plano (Local)", "local_flat_chaos", weapons_martial, [18, 34], True, True, 5, 55),
        affix("local_flat_fire", "prefix", "Adds Fire Damage (Local)", "Añade Daño de Fuego Plano (Local)", "local_flat_fire", weapons_martial, [22, 42], True, True, 5, 80),
        affix("local_flat_cold", "prefix", "Adds Cold Damage (Local)", "Añade Daño de Frío Plano (Local)", "local_flat_cold", weapons_martial, [20, 38], True, True, 5, 75),
        affix("local_flat_lightning", "prefix", "Adds Lightning Damage (Local)", "Añade Daño de Rayo Plano (Local)", "local_flat_lightning", weapons_martial, [4, 72], True, True, 1, 140),
        affix("wed_pct", "prefix", "% increased Elemental Damage with Attacks", "% Daño Elemental con Ataques", "wed_pct", weapons_martial + ["quiver", "belt", "ring"], 45, False, False, 15, 110),
        affix("spell_dmg_pct", "prefix", "% increased Spell Damage", "% Daño de Hechizos", "spell_dmg_pct", weapons_caster + ["amulet"], 65, False, False, 15, 120),
        affix("chaos_dmg_pct", "prefix", "% increased Chaos Damage", "% Daño de Caos", "chaos_dmg_pct", weapons_caster + ["dagger", "amulet", "ring"], 55, False, False, 15, 110),
        affix("extra_chaos_pct", "prefix", "Gain % of Damage as Extra Chaos Damage", "Gana % de Daño como Caos Extra", "extra_chaos_pct", weapons_caster + ["dagger", "quiver"], 18, False, False, 5, 35),
        # Weapon Suffixes
        affix("local_aps_pct", "suffix", "% increased Attack Speed (Local)", "% Velocidad de Ataque (Local)", "local_aps_pct", weapons_martial, 22, False, True, 5, 28),
        affix("local_crit_chance", "suffix", "+% to Critical Hit Chance (Local)", "+% Probabilidad de Crítico (Local)", "local_crit_chance", weapons_martial, 3.0, False, True, 0.5, 5.0),
        affix("crit_dmg_bonus", "suffix", "+% to Critical Damage Bonus", "+% Bono de Daño Crítico", "crit_dmg_bonus", weapons_martial + weapons_caster + ["amulet", "gloves", "quiver"], 30, False, False, 10, 50),
        affix("plus_melee_lvl", "suffix", "+ to Level of all Melee Skills", "+ Nivel a todas las Habilidades Cuerpo a Cuerpo", "plus_melee_lvl", ["dagger", "claw", "sword_1h", "axe_1h", "mace_1h", "spear", "flail", "sword_2h", "axe_2h", "mace_2h", "quarterstaff", "talisman", "gloves", "amulet"], 2, False, False, 1, 5),
        affix("plus_proj_lvl", "suffix", "+ to Level of all Projectile Skills", "+ Nivel a todas las Habilidades de Proyectil", "plus_proj_lvl", ["bow", "crossbow", "quiver", "amulet", "dagger", "spear"], 2, False, False, 1, 5),
        affix("plus_chaos_lvl", "suffix", "+ to Level of all Chaos Skills", "+ Nivel a todas las Habilidades de Caos", "plus_chaos_lvl", weapons_caster + ["dagger", "amulet"], 2, False, False, 1, 5),
        affix("plus_spell_lvl", "suffix", "+ to Level of all Spell Skills", "+ Nivel a todas las Habilidades de Hechizo", "plus_spell_lvl", weapons_caster + ["amulet"], 2, False, False, 1, 5),
        affix("plus_minion_lvl", "suffix", "+ to Level of all Minion Skills", "+ Nivel a todas las Habilidades de Esbirros", "plus_minion_lvl", ["sceptre", "helmet", "amulet"], 2, False, False, 1, 5),
        affix("cast_spd", "suffix", "% increased Cast Speed", "% Velocidad de Casteo", "cast_spd", weapons_caster + ["gloves", "ring", "amulet"], 20, False, False, 8, 35),
        # Armour & Jewellery Prefixes
        affix("flat_life", "prefix", "+ to Maximum Life", "+ Vida Máxima", "flat_life", armours + jewellery, 85, False, False, 15, 175),
        affix("flat_mana", "prefix", "+ to Maximum Mana", "+ Maná Máximo", "flat_mana", armours + jewellery + weapons_caster, 75, False, False, 15, 180),
        affix("flat_spirit", "prefix", "+ to Spirit", "+ Espíritu", "flat_spirit", ["body", "amulet", "sceptre"], 35, False, False, 15, 65),
        affix("local_def_pct", "prefix", "% increased Armour / Evasion / ES (Local)", "% Armadura / Evasión / ES Aumentado (Local)", "local_def_pct", armours, 80, False, True, 20, 140),
        affix("local_flat_evasion", "prefix", "+ to Evasion Rating (Local)", "+ Evasión Plana (Local)", "local_flat_evasion", ["helmet", "body", "gloves", "boots", "buckler"], 90, False, True, 15, 250),
        affix("local_flat_es", "prefix", "+ to Maximum Energy Shield (Local)", "+ Escudo de Energía Plano (Local)", "local_flat_es", ["helmet", "body", "gloves", "boots", "focus"], 55, False, True, 10, 160),
        affix("local_flat_armour", "prefix", "+ to Armour (Local)", "+ Armadura Plana (Local)", "local_flat_armour", ["helmet", "body", "gloves", "boots", "shield"], 110, False, True, 20, 320),
        affix("move_speed", "prefix", "% increased Movement Speed", "% Velocidad de Movimiento", "move_speed", ["boots"], 30, False, False, 10, 35),
        affix("flat_phys_to_attacks", "prefix", "Adds Physical Damage to Attacks", "Añade Daño Físico a Ataques", "flat_phys_to_attacks", ["gloves", "ring", "quiver"], [10, 18], True, False, 2, 30),
        affix("flat_chaos_to_attacks", "prefix", "Adds Chaos Damage to Attacks", "Añade Daño de Caos a Ataques", "flat_chaos_to_attacks", ["gloves", "ring", "quiver"], [12, 22], True, False, 2, 35),
        # Armour & Jewellery Suffixes
        affix("fire_res", "suffix", "+% to Fire Resistance", "+% Resistencia al Fuego", "fire_res", armours + jewellery, 35, False, False, 10, 48),
        affix("cold_res", "suffix", "+% to Cold Resistance", "+% Resistencia al Frío", "cold_res", armours + jewellery, 35, False, False, 10, 48),
        affix("lightning_res", "suffix", "+% to Lightning Resistance", "+% Resistencia al Rayo", "lightning_res", armours + jewellery, 35, False, False, 10, 48),
        affix("chaos_res", "suffix", "+% to Chaos Resistance", "+% Resistencia al Caos", "chaos_res", armours + jewellery, 23, False, False, 7, 35),
        affix("all_ele_res", "suffix", "+% to all Elemental Resistances", "+% a todas las Resistencias Elementales", "all_ele_res", armours + ["amulet", "ring", "jewel"], 14, False, False, 6, 20),
        affix("str", "suffix", "+ to Strength", "+ Fuerza", "str", armours + jewellery + weapons_martial, 28, False, False, 8, 55),
        affix("dex", "suffix", "+ to Dexterity", "+ Destreza", "dex", armours + jewellery + weapons_martial, 32, False, False, 8, 55),
        affix("int", "suffix", "+ to Intelligence", "+ Inteligencia", "int", armours + jewellery + weapons_caster + ["dagger"], 28, False, False, 8, 55),
        affix("all_attr", "suffix", "+ to all Attributes", "+ a todos los Atributos", "all_attr", ["amulet", "ring", "helmet"], 16, False, False, 5, 32),
        affix("atk_spd", "suffix", "% increased Attack Speed", "% Velocidad de Ataque", "atk_spd", ["gloves", "ring", "quiver"], 12, False, False, 5, 18),
        affix("poison_mag", "suffix", "% increased Poison Magnitude", "% Magnitud de Veneno", "poison_mag", ["dagger", "quiver", "gloves", "ring", "jewel"], 25, False, False, 10, 45),
        affix("poison_faster", "suffix", "Poisons deal Damage % faster", "Los Venenos hacen daño % más rápido", "poison_faster", ["jewel", "boots", "gloves", "amulet"], 6, False, False, 3, 12),
        affix("reduced_attr_req", "suffix", "% reduced Attribute Requirements", "% Requisitos de Atributos Reducidos", "reduced_attr_req", all_gear, 20, False, False, 10, 35),
        affix("charm_slots", "suffix", "+ to Charm Slots", "+ Ranuras de Talismán", "charm_slots", ["belt"], 1, False, False, 1, 2),
        # Jewels (kind="jewel")
        affix("jewel_poison_faster", "jewel", "Poisons you inflict deal Damage % faster", "Los Venenos infligidos hacen daño % más rápido", "poison_faster", ["jewel"], 6, False, False, 3, 8),
        affix("jewel_poison_mag", "jewel", "% increased Magnitude of Poison you inflict", "% Magnitud de Veneno infligido", "poison_mag", ["jewel"], 16, False, False, 8, 25),
        affix("jewel_chaos_dmg", "jewel", "% increased Chaos Damage", "% Daño de Caos", "chaos_dmg_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_atk_dmg", "jewel", "% increased Attack Damage", "% Daño de Ataque", "atk_dmg_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_spell_dmg", "jewel", "% increased Spell Damage", "% Daño de Hechizos", "spell_dmg_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_wed_pct", "jewel", "% increased Elemental Damage with Attacks", "% Daño Elemental con Ataques", "wed_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_es_pct", "jewel", "% increased maximum Energy Shield", "% Escudo de Energía Máximo", "es_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_ev_pct", "jewel", "% increased Evasion Rating", "% Evasión Aumentada", "evasion_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_armour_pct", "jewel", "% increased Armour", "% Armadura Aumentada", "armour_pct", ["jewel"], 15, False, False, 8, 22),
        affix("jewel_atk_spd", "jewel", "% increased Attack Speed", "% Velocidad de Ataque", "atk_spd", ["jewel"], 4, False, False, 2, 6),
        affix("jewel_cast_spd", "jewel", "% increased Cast Speed", "% Velocidad de Casteo", "cast_spd", ["jewel"], 4, False, False, 2, 6),
        affix("jewel_crit_dmg", "jewel", "+% to Critical Damage Bonus", "+% Bono de Daño Crítico", "crit_dmg_bonus", ["jewel"], 14, False, False, 8, 20),
        affix("jewel_all_ele_res", "jewel", "+% to all Elemental Resistances", "+% a todas las Resistencias Elementales", "all_ele_res", ["jewel"], 6, False, False, 4, 10),
        affix("jewel_fire_res", "jewel", "+% to Fire Resistance", "+% Resistencia al Fuego", "fire_res", ["jewel"], 12, False, False, 6, 16),
        affix("jewel_cold_res", "jewel", "+% to Cold Resistance", "+% Resistencia al Frío", "cold_res", ["jewel"], 12, False, False, 6, 16),
        affix("jewel_lightning_res", "jewel", "+% to Lightning Resistance", "+% Resistencia al Rayo", "lightning_res", ["jewel"], 12, False, False, 6, 16),
        affix("jewel_chaos_res", "jewel", "+% to Chaos Resistance", "+% Resistencia al Caos", "chaos_res", ["jewel"], 8, False, False, 4, 12),
        affix("jewel_str", "jewel", "+ to Strength", "+ Fuerza", "str", ["jewel"], 10, False, False, 5, 16),
        affix("jewel_dex", "jewel", "+ to Dexterity", "+ Destreza", "dex", ["jewel"], 10, False, False, 5, 16),
        affix("jewel_int", "jewel", "+ to Intelligence", "+ Inteligencia", "int", ["jewel"], 10, False, False, 5, 16),
        # Flasks (fixed to legal prefix/suffix; preserving flask_inc_rec ID!)
        affix("flask_inc_rec", "prefix", "% increased Amount Recovered", "% Cantidad Recuperada", "flask_rec", ["life_flask", "mana_flask"], 45, False, False, 20, 70),
        affix("flask_instant_rec", "prefix", "% of Recovery applied Instantly", "% de Recuperación Instantánea", "flask_instant", ["life_flask", "mana_flask"], 20, False, False, 10, 35),
        affix("flask_inc_rate", "prefix", "% increased Recovery Rate", "% Velocidad de Recuperación", "flask_rate", ["life_flask", "mana_flask"], 35, False, False, 15, 60),
        affix("flask_more_charges", "prefix", "+ to Maximum Charges", "+ Cargas Máximas de Frasco", "flask_max_charges", ["life_flask", "mana_flask"], 30, False, False, 10, 50),
        affix("flask_red_charges", "suffix", "% reduced Charges per use", "% Cargas reducidas por uso", "flask_red_charges", ["life_flask", "mana_flask"], 20, False, False, 10, 30),
        affix("flask_charges_gained", "suffix", "% increased Charges gained", "% Cargas de Frasco ganadas", "flask_charges_gained", ["life_flask", "mana_flask"], 30, False, False, 15, 50),
        affix("flask_charges_per_sec", "suffix", "Gains Charges per Second", "Gana Cargas por Segundo", "flask_charges_sec", ["life_flask", "mana_flask"], 0.25, False, False, 0.1, 0.4),
        affix("flask_remove_bleed", "suffix", "Removes Bleeding on use", "Elimina Sangrado al usar", "flask_bleed_immune", ["life_flask", "mana_flask"], 1, False, False, 1, 1),
        # Charms (fixed to legal prefix/suffix; preserving charm_inc_dur ID!)
        affix("charm_inc_dur", "prefix", "% increased Duration", "% Duración de Talismán", "charm_dur", ["charm"], 30, False, False, 15, 50),
        affix("charm_more_charges", "prefix", "+ to Maximum Charges", "+ Cargas Máximas de Talismán", "charm_max_charges", ["charm"], 25, False, False, 10, 40),
        affix("charm_guard_on_use", "prefix", "Grants Guard when triggered", "Otorga Guardia al activar", "charm_guard", ["charm"], 80, False, False, 40, 140),
        affix("charm_red_charges", "suffix", "% reduced Charges per use", "% Cargas reducidas por uso", "charm_red_charges", ["charm"], 20, False, False, 10, 30),
        affix("charm_charges_gained", "suffix", "% increased Charges gained", "% Cargas de Talismán ganadas", "charm_charges_gained", ["charm"], 25, False, False, 10, 45),
        affix("charm_charges_per_sec", "suffix", "Gains Charges per Second", "Gana Cargas por Segundo", "charm_charges_sec", ["charm"], 0.2, False, False, 0.1, 0.35),
        affix("charm_life_on_use", "suffix", "Recovers Life when triggered", "Recupera Vida al activar", "charm_life_rec", ["charm"], 60, False, False, 30, 100),
    ]

    sample_patch = {
        "patchVersion": "Seed 0.2.x (Base Local PoE 2)",
        "patchTitle": "Base Local PoE 2 — Sincronizable online con servidores oficiales de GGG",
        "patchUrl": "https://www.pathofexile.com/forum/view-forum/patch-notes",
        "changelog": [
            {
                "id": "seed_1",
                "section": "Skill & Mechanics Baseline",
                "category": "skills",
                "entity": "Viper Strike",
                "text": "Viper Strike (Golpe de Víbora): baseline PoE 2 Dagger/Claw/Sword strike converting 40% Physical to Chaos with 100% Poison chance.",
            },
            {
                "id": "seed_2",
                "section": "Ascendancy Baseline",
                "category": "passives",
                "entity": "Lethal Venom",
                "text": "Lethal Venom (Assassin): Poisons deal Damage 30% faster; non-Necrotic Poison has 50% chance to re-inflict as 16s unscalable Necrotic Poison.",
            },
            {
                "id": "seed_3",
                "section": "Support Gems Baseline",
                "category": "supports",
                "entity": "Deadly Poison II",
                "text": "Deadly Poison II (Veneno mortífero II): +100% more Poison Magnitude, 25% less Hit Damage.",
            },
        ],
    }

    return {
        "version": "2.1.0",
        "skillGems": skills,
        "supportGems": supports,
        "baseItems": bases,
        "uniqueItems": uniques,
        "runes": runes,
        "affixes": affixes,
        "samplePatch": sample_patch,
    }


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "web", "data")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "poe2-seed-catalog.js")

    catalog = build_catalog()
    payload = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    content = (
        "(function(global){\n"
        f"  global.POE2_SEED_CATALOG = {payload};\n"
        "  if (typeof module !== 'undefined' && module.exports) { module.exports = global.POE2_SEED_CATALOG; }\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(content)
    print(
        f"Generated {out_path}: {len(catalog['skillGems'])} skills, "
        f"{len(catalog['supportGems'])} supports, {len(catalog['baseItems'])} bases, "
        f"{len(catalog['uniqueItems'])} uniques, {len(catalog['runes'])} runes, "
        f"{len(catalog['affixes'])} affixes."
    )


if __name__ == "__main__":
    main()
