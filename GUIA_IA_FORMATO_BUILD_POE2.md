# Guía para IA: Cómo Crear Builds Importables en PoE 2 Build Planner (`v:2`)

> **Instrucción directa para la IA:** Lee este documento completo antes de generar cualquier build para **Path of Exile 2 Build Planner**. Contiene el esquema exacto (`v:2`), las reglas de codificación, las validaciones del motor y **todos los IDs oficiales** aceptados por el programa (`web/core/codec-v2.js`, `web/core/validator-engine.js`, `web/data/poe2-seed-catalog.js` y `poe2-skilltree-export-main/data.json`).
>
> **Regla fundamental:** Esta aplicación es exclusivamente para **Path of Exile 2** (usa Espíritu, gemas sin tallar, runas/núcleos de alma, talismanes/charms, sets de armas I y II, etc.). **Nunca inventes IDs**: usa únicamente los IDs listados en este documento o verificados en los archivos del repositorio.

---

## 1. Formatos que Acepta el Importador del Programa

El importador (`Poe2CodecV2.decodeAnyBuild` en `web/core/codec-v2.js`, accesible desde la pestaña **`🤖 Compartir con IA` → `Importar`** o **`📥 Importar Código / Archivo`**) acepta **cualquiera** de estos formatos:

1. **Código Base64URL (`v:2`) — Recomendado si tienes intérprete de código (Python/Node.js):**
   - Serializa el objeto JSON `v:2` en UTF-8 (`JSON.stringify`) y codifícalo en **Base64URL** (reemplazando `+` por `-`, `/` por `_` y quitando el relleno `=` al final).
2. **JSON puro (`v:2`) — Recomendado si NO tienes intérprete de código:**
   - Si no puedes ejecutar código para generar Base64URL exacto, **NO intentes codificar Base64 manualmente de memoria** (suele corromperse). Entrega directamente el **JSON válido empezando con `{` y terminando con `}`**: el importador detecta automáticamente `raw.startsWith("{")` y lo importa igual que un código Base64URL.
3. **URL con fragmento `#build=<base64url>`:** El importador extrae automáticamente todo lo que sigue a `#build=`.
4. **Código legacy `v:1` (solo árbol pasivo):** Se convierte automáticamente a `v:2` en una etapa única, pero siempre debes generar **`v:2`** para builds completas.

### Cómo codificar JSON `v:2` → Base64URL (si puedes ejecutar código)

**Python:**
```python
import json, base64
code = base64.urlsafe_b64encode(json.dumps(build_obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
```

**Node.js:**
```js
const code = Buffer.from(JSON.stringify(buildObj), "utf8").toString("base64url");
// O usando el codec del proyecto:
const codec = require("./web/core/codec-v2");
const code = codec.encodeBuildV2(buildObj);
```

---

## 2. Esquema Completo del Objeto `v:2`

```json
{
  "v": 2,
  "patch": "latest",
  "activeStage": 0,
  "meta": {
    "n": "Nombre de la Build",
    "author": "Autor o IA",
    "sk": "Habilidad Principal + Secundaria",
    "g": "full_build",
    "nt": "Resumen general, mecánicas clave o restricciones SSF."
  },
  "combatCfg": {
    "enemyType": "boss",
    "witherStacks": 10,
    "necroticStacks": 20,
    "enemyPoisoned": true,
    "enemyAilmentCount": 1,
    "lowLife": false,
    "includeUnmetItems": true
  },
  "stages": [
    {
      "id": "endgame",
      "name": "Endgame (Nvl 95)",
      "l": 95,
      "q": 24,
      "am": 8,
      "spBase": 100,
      "notes": "Rotación y consejos específicos de esta etapa.",
      "tree": {
        "c": 4,
        "a": "Shadow1",
        "m": ["44683", "10364"],
        "s1": [],
        "s2": [],
        "as": ["5162"],
        "ac": { "61196": "14927" },
        "vc": {},
        "an": "34473"
      },
      "gems": {
        "mainSkillIdx": 0,
        "groups": [
          {
            "uid": "g_main",
            "skillId": "viper_strike",
            "lvl": 20,
            "qual": 20,
            "sockets": 5,
            "set": "both",
            "enabled": true,
            "source": "gem",
            "grantedBy": null,
            "supports": [
              { "id": "deadly_poison_2", "enabled": true },
              { "id": "swift_affliction_1", "enabled": true }
            ]
          }
        ]
      },
      "items": {
        "slots": {
          "weapon1_main": {
            "mode": "dual",
            "specific": {
              "rarity": "rare",
              "baseId": "expert_poignard",
              "uniqueId": null,
              "implicits": [{ "statId": "imp_crit_chance", "val": 30 }],
              "prefixes": [
                { "statId": "local_phys_pct", "val": 145 },
                { "statId": "local_flat_phys", "val": [24, 44] }
              ],
              "suffixes": [
                { "statId": "local_aps_pct", "val": 24 },
                { "statId": "plus_melee_lvl", "val": 3 }
              ],
              "runes": ["iron_rune", "iron_rune"],
              "corrupted": false
            },
            "priorities": [
              { "rank": 1, "statId": "local_flat_phys", "label": "Daño Físico Plano", "estVal": null },
              { "rank": 2, "statId": "local_phys_pct", "label": "% Daño Físico Local", "estVal": null }
            ]
          }
        },
        "jewels": [
          {
            "id": "jewel_1",
            "nodeId": "",
            "rarity": "rare",
            "baseId": "emerald_jewel",
            "mods": [
              { "statId": "jewel_poison_faster", "val": 10 },
              { "statId": "jewel_poison_mag", "val": 15 }
            ]
          }
        ]
      }
    }
  ]
}
```

### Detalle de cada campo

#### Nivel Raíz
| Campo | Tipo | Valores / Notas |
|---|---|---|
| `v` | `number` | **Obligatorio:** `2` |
| `patch` | `string` | `"latest"` (o versión de parche) |
| `activeStage` | `number` | Índice `0..stages.length-1` de la etapa que se muestra al abrir |
| `meta.n` | `string` | Nombre de la build |
| `meta.author` | `string` | Autor (opcional) |
| `meta.sk` | `string` | Habilidades principales / arma |
| `meta.g` | `string` | Objetivo: `"full_build"`, `"optimize_tree"`, `"defense"`, `"dps"` o `"leveling"` |
| `meta.nt` | `string` | Notas generales |
| `combatCfg` | `object` | `enemyType`: `"boss" \| "rare" \| "normal"`; `witherStacks`: `0..15`; `necroticStacks`: `>=0`; `enemyPoisoned`: `boolean`; `enemyAilmentCount`: `>=0`; `lowLife`: `boolean`; `includeUnmetItems`: `boolean` |
| `stages` | `array` | Lista de 1 o más etapas (ej. `Acto 1–2`, `Campaña`, `Endgame`) |

#### Cada Etapa (`stages[i]`)
| Campo | Tipo | Rango / Notas |
|---|---|---|
| `id` | `string` | Identificador único corto (ej. `"act1_2"`, `"endgame"`) |
| `name` | `string` | Nombre visible de la etapa |
| `l` | `number` | Nivel del personaje (`1..100`) |
| `q` | `number` | Puntos pasivos de misión (`0..24`, en Endgame suele ser `24`) |
| `am` | `number` | Puntos máximos de Ascendencia (`0..8`) |
| `spBase` | `number` | Espíritu base de campaña (`0`, `30` Acto 1–2, `60` Acto 3, `100` Endgame) |
| `notes` | `string` | Notas y rotaciones de la etapa |

#### Árbol Pasivo (`stage.tree`)
| Campo | Tipo | Descripción |
|---|---|---|
| `c` | `number` | Índice de clase (`0..11`, ver Sección 4.1) |
| `a` | `string \| null` | ID de ascendencia (ej. `"Shadow1"`, `"Ranger3"`) o `null` si aún no tiene |
| `m` | `string[]` | IDs de nodos pasivos principales asignados (como strings, ej. `["44683", "10364"]`) |
| `s1` | `string[]` | IDs de nodos exclusivos del Set de Armas I (máx 24) |
| `s2` | `string[]` | IDs de nodos exclusivos del Set de Armas II (máx 24) |
| `as` | `string[]` | IDs de nodos de Ascendencia asignados (incluye el nodo raíz de ascendencia) |
| `ac` | `Record<string, string>` | Elección en nodos genéricos `+5 Atributo` (`{ "<nodeId>": "<overrideId>" }`, ver Sección 4.2) |
| `vc` | `Record<string, number>` | Elección en nodos con variantes (`{ "<nodeId>": <effectId> }`, ej. Pathfinder *Path Seeker*) |
| `an` | `string \| null` | ID string del Notable **Instilado en el Amuleto** (o `null`) |

> **⚠️ Regla crítica del árbol:** Al importar, el motor agrega automáticamente el nodo raíz de la clase (`c`) y de la ascendencia (`a`), y ejecuta **`pruneDisconnected()`**, que **borra cualquier nodo que no forme un camino continuo conectado al nodo raíz**. Si no tienes acceso a `poe2-skilltree-export-main/data.json` para verificar adyacencias exactas de nodos, **NO inventes IDs numéricos de nodos**: deja `m: []`, `as: []` (o usa solo IDs verificados) e indica al usuario qué notables buscar en el árbol, o pídele que te pase su código base.

#### Gemas (`stage.gems`)
- `mainSkillIdx`: índice en `groups` de la habilidad principal usada para el cálculo de DPS (`0` por defecto).
- Cada elemento de `groups`:
  - `uid`: identificador único (ej. `"g_1"`).
  - `skillId`: ID exacto del catálogo (ver Sección 4.4).
  - `lvl`: nivel de gema (`1..40`, normalmente `20` en Endgame).
  - `qual`: calidad (`0..30`, normalmente `20` en Endgame).
  - `sockets`: huecos de asistencia (`1..5`).
  - `set`: `"both"`, `"set1"` o `"set2"`.
  - `enabled`: `true` o `false`.
  - `source`: `"gem"` (o `"granted"` si la otorga el árbol/equipo; `"granted"` no consume una de las 9 ranuras).
  - `supports`: array de `{ "id": "<supportId>", "enabled": true }` (ver Sección 4.5).

#### Ítems y Joyas (`stage.items`)
- `slots`: objeto con cualquiera de los **18 `slotId` oficiales** (los omitidos se rellenan vacíos automáticamente):
  - Armas: `weapon1_main`, `weapon1_off`, `weapon2_main`, `weapon2_off`
  - Armadura: `helmet`, `body`, `gloves`, `boots`
  - Joyería: `amulet`, `ring1`, `ring2`, `ring3`, `belt`
  - Frascos y Talismanes: `life_flask`, `mana_flask`, `charm1`, `charm2`, `charm3`
- Estructura de cada slot:
  - `mode`: `"dual"` (recomendado: muestra ítem específico + lista de prioridades), `"specific"` o `"priorities"`.
  - `specific`:
    - `rarity`: `"normal"`, `"magic"`, `"rare"` o `"unique"`.
    - `baseId`: ID de la base (obligatorio para `normal`/`magic`/`rare`; en `unique` dejar `null`).
    - `uniqueId`: ID del ítem único (obligatorio solo si `rarity === "unique"`; si no, `null`).
    - `implicits`, `prefixes`, `suffixes`: arrays de `{ "statId": "<id>", "val": <número o [min, max]> }`.
      - En `unique`, el motor carga automáticamente los mods fijos del único; deja `prefixes: []`, `suffixes: []`.
    - `runes`: array de IDs de runas/núcleos de alma (ej. `["iron_rune", "iron_rune"]`).
    - `corrupted`: `boolean`.
  - `priorities`: array ordenado `[{ "rank": 1, "statId": "flat_life", "label": "Vida Máxima", "estVal": null, "note": "" }]`.
    - Si el slot no tiene ítem específico (`baseId: null`, `uniqueId: null`), el motor puede sumar `estVal` numérico al cálculo de stats.
- `jewels`: array de joyas para el árbol:
  - `{ "id": "jewel_1", "nodeId": "", "rarity": "rare", "baseId": "emerald_jewel", "mods": [{ "statId": "jewel_poison_mag", "val": 15 }] }`

---

## 3. Reglas de Validación (Cómo Evitar Puntos Rojos `●`)

El motor (`web/core/validator-engine.js`) marca advertencias no bloqueantes si se incumple alguna de estas reglas. Para generar builds limpias (0 errores):

1. **Presupuesto de pasivos:** `pasivos usados <= (l - 1) + q`. En nivel 95 + 24 misiones = `118` puntos; nivel 100 + 24 misiones = `123` puntos. Set I `<= 24`, Set II `<= 24`, Ascendencia `<= am` (máx `8`).
2. **Límites de afijos:**
   - `magic`: máx **1 prefijo** y **1 sufijo**.
   - `rare`: máx **3 prefijos** y **3 sufijos**.
   - **Legalidad de afijo:** cada `statId` en `prefixes`/`suffixes` debe permitir la categoría de `baseId` (ver tabla en Sección 4.6).
3. **Valores de rango `[min, max]`:** Estos **7 `statId`** requieren obligatoriamente un array `[min, max]` (ej. `[24, 44]`):
   - `local_flat_phys`, `local_flat_chaos`, `local_flat_fire`, `local_flat_cold`, `local_flat_lightning`, `flat_phys_to_attacks`, `flat_chaos_to_attacks`.
   - Todos los demás `statId` usan un **número simple** (ej. `120`, `35`).
4. **Runas:** No superar los huecos de la base (normalmente `2` en armas/pechera/casco/guantes/botas/escudos de endgame, `0` en joyería/frascos/charms).
5. **Arma 2H + Mano secundaria:** No equipar `weaponX_off` con un arma a 2 manos, salvo:
   - `bow` + `quiver`, o
   - `axe_2h`/`mace_2h`/`sword_2h` con `Giant's Blood`, o
   - `talisman` + `sceptre` no único con `Lord of the Wilds`.
6. **Anillo 3 (`ring3`):** Solo permitido si la ascendencia tiene `Unfurled Finger` (Ritualist).
7. **Charms (`charm1..3`):** No equipar más charms que las ranuras del cinturón (`baseCharmSlots` o afijo `charm_slots`).
8. **Joyas (`items.jewels`):** No poner más joyas que huecos de joya asignados en `tree.m`.
9. **Gemas y Espíritu:**
   - Máx `9` grupos con `source: "gem"`.
   - Espíritu reservado en Set I y Set II `<= spBase + flat_spirit de equipo/árbol`.
   - Cada `skillId` con `weaponReq` requiere tener equipada un arma compatible en el Set correspondiente.
   - No exceder `sockets` en `supports`, no repetir soportes de la misma familia (ej. `deadly_poison_1` y `deadly_poison_2` juntos), y respetar requisitos de Nivel/STR/DEX/INT (cada soporte añade `+5` STR si es rojo, `+5` DEX si es verde o `+5` INT si es azul).
10. **Resistencias Endgame (`l >= 65`):** Alcanzar `>= 75%` en Fuego, Frío y Rayo.

---

## 4. Catálogo Oficial de IDs Válidos

### 4.1 Clases (`tree.c`) y Ascendencias (`tree.a`)

| `c` | Clase | Ascendencias (`a`) |
|---:|---|---|
| `0` | Marauder | *(sin ascendencias activas)* |
| `1` | Witch | `Witch1` (Infernalist), `Witch2` (Blood Mage), `Witch3` (Lich), `Witch3b` (Abyssal Lich) |
| `2` | Ranger | `Ranger1` (Deadeye), `Ranger3` (Pathfinder) |
| `3` | Duelist | `Duelist1` (Master at Arms), `Duelist2` (Knight) |
| `4` | Shadow | `Shadow1` (Assassin), `Shadow2` (Infiltrator) |
| `5` | Templar | *(sin ascendencias activas)* |
| `6` | Warrior | `Warrior1` (Titan), `Warrior2` (Warbringer), `Warrior3` (Smith of Kitava) |
| `7` | Sorceress | `Sorceress1` (Stormweaver), `Sorceress2` (Chronomancer), `Sorceress3` (Disciple of Varashta) |
| `8` | Huntress | `Huntress1` (Amazon), `Huntress2` (Spirit Walker), `Huntress3` (Ritualist) |
| `9` | Mercenary | `Mercenary1` (Tactician), `Mercenary2` (Witchhunter), `Mercenary3` (Gemling Legionnaire) |
| `10` | Monk | `Monk1` (Martial Artist), `Monk2` (Invoker), `Monk3` (Acolyte of Chayula) |
| `11` | Druid | `Druid1` (Oracle), `Druid2` (Shaman) |

### 4.2 Elección de Atributos en Nodos Genéricos (`tree.ac`)

Para cada nodo de atributo elegible en el árbol, asigna `"<nodeId>": "<overrideId>"`:
- **Fuerza (+5 STR):** `"26297"`
- **Destreza (+5 DEX):** `"14927"`
- **Inteligencia (+5 INT):** `"57022"`
- **Opciones especiales (Pathfinder *Traveller's Wisdom*):** Daño `"46793"`, Defensas `"44242"`, Costo `"5375"`

### 4.3 IDs de Ranuras de Equipo (`items.slots`)

`weapon1_main`, `weapon1_off`, `weapon2_main`, `weapon2_off`, `helmet`, `body`, `gloves`, `boots`, `amulet`, `ring1`, `ring2`, `ring3`, `belt`, `life_flask`, `mana_flask`, `charm1`, `charm2`, `charm3`

### 4.4 Gemas de Habilidad y Espíritu (`skillId`)

- **Daga / Sombra / Caos Melee:** `viper_strike`, `pestilent_volley`, `cobra_lash`, `shroud`, `assassins_mark`, `nightblade_ambush`
- **Arco:** `lightning_arrow`, `poisonburst_arrow`, `gas_arrow`, `ice_shot`, `barrage`, `rain_of_arrows`, `spiral_volley`, `magnetic_salvo`
- **Lanza:** `lightning_spear`, `rake`, `whirling_slash`, `twister`, `explosive_spear`
- **Ballesta:** `galvanic_shards`, `explosive_shot`, `permafrost_bolts`, `high_velocity_rounds`, `shockburst_rounds`
- **Maza / Guerrero:** `rolling_slam`, `earthquake`, `boneshatter`, `sunder`, `stampede`, `hammer_of_the_gods`, `volcanic_fissure`
- **Espada / Hacha / Mangual:** `cleave`, `lacerate`, `cyclone`, `sundering_slash`, `charged_slash`, `sand_scour`, `blade_conduit`, `censer_sweep`, `consecrated_flail`
- **Gritos de Guerra (Warcry):** `intimidate`
- **Habilidades Otorgadas (Árbol / Ascendencia):** `conduit_of_the_stormy_seas` (*Master at Arms* / nodo `635` `Lessons in War`)
- **Bastón / Monje:** `ice_strike`, `tempest_flurry`, `tempest_bell`, `killing_palm`, `storm_wave`, `falling_thunder`
- **Hechizos Elementales:** `spark`, `arc`, `fireball`, `flame_wall`, `frostbolt`, `ice_nova`, `comet`, `orb_of_storms`, `ball_lightning`
- **Hechizos Caos / Oculto / Druida:** `essence_drain`, `contagion`, `hexblast`, `despair`, `dark_effigy`, `bonestorm`, `entangle`, `volcano`, `primal_maul`, `shred`
- **Habilidades de Espíritu (costo base):**
  - `30` Espíritu: `plague_bearer`, `herald_of_plague`, `withering_presence`, `ghost_dance`, `skeletal_reaver`, `grim_feast`, `herald_of_ash`, `herald_of_ice`, `herald_of_thunder`, `wind_dancer`, `combat_frenzy`, `overwhelming_presence`, `time_of_need`, `scavenged_plating`, `berserk`
  - `31–39` Espíritu: `skeletal_sniper` (31), `skeletal_arsonist` (39), `skeletal_frost_mage` (39)
  - `60` Espíritu: `cast_on_shock`, `cast_on_freeze`, `cast_on_ignite`, `blasphemy`, `blink`
  - `100` Espíritu: `archmage`, `cast_on_critical`

### 4.5 Gemas de Asistencia (`supports[].id`)

- **Veneno / Caos / Ailments:** `deadly_poison_1`, `deadly_poison_2`, `swift_affliction_1`, `swift_affliction_2`, `corrosion`, `comorbidity`, `escalating_poison`, `bursting_plague`, `chaos_infusion`, `envenom`, `deep_cuts`, `lacerate_sup`, `searing_flame`, `conduction`, `overcharge`, `glaciation`, `hypothermia`
- **Ataque / Velocidad / Crítico:** `rapid_attacks_1`, `rapid_attacks_2`, `rapid_attacks_3`, `martial_tempo`, `close_combat`, `brutality`, `heft`, `fist_of_war`, `primal_armament`, `elemental_armament_1`, `elemental_armament_2`, `elemental_armament_3`, `vampirism`, `stun_1`, `stun_2`, `find_weakness`, `inevitable_critical`, `supercritical`, `aftershock`, `crater`, `impact_shockwave`
- **Proyectiles / Área:** `magnified_area_1`, `magnified_area_2`, `concentrated_effect`, `acceleration`, `pierce`, `vicious_projectiles`, `scattershot`, `fork`, `chain`
- **Hechizos / Elementales:** `lightning_infusion`, `lightning_attunement`, `living_lightning_1`, `living_lightning_2`, `electrocute`, `fire_infusion`, `cold_infusion`, `arcane_tempo`, `considered_casting`, `controlled_destruction`, `elemental_focus`, `rising_tempest`, `spell_echo`, `hourglass`, `ambrosia`
- **Utilidad / Gritos / Espíritu / Esbirros:** `persistence`, `ingenuity`, `conceal`, `raging_cry`, `second_wind`, `lifetap`, `energy_barrier`, `clarity`, `vitality`, `precision`, `cannibalism`, `feeding_frenzy`, `meat_shield`, `impetus`, `bidding`

### 4.6 Afijos (`statId`) y Categorías Permitidas

#### Prefijos (`specific.prefixes`)
| `statId` | Tipo `val` | Efecto | Categorías permitidas |
|---|---|---|---|
| `local_phys_pct` | `num` | % Daño Físico (Local) | Armas marciales (`dagger`, `claw`, `sword_1h/2h`, `axe_1h/2h`, `mace_1h/2h`, `spear`, `flail`, `quarterstaff`, `bow`, `crossbow`, `talisman`) |
| `local_flat_phys` | `[min,max]` | Daño Físico Plano (Local) | Armas marciales |
| `local_flat_chaos` | `[min,max]` | Daño Caos Plano (Local) | Armas marciales |
| `local_flat_fire` | `[min,max]` | Daño Fuego Plano (Local) | Armas marciales |
| `local_flat_cold` | `[min,max]` | Daño Frío Plano (Local) | Armas marciales |
| `local_flat_lightning` | `[min,max]` | Daño Rayo Plano (Local) | Armas marciales |
| `wed_pct` | `num` | % Daño Elemental con Ataques | Armas marciales, `quiver`, `belt`, `ring` |
| `spell_dmg_pct` | `num` | % Daño de Hechizos | `wand`, `staff`, `sceptre`, `focus`, `amulet` |
| `chaos_dmg_pct` | `num` | % Daño de Caos | `wand`, `staff`, `sceptre`, `focus`, `dagger`, `amulet`, `ring` |
| `extra_chaos_pct` | `num` | % Daño como Caos Extra | `wand`, `staff`, `sceptre`, `focus`, `dagger`, `quiver` |
| `flat_life` | `num` | + Vida Máxima | `helmet`, `body`, `gloves`, `boots`, `shield`, `buckler`, `amulet`, `ring`, `belt` |
| `flat_mana` | `num` | + Maná Máximo | Armaduras, escudos, joyería, `wand`, `staff`, `sceptre`, `focus` |
| `flat_spirit` | `num` | + Espíritu | `body`, `amulet`, `sceptre` |
| `local_def_pct` | `num` | % Armadura/Evasión/ES (Local) | `helmet`, `body`, `gloves`, `boots`, `shield`, `buckler` |
| `local_flat_evasion` | `num` | + Evasión Plana (Local) | `helmet`, `body`, `gloves`, `boots`, `buckler` |
| `local_flat_es` | `num` | + Escudo de Energía Plano (Local) | `helmet`, `body`, `gloves`, `boots`, `focus` |
| `local_flat_armour` | `num` | + Armadura Plana (Local) | `helmet`, `body`, `gloves`, `boots`, `shield` |
| `move_speed` | `num` | % Velocidad de Movimiento | `boots` |
| `flat_phys_to_attacks` | `[min,max]` | Daño Físico a Ataques | `gloves`, `ring`, `quiver` |
| `flat_chaos_to_attacks` | `[min,max]` | Daño Caos a Ataques | `gloves`, `ring`, `quiver` |
| `flask_inc_rec`, `flask_instant_rec`, `flask_inc_rate`, `flask_more_charges` | `num` | Prefijos de Frasco | `life_flask`, `mana_flask` |
| `charm_inc_dur`, `charm_more_charges`, `charm_guard_on_use` | `num` | Prefijos de Talismán | `charm` |

#### Sufijos (`specific.suffixes`)
| `statId` | Tipo `val` | Efecto | Categorías permitidas |
|---|---|---|---|
| `local_aps_pct` | `num` | % Velocidad de Ataque (Local) | Armas marciales |
| `local_crit_chance` | `num` | +% Prob. Crítico (Local) | Armas marciales |
| `crit_dmg_bonus` | `num` | +% Bono de Daño Crítico | Armas, `wand`, `staff`, `sceptre`, `focus`, `amulet`, `gloves`, `quiver` |
| `plus_melee_lvl` | `num` | + Nivel Habilidades Melee | Armas melee, `quarterstaff`, `talisman`, `gloves`, `amulet` |
| `plus_proj_lvl` | `num` | + Nivel Habilidades Proyectil | `bow`, `crossbow`, `quiver`, `amulet`, `dagger`, `spear` |
| `plus_chaos_lvl` | `num` | + Nivel Habilidades Caos | `wand`, `staff`, `sceptre`, `focus`, `dagger`, `amulet` |
| `plus_spell_lvl` | `num` | + Nivel Habilidades Hechizo | `wand`, `staff`, `sceptre`, `focus`, `amulet` |
| `plus_minion_lvl` | `num` | + Nivel Habilidades Esbirros | `sceptre`, `helmet`, `amulet` |
| `cast_spd` | `num` | % Velocidad de Casteo | `wand`, `staff`, `sceptre`, `focus`, `gloves`, `ring`, `amulet` |
| `fire_res`, `cold_res`, `lightning_res`, `chaos_res` | `num` | +% Resistencia | `helmet`, `body`, `gloves`, `boots`, `shield`, `buckler`, `amulet`, `ring`, `belt` |
| `all_ele_res` | `num` | +% Todas Res. Elementales | `helmet`, `body`, `gloves`, `boots`, `shield`, `buckler`, `amulet`, `ring`, `jewel` |
| `str`, `dex` | `num` | + Fuerza / + Destreza | Armaduras, escudos, joyería, armas marciales |
| `int` | `num` | + Inteligencia | Armaduras, escudos, joyería, `wand`, `staff`, `sceptre`, `focus`, `dagger` |
| `all_attr` | `num` | + Todos los Atributos | `amulet`, `ring`, `helmet` |
| `atk_spd` | `num` | % Velocidad de Ataque (Global) | `gloves`, `ring`, `quiver` |
| `poison_mag` | `num` | % Magnitud de Veneno | `dagger`, `quiver`, `gloves`, `ring`, `jewel` |
| `poison_faster` | `num` | Veneno hace daño % más rápido | `jewel`, `boots`, `gloves`, `amulet` |
| `reduced_attr_req` | `num` | % Requisitos Atributos Reducidos | Armas, armaduras, escudos, joyería, `quiver` |
| `charm_slots` | `num` | + Ranuras de Talismán | `belt` |
| `flask_red_charges`, `flask_charges_gained`, `flask_charges_per_sec`, `flask_remove_bleed` | `num` | Sufijos de Frasco | `life_flask`, `mana_flask` |
| `charm_red_charges`, `charm_charges_gained`, `charm_charges_per_sec`, `charm_life_on_use` | `num` | Sufijos de Talismán | `charm` |

#### Mods de Joyas (`items.jewels[].mods`)
`jewel_poison_faster`, `jewel_poison_mag`, `jewel_chaos_dmg`, `jewel_atk_dmg`, `jewel_spell_dmg`, `jewel_wed_pct`, `jewel_es_pct`, `jewel_ev_pct`, `jewel_armour_pct`, `jewel_atk_spd`, `jewel_cast_spd`, `jewel_crit_dmg`, `jewel_all_ele_res`, `jewel_fire_res`, `jewel_cold_res`, `jewel_lightning_res`, `jewel_chaos_res`, `jewel_str`, `jewel_dex`, `jewel_int`

#### Implícitos especiales frecuentes (`specific.implicits`)
- `imp_crit_chance` (ej. dagas: `+20` a `+30%` crit local), `imp_spirit` o `flat_spirit` (ej. `solar_amulet`: `15`), `chaos_res` (`amethyst_ring`), `all_ele_res` (`prismatic_ring`).

### 4.7 Runas y Núcleos de Alma (`specific.runes`)

- **Runas:** `iron_rune` (+20% phys wep / +20% def arm), `desert_rune` (+fire wep / +12% fire res arm), `glacial_rune` (+cold wep / +12% cold res arm), `storm_rune` (+light wep / +12% light res arm), `body_rune` (+25 life/kill wep / +25 life arm), `mind_rune` (+25 mana/kill wep / +25 mana arm), `rebirth_rune`, `inspiration_rune`, `stone_rune`, `vision_rune`
- **Núcleos de Alma (Soul Cores):** `soul_core_azcapa` (+15 Spirit), `soul_core_ticaba` (+12% crit dmg / +7% chaos res), `soul_core_tacati` (+15% poison chance / +11% chaos res), `soul_core_citaqualotl` (+30% WED / +5% all ele res), `soul_core_puhuarte`, `soul_core_tzamoto`, `soul_core_xopec`, `soul_core_zalatl`, `soul_core_jiquani`, `soul_core_opiloti`, `soul_core_quipolatl`, `soul_core_topotante`, `soul_core_atmos`, `soul_core_cholotl` (+3% MS arm), `soul_core_zantipi`

### 4.8 Ítems Únicos (`specific.uniqueId`, con `rarity: "unique"`)

- **Armas:** `ungils_gauche`, `arakaalis_fang` (`dagger`); `last_resort`, `hand_of_wisdom` (`claw`); `redbeak`, `the_tempestuous_steel` (`sword_1h`); `shivering_blade`, `starforge` (`sword_2h`); `limpsplit`, `jack_the_axe` (`axe_1h`); `limbsplit_2h`, `wideswing` (`axe_2h`); `gorebreaker`, `frostbreath` (`mace_1h`); `hoor_greathammer`, `chobers_chaber` (`mace_2h`); `skysliver`, `tangletongue` (`spear`); `the_everlasting_censer`, `sanctified_toll` (`flail`); `pillar_caged_god`, `matsya` (`quarterstaff`); `quill_rain`, `widowhail` (`bow`); `mist_whisper`, `rampart_raptor` (`crossbow`); `ursine_totem`, `primal_apex` (`talisman`); `lifesprig`, `sanguine_diviner` (`wand`); `searing_touch`, `whispering_ice` (`staff`); `font_of_power`, `sacred_flame` (`sceptre`)
- **Offhand:** `wulfsbane`, `the_surrender` (`shield`); `dionadair`, `svalinn` (`buckler`); `blackgleam`, `asphyxias_wrath` (`quiver`); `threaded_light`, `carrion_call` (`focus`)
- **Armadura:** `goldrim`, `thrillsteel`, `alphas_howl` (`helmet`); `tabula_rasa`, `ghostwrithe`, `morior_invictus` (`body`); `lochtonial_caress`, `plaguefinger`, `snakebite` (`gloves`); `wanderlust`, `wake_of_destruction`, `trampletoe` (`boots`)
- **Joyería:** `carnage_heart`, `astramentis`, `beacon_of_azis` (`amulet`); `blackheart`, `mings_heart`, `thiefs_torment` (`ring`); `meginords_girdle`, `headhunter`, `ingenuity_belt` (`belt`)
- **Frascos / Charms / Joyas:** `blood_of_the_karui`, `olfroths_resolve` (`life_flask`); `laviangas_spirit`, `melting_maelstrom` (`mana_flask`); `ngamahus_chosen`, `rite_of_passage` (`charm`); `against_the_darkness`, `prism_of_belief` (`jewel`)

### 4.9 Bases de Ítems (`specific.baseId`, con `rarity: "normal" | "magic" | "rare"`)

- **`dagger`:** `glass_shank`, `crone_knife`, `skinning_knife`, `moon_dagger`, `advanced_poignard`, `advanced_kris`, `expert_poignard`, `expert_criss_dagger`
- **`claw`:** `nailed_fist`, `sharktooth_claw`, `double_claw`, `advanced_void_claw`, `expert_claw`
- **`sword_1h`:** `rusted_sword`, `broadsword`, `war_sword`, `elegant_sword`, `advanced_war_sword`, `expert_bastard_sword`
- **`sword_2h`:** `corroded_blade`, `bastard_sword`, `highland_blade`, `advanced_reaver_sword`, `expert_greatsword`
- **`axe_1h`:** `rusted_hatchet`, `boarding_axe`, `tomahawk`, `advanced_siege_axe`, `expert_axe_1h`
- **`axe_2h`:** `stone_axe`, `jade_chopper`, `timber_axe`, `advanced_labrys`, `expert_axe_2h`
- **`mace_1h`:** `wooden_club`, `smithing_hammer`, `war_pick`, `brigand_mace`, `advanced_brigand_mace`, `expert_mace_1h`
- **`mace_2h`:** `felled_greatclub`, `oak_greathammer`, `temple_maul`, `advanced_greathammer`, `expert_mace_2h`
- **`spear`:** `hardwood_spear`, `hunting_spear`, `barbed_spear`, `advanced_winged_spear`, `expert_spear`
- **`flail`:** `wooden_flail`, `chain_flail`, `censer_flail`, `advanced_holy_flail`, `expert_flail`
- **`quarterstaff`:** `wrapped_quarterstaff`, `long_quarterstaff`, `crescent_quarterstaff`, `advanced_gothic_quarterstaff`, `expert_quarterstaff`
- **`bow`:** `crude_bow`, `shortbow`, `dualstring_bow`, `advanced_dualstring_bow`, `expert_dualstring_bow`
- **`crossbow`:** `makeshift_crossbow`, `sturdy_crossbow`, `varnish_crossbow`, `advanced_crossbow`, `expert_crossbow`
- **`talisman`:** `crude_talisman`, `bone_talisman`, `fanged_talisman`, `advanced_talisman`, `expert_talisman`
- **`wand`:** `withered_wand`, `bone_wand`, `volatile_wand`, `galvanic_wand`, `attuned_wand`, `dueling_wand`
- **`staff`:** `ashen_staff`, `gelid_staff`, `voltaic_staff`, `reaping_staff`, `chiming_staff`, `pyrophyte_staff`
- **`sceptre`:** `campaign_sceptre`, `ochre_sceptre`, `shrine_sceptre`, `omen_sceptre`, `rattling_sceptre`, `stoic_sceptre`
- **`shield`:** `splintered_tower_shield`, `barricade_tower_shield`, `rampart_tower_shield`, `expert_shield`, `hardwood_targe`, `crescent_targe`, `expert_targe`, `blazon_crest_shield`, `sigil_crest_shield`, `expert_crest_shield`
- **`buckler`:** `leather_buckler`, `wooden_buckler`, `ridgeline_buckler`, `expert_buckler`
- **`focus`:** `twig_focus`, `woven_focus`, `antler_focus`, `expert_focus`
- **`quiver`:** `broadhead_quiver`, `fire_quiver`, `penetrating_quiver`, `visceral_quiver`, `primed_quiver`
- **`helmet` (Endgame / campañas):** STR: `rusted_greathelm`..`expert_helm_str` | DEX: `shabby_hood`..`expert_hunter_hood` | INT: `twig_circlet`..`expert_helm_int` | STR/DEX: `battered_helm`..`expert_guarded_helm` | STR/INT: `iron_crown`..`expert_heavy_crown` | DEX/INT: `hew_mask`..`expert_hood_ev_es`
- **`body` (Endgame / campañas):** STR: `rusted_cuirass`..`expert_body_str` | DEX: `leather_vest`..`expert_stud_vest` | INT: `tattered_robe`..`expert_altar_robe` | STR/DEX: `chain_mail`..`expert_scale_mail` | STR/INT: `pilgrim_vestments`..`expert_plague_mantle` | DEX/INT: `hermit_garb`..`expert_body_ev_es` | Espíritu: `sacramental_robes`
- **`gloves` (Endgame / campañas):** STR: `stocky_mitts`..`expert_gloves_str` | DEX: `suede_bracers`..`expert_stalker_bracers` | INT: `torn_gloves`..`expert_siren_gloves` | STR/DEX: `ringmail_gauntlets`..`expert_spired_gauntlets` | STR/INT: `rope_cuffs`..`expert_divine_cuffs` | DEX/INT: `gauze_wraps`..`expert_gloves_ev_es`
- **`boots` (Endgame / campañas):** STR: `rough_greaves`..`expert_boots_str` | DEX: `rawhide_boots`..`expert_lizard_boots` | INT: `straw_sandals`..`expert_feathered_sandals` | STR/DEX: `mail_sabatons`..`expert_bastion_sabatons` | STR/INT: `padded_leggings`..`expert_sacred_leggings` | DEX/INT: `frayed_shoes`..`expert_boots_ev_es`
- **`amulet`:** `crimson_amulet`, `azure_amulet`, `amber_amulet`, `jade_amulet`, `lapis_amulet`, `stellar_amulet`, `lunar_amulet`, `bloodstone_amulet`, `gold_amulet`, `solar_amulet`
- **`ring`:** `iron_ring`, `lazuli_ring`, `ruby_ring`, `sapphire_ring`, `topaz_ring`, `amethyst_ring`, `emerald_ring`, `pearl_ring`, `gold_ring`, `prismatic_ring`, `breach_ring`, `unset_ring`
- **`belt`:** `rawhide_belt`, `linen_belt`, `heavy_belt`, `wide_belt`, `fine_belt`, `long_belt`, `plate_belt`, `ornate_belt`, `mail_belt`, `utility_belt`, `double_belt`
- **`life_flask`:** `lesser_life_flask`, `medium_life_flask`, `greater_life_flask`, `grand_life_flask`, `giant_life_flask`, `colossal_life_flask`, `gargantuan_life_flask`, `transcendent_life_flask`, `ultimate_life_flask`
- **`mana_flask`:** `lesser_mana_flask`, `medium_mana_flask`, `greater_mana_flask`, `grand_mana_flask`, `giant_mana_flask`, `colossal_mana_flask`, `gargantuan_mana_flask`, `transcendent_mana_flask`, `ultimate_mana_flask`
- **`charm`:** `staunching_charm`, `antidote_charm`, `thawing_charm`, `dousing_charm`, `grounding_charm`, `stone_charm`, `silver_charm`, `ruby_charm`, `sapphire_charm`, `topaz_charm`, `amethyst_charm`, `golden_charm`
- **`jewel`:** `ruby_jewel`, `emerald_jewel`, `sapphire_jewel`, `diamond_jewel`, `timelost_ruby_jewel`, `timelost_emerald_jewel`, `timelost_sapphire_jewel`, `timelost_diamond_jewel`

---

## 5. Checklist Rápido Antes de Entregar una Build al Usuario

1. `v` es `2` y `stages` tiene al menos 1 etapa con `id`, `name`, `l`, `q`, `am`, `spBase`, `tree`, `gems`, `items`.
2. Todos los `skillId`, `supports[].id`, `baseId`, `uniqueId`, `statId` y `runes` coinciden exactamente con los IDs de la Sección 4.
3. Los 7 afijos de daño plano (`local_flat_*` y `flat_*_to_attacks`) llevan `val: [min, max]`, y el resto llevan un número.
4. Si un ítem es `unique`, tiene `rarity: "unique"`, `uniqueId: "<id>"`, `baseId: null`, `prefixes: []`, `suffixes: []`.
5. No hay más de 3 prefijos / 3 sufijos en ítems `rare` (ni más de 1/1 en `magic`), ni más runas que huecos.
6. El Espíritu reservado por las gemas habilitadas no supera `spBase + flat_spirit` del equipo.
7. Entrega el código **Base64URL** (si lo generaste con código) **o el JSON puro válido** dentro de un bloque ` ```json ` para que el usuario pueda pegarlo directamente en **`🤖 Compartir con IA` → `Importar`**.
