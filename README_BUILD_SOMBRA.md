# Path of Exile 2 — Build Sombra Assassin: Veneno Necrótico +92% Más Rápido (Full DPS)

> **Contexto para cualquier IA que lea este archivo:** Esta build es exclusivamente para **Path of Exile 2** (no mezclar mecánicas de PoE 1: usa Espíritu, Gemas sin Tallar por Grado, `Lethal Venom`, Veneno Necrótico de 16s fijos, Puntos de Set de Armas, etc.). Todos los nodos, estadísticas y códigos fueron verificados sobre el árbol real del juego (`poe2-skilltree-export-main/data.json`) y se pueden abrir visualmente en `web/index.html`.

---

## 1. Resumen de la Build

- **Clase:** Sombra (`Shadow`)
- **Ascendencia:** **Assassin (`8/8` puntos)** — `Lethal Venom` → `Reaper's Touch` → `Soul Collector` → `Marked for Death`
- **Estilo de juego:**
  - **2 botones principales de daño:** **Golpe de Víbora (`Viper Strike`)** + **Salva Pestilente (`Pestilent Volley`)**
  - **1 explosión al 100%:** **Portador de la Plaga (`Plague Bearer` → `Plague Nova`)**
  - **0 trampas** · **Velo (`Shroud`)** opcional para sigilo/movilidad
  - **Enfoque:** **Full DPS de Veneno Rápido + Veneno Necrótico**, manteniendo solo **`Mindful Awareness`** y **`Shadewalk`** como utilidad/defensa mínima en el árbol.
- **Estado de partida (Acto 1 — 0 reembolsos necesarios):**
  - Parte exactamente desde tus **9 nodos iniciales ya asignados**: `Attack Damage` ×4 (`10364`, `42857`, `7576`, `33866`) → **`Manos Ágiles / Nimble Hands`** (`49220`) → `Attack Damage` (`36778`) → **`Puntos Débiles / Weak Points`** (`36479`) → `Attack Damage` (`12925`) → `+5 Destreza` (`61196`).

---

## 2. Mecánica Central: Por qué `Lethal Venom` + Veneno Rápido + Menos Duración

1. **El Veneno Necrótico no tiene límite de cargas:** A diferencia del veneno normal, puedes acumular **infinitos Venenos Necróticos simultáneos** en un objetivo, y su duración con `Lethal Venom` es **fija de 16 segundos (no escalable)**.
2. **Qué hace `Lethal Venom` (Ascendencia Assassin):**
   - Tus venenos (incluidos todos los Venenos Necróticos) hacen daño **`30%` más rápido**.
   - Solo puedes tener `1` veneno normal (no-necrótico) a la vez en un objetivo.
   - **Cuando ese veneno normal expira**, tiene **`50%` de probabilidad de reaplicarse como Veneno Necrótico durante 16 segundos fijos**.
3. **Por qué NO subir duración y SÍ buscar `Faster Poison` + Menos Duración:**
   - Subir duración alarga el veneno normal y retrasa la generación de Venenos Necróticos sin subir el DPS.
   - Al acumular **`+92%` daño de veneno más rápido** (`30%` `Lethal Venom` + `40%` de los 8 nodos `Faster Poison` + `22%` de `Fast Acting Toxins`) y **acortar la duración del veneno normal** (`Building Toxins` `-20%` + `Aflicción veloz I` `-20%`):
     - El veneno normal **expira rapidísimo**, disparando continuamente múltiples **Venenos Necróticos de 16 segundos fijos** (que NO se ven acortados).
     - Cada Veneno Necrótico hace su daño **`+92%` más rápido** (casi el doble de DPS por carga).
4. **Sinergias clave del árbol:**
   - **No llevar `Stacking Toxins`:** solo añade `+1` veneno *normal* (que `Lethal Venom` bloquea) y resta `-20%` Magnitud gratis.
   - **`Building Toxins`:** sí se toma por `1` punto (pegado a 3 nodos seguidos de `Faster Poison`) por su **`-20%` duración del veneno normal**.
   - **`Low Tolerance` (`+60%` Magnitud en objetivos no envenenados):** explosión instantánea de daño en el primer golpe y limpieza.
   - **`Instilled Venom`:** `10%` de probabilidad de aplicar **Marchitar (`Wither`)** al golpear **por cada Veneno Necrótico** en el jefe (llega a aplicar *Wither* de forma constante sin gastar Espíritu en Endgame).
   - **`Agonising Calamity`:** **`+40%` Daño de Caos** pasivo mientras tengas activo **Heraldo de la Plaga (`Herald of Plague`)**.

---

## 3. Orden Exacto del Árbol Pasivo por Actos (`118/118` pts + `8/8` Ascendencia)

### Acto 1 *(Puntos 10 → 20)* — Base de aguante, agilidad y salida hacia el veneno
1. **Pts 10–11 (+2):** **`Mindful Awareness`** *(arco de abajo a la derecha desde `Manos Ágiles`)* → `+36%` Evasión y Escudo de Energía.
2. **Pts 12–13 (+2):** **`Shadewalk`** → `+4%` Velocidad de Movimiento + `15%` Regen de Maná.
3. **Pts 14–15 (+2):** **`Careful Planning`** *(desde tu `+` verde `61196`)* → `+8%` Skill Speed + `15%` Cooldown Recovery.
4. **Pts 16–20 (+5):** Sal **recto hacia la derecha** desde `61196` por la carretera de atributos rumbo a `Leeching Toxins`.

### Acto 2 *(Puntos 21 → 41 · Ascendencia 2/8)* — Nace el combo `Lethal Venom`
- **Prueba de Ascendencia #1 (2/8):** **`Lethal Venom`** *(prioridad absoluta)*.
5. **Pts 21–26 (+6):** Cierras **`Leeching Toxins`** *(pasa por tu primer `Faster Poison 5%` + **`+30%` Magnitud de Veneno** + `3%` Vida al matar envenenados)*.
6. **Pts 27–33 (+7):** Bajas a **`Low Tolerance`** *(pasa por `Faster Poison 5%` + **`+60%` Magnitud** en objetivos no envenenados)*.
7. **Pts 34–41 (+8):** **`Crippling Toxins`** *(pasa por `Faster Poison 5%` + **`+25%` Magnitud** + `Maim`)*.

### Acto 3 *(Puntos 42 → 57 · Ascendencia 4/8)* — Aceleración del ciclo Necrótico
- **Prueba de Ascendencia #2 (4/8):** **`Reaper's Touch`** *(`15% MORE Damage` vs Raros y Jefes + stacks)*.
8. **Pts 42–48 (+7):** Clúster superior de **`Faster Poison ×2`** (`+10%` más rápido).
9. **Pts 49–57 (+9):** Borde derecho extremo: **3 nodos seguidos de `Faster Poison`** (`+15%` más rápido) + **`Building Toxins`** (`-20%` duración del veneno normal).
   - *En este punto ya alcanzas **`+70%` Faster Poison** (`30%` Ascendencia + `40%` árbol).*

### Acto 4 / Interludios *(Puntos 58 → 88 · Ascendencia 6/8)* — `+92%` Faster total + `Wither` automático
- **Prueba de Ascendencia #3 (6/8):** **`Soul Collector`** *(Killstreak + recuperación de Vida y Maná al matar)*.
10. **Pts 58–71 (+14):** **`Fast Acting Toxins`** *(con sus 2 nodos previos suma **`+22%` Damaging Ailments faster** → **`+92%` total**)*.
11. **Pts 72–79 (+8):** **`Deterioration`** *(**`+20%` Damaging Ailment Magnitude** + protección contra ailments)*.
12. **Pts 80–88 (+9):** **`Instilled Venom`** *(aplica **`Wither`** al golpear por cada Veneno Necrótico)* + **`Necrosectomy`** *(1 punto)*.

### Endgame / Mapas *(Puntos 89 → 118 · Ascendencia 8/8)* — Multiplicadores finales
- **Prueba de Ascendencia #4 (8/8):** **`Marked for Death`** *(otorga **Marca del Asesino / `Assassin's Mark`** para jefes)*.
13. **Pts 89–94 (+6):** **`Agonising Calamity`** *(**`+40%` Daño de Caos** con Heraldo de la Plaga)*.
14. **Pts 95–99 (+5):** **`Vile Wounds`** (+2) + **`Wasting`** (+3) → **`+63%` Daño con golpes a enemigos con Ailments**.
15. **Pts 100–104 (+5):** **`Killer Instinct`** (+3) + **`Tenfold Attacks`** (+2) → `+40%`/`+60%` Attack Damage + Attack Speed.
16. **Pts 105–118 (+14):** **`Pure Chaos`** (+10, `+11%` Extra Caos) + **`Distant Dreamer`** (+4, `+5%` Extra Caos + `+10%` Res. Caos).
- **Notable instilado en el Amuleto:** **`Spaghettification`** (`+29%` Daño de Caos, `+3%` Velocidad de Movimiento, `+13` a todos los atributos).
- **Atributos en los `+` de viaje:** Prioriza **Destreza** para dagas/gemas, luego **Inteligencia** para gemas de Caos/`Danza Fantasmal`, y **Fuerza** solo donde falte para alguna gema roja.

---

## 4. Progresión de Gemas Activas, Espíritu y Asistencia por Actos

> **Nombres oficiales exactos en español (PoE2DB) ↔ inglés:**
> - `Bursting Plague` → **`Plaga pustulosa`** *(Grado 2, Nivel 16 / Acto 2)*
> - `Deadly Poison` → **`Veneno mortífero I / II`**
> - `Swift Affliction` → **`Aflicción veloz I`** *(mantener Grado I por el `-20%` menos duración)*
> - `Rapid Attacks` → **`Ataques rápidos I / II`**
> - `Comorbidity` → **`Comorbilidad`** *(Grado 1)*
> - `Magnified Area` → **`Área magnificada I / II`**
> - `Plague Bearer` → **`Portador de la Plaga`** *(30 Espíritu)*
> - `Herald of Plague` → **`Heraldo de la Plaga`** *(30 Espíritu, Gema Espíritu Nvl 8 / Personaje Nvl 26)*
> - `Withering Presence` → **`Presencia Marchita`** *(30 Espíritu, Gema Espíritu Nvl 4 / Personaje Nvl 10)*
> - `Ghost Dance` → **`Danza Fantasmal`** *(30 Espíritu, Gema Espíritu Nvl 4 / Personaje Nvl 10)*

### Acto 1 *(Gemas de Asistencia Grado 1)*
- **Golpe de Víbora (`Viper Strike`)** *(2–3 huecos)*:
  1. **Corrosión (`Corrosion`)**
  2. **Veneno Intensificado (`Escalating Poison`)**
  3. *(3.er hueco)*: **Ataques rápidos I (`Rapid Attacks I`)**
- **Salva Pestilente (`Pestilent Volley`)** *(Gema Nvl 3, 2–3 huecos)*:
  1. **Área magnificada I (`Magnified Area I`)**
  2. **Aceleración (`Acceleration`)** o **Perforar (`Pierce`)**
- **Velo (`Shroud`)** *(opcional)*: **Ocultar (`Conceal`)**
- **Espíritu (30):** **`Portador de la Plaga` (`Plague Bearer`, 30)** + **Área magnificada I** *(si no está repetida)*.

### Acto 2 *(Gemas Grado 2 + Ascendencia #1 `Lethal Venom`)*
> **Cambio clave al sacar `Lethal Venom`:** Quita `Veneno Intensificado` de Golpe de Víbora y pon `Veneno mortífero I` + `Aflicción veloz I`.

- **Golpe de Víbora (`Viper Strike`)** *(3–4 huecos)*:
  1. **Veneno mortífero I (`Deadly Poison I`)**
  2. **Aflicción veloz I (`Swift Affliction I`)** *(+30% MORE Magnitud y -20% duración para ciclar `Lethal Venom`)*
  3. **Corrosión (`Corrosion`)**
  4. *(4.º hueco)*: **Ataques rápidos I (`Rapid Attacks I`)**
- **Salva Pestilente (`Pestilent Volley`)** *(3 huecos)*:
  1. **Área magnificada I (`Magnified Area I`)**
  2. **Plaga pustulosa (`Bursting Plague`, Grado 2)**
  3. **Aceleración (`Acceleration`)**
- **Espíritu (30 → 60 con amuleto/pechera):**
  - **`Portador de la Plaga` (30)** + **Área magnificada / Plaga pustulosa**
  - *(Con 60 Espíritu)*: suma **`Presencia Marchita` (`Withering Presence`, 30)** *(o `Danza Fantasmal` si necesitas más defensa)*.

### Acto 3 *(Gemas Grado 2–3 + `Heraldo de la Plaga` a Nivel 26)*
- **Espíritu (60 → 90):**
  1. **`Portador de la Plaga` (30)** → **Área magnificada I/II** + **Plaga pustulosa**
  2. **`Heraldo de la Plaga` (`Herald of Plague`, 30)** *(Gema Espíritu Nvl 8 / Nvl 26)* → propaga el veneno al matar y recarga `Portador de la Plaga` casi al instante.
  3. *(Con 90 Espíritu)*: **`Presencia Marchita` (30)**.
- **Golpe de Víbora (`Viper Strike`)** *(4 huecos)*: **Veneno mortífero I** + **Aflicción veloz I** *(quédate en Grado I)* + **Ataques rápidos I** + **Corrosión**.
- **Salva Pestilente (`Pestilent Volley`)** *(3–4 huecos)*: **Área magnificada I/II** + **Aceleración** + **Infusión de Caos (`Chaos Infusion`)** / **Proyectiles Viciosos (`Vicious Projectiles`)** + **Combate Cercano / Efecto Concentrado**.

### Acto 4 / Interludios → Endgame / Mapas *(4–5 huecos · Gemas Grado 3–4)*
- **Golpe de Víbora (`Viper Strike` — Jefes, 5 enlaces):**
  1. **Veneno mortífero II (`Deadly Poison II`, Grado 4)** *(+100% MORE Magnitud de Veneno)*
  2. **Aflicción veloz I (`Swift Affliction I`)** *(+30% MORE Magnitud, -20% duración)*
  3. **Ataques rápidos I/II (`Rapid Attacks`)** *(evita III si penaliza demasiado el daño base)*
  4. **Corrosión (`Corrosion`)**
  5. **Comorbilidad (`Comorbidity`)** *(-30% duración adicional para apilar más Venenos Necróticos)* **o Infusión de Caos / Combate Cercano**
- **Salva Pestilente (`Pestilent Volley` — Limpieza, 4–5 enlaces):**
  1. **Área magnificada II**
  2. **Plaga pustulosa (`Bursting Plague`)** *(si no está en `Portador` o `Heraldo`)*
  3. **Aceleración (`Acceleration`)**
  4. **Proyectiles Viciosos (`Vicious Projectiles`)** / **Infusión de Caos**
  5. **Efecto Concentrado (`Concentrated Effect`)** o **Perforar (`Pierce`)**
- **Marca del Asesino (`Assassin's Mark`)** *(gratis por `Marked for Death`, solo contra jefes)*: **Persistencia (`Persistence`)** o **Ingenio (`Ingenuity`)**.
- **Espíritu Final (90 Espíritu):**
  1. **`Portador de la Plaga` (30)**
  2. **`Heraldo de la Plaga` (30)** *(activa `+40%` Caos de `Agonising Calamity`)*
  3. **`Danza Fantasmal` (`Ghost Dance`, 30)** *(ya que **`Instilled Venom`** en el árbol aplica *Wither* al golpear y te permite soltar `Presencia Marchita`)*.

---

## 5. Prioridades de Equipo durante la Campaña y Endgame

1. **Dagas (prioridad #1 absoluta):** El veneno escala del daño físico/caos base del golpe. Cambia o craftea dagas cada 3–5 niveles buscando **daño físico plano, `% daño físico`, daño caos y velocidad de ataque**, e incrusta **Runas de Hierro (`+20% Physical Damage`)**.
2. **Botas:** Busca siempre **Velocidad de Movimiento** (`+10%–15%` en Acto 1, `+20%–35%` en Acto 2–Endgame).
3. **Amuleto / Pechera:** Busca **`+Espíritu`** para llegar a `60` en Acto 2 y `90` en Acto 3–Endgame, más **Vida, Resistencias y `+Nivel a habilidades de Caos / Proyectiles / Cuerpo a cuerpo`**.
4. **Defensas en armadura:** Base híbrida **Evasión + Escudo de Energía** (para aprovechar `Mindful Awareness` y `Danza Fantasmal`), Vida Máxima y capar Resistencias Elementales (`75%`).
5. **Prioridad de Gemas sin Tallar y Orbes de Joyero:** Sube siempre primero `Golpe de Víbora` y luego `Salva Pestilente`; usa tu primer Orbe de Joyero Menor y Mayor siempre en `Golpe de Víbora`.

---

## 6. Resumen de Estadísticas Finales del Árbol Endgame (`118/118` pts + `8/8` Assassin)

- **Veneno más rápido:** **`+70%` Poison faster + `+22%` Damaging Ailments faster = `+92%` total**
- **Veneno Necrótico:** `50%` de reaplicar Veneno Necrótico de **16s fijos sin límite de cargas** (`Lethal Venom`) + **`-20%` duración del veneno normal** (`Building Toxins`)
- **Magnitud de Veneno / Ailments:** **`+135%` Poison + `+38%` Damaging Ailments + `+20%` Ailments = `+193%` total** (**`+253%`** en el primer golpe con `Low Tolerance`)
- **Daño de Caos:** **`+91%` base + `+40%` con Heraldo de la Plaga (`Agonising Calamity`) = `+131%`**, más **`+16%` Damage as Extra Chaos** (`Pure Chaos` + `Distant Dreamer`)
- **Daño de Ataque / Golpe:** **`+76%` Attack Damage** (+`40%`/`60%` `Killer Instinct`) + **`+63%` Daño contra enemigos con Ailments** (`Vile Wounds` + `Wasting`)
- **Velocidad:** **`+16%` Skill Speed**, **`+7%` (+`6%`) Attack Speed**, **`+7%` Movement Speed**
- **Sinergias Necróticas:** `10%` chance de **`Wither`** al golpear por cada Veneno Necrótico (`Instilled Venom`), `+15%` Impale Magnitude por Veneno Necrótico (`Necrosectomy`)
- **Defensas base del árbol:** `+48%` Evasión, `+48%` Escudo de Energía máximo, `3%` Vida al matar envenenados (`Leeching Toxins`), `1%` Vida/Maná al matar (`Soul Collector`), inmunidad a recibir un segundo ailment dañino simultáneo (`Deterioration`)

---

## 7. Códigos Importables para el Planificador Local (`web/index.html`)

Para abrir cualquiera de las dos versiones en tu planificador interactivo: abre **`web/index.html`**, ve a la pestaña **`🤖 Compartir con IA`**, pega el código en **`Importar`** y pulsa **Importar**.

### A) Progreso Acto 1–2 (`24` puntos — desde tus 9 nodos actuales + `Mindful Awareness` + `Shadewalk` + `Faster Poison` + `Leeching Toxins`)
```text
eyJ2IjoxLCJjIjo0LCJhIjoiU2hhZG93MSIsImwiOjI5LCJxIjo0LCJhbSI6MCwibSI6WyI0NDY4MyIsIjEwMzY0IiwiNDI4NTciLCI3NTc2IiwiMzM4NjYiLCI0OTIyMCIsIjM2Nzc4IiwiMzY0NzkiLCIxMjkyNSIsIjYxMTk2IiwiMjEzMzYiLCI2Mjk4NCIsIjE1OTc1IiwiNDgxOTgiLCI1NjA0NSIsIjExNjA0IiwiMTcwODgiLCIxNjM4NyIsIjI0OTU4IiwiNDE4NzciLCIzMzQ2MyIsIjQ1MzA0IiwiNjA3OCIsIjYxMTE5IiwiNjM0MzEiXSwiczEiOltdLCJzMiI6W10sImFzIjpbIjUxNjIiXSwiYWMiOnsiMTE2MDQiOiIxNDkyNyIsIjE2Mzg3IjoiMTQ5MjciLCIxNzA4OCI6IjE0OTI3IiwiMjQ5NTgiOiIxNDkyNyIsIjMzNDYzIjoiMTQ5MjciLCI0MTg3NyI6IjE0OTI3IiwiNTYwNDUiOiIxNDkyNyIsIjYxMTk2IjoiMTQ5MjcifSwidmMiOnt9LCJhbiI6bnVsbCwibWV0YSI6eyJuIjoiU29tYnJhIEZ1bGwgRFBTIFZlbmVubyBSw6FwaWRvICsgQ2FyZ2FzIChBY3RvIDEtMikiLCJzayI6IkdvbHBlIGRlIFbDrWJvcmEgKENvcnJvc2nDs24gKyBWZW5lbm8gSW50ZW5zaWZpY2FkbykgKyBTYWx2YSBQZXN0aWxlbnRlIiwiZyI6ImZ1bGxfYnVpbGQiLCJudCI6IiJ9fQ
```

### B) Árbol Endgame Definitivo (`118/118` pasivos + `8/8` Assassin `Lethal Venom` + `+92%` Faster Poison + Amuleto `Spaghettification`)
```text
eyJ2IjoxLCJjIjo0LCJhIjoiU2hhZG93MSIsImwiOjk1LCJxIjoyNCwiYW0iOjgsIm0iOlsiNDQ2ODMiLCIxMDM2NCIsIjQyODU3IiwiNzU3NiIsIjMzODY2IiwiNDkyMjAiLCIzNjc3OCIsIjM2NDc5IiwiMTI5MjUiLCI2MTE5NiIsIjIxMzM2IiwiNjI5ODQiLCIxNTk3NSIsIjQ4MTk4IiwiMTQ3MjUiLCIzNDIzMyIsIjU2MDQ1IiwiMTE2MDQiLCIxNzA4OCIsIjE2Mzg3IiwiMjQ5NTgiLCI0MTg3NyIsIjMzNDYzIiwiNDUzMDQiLCI2MDc4IiwiNjExMTkiLCI2MzQzMSIsIjQ5OTk2IiwiMzIxODMiLCIxMjI1MyIsIjE0NjU4IiwiMjI1MTciLCIzMjg5NiIsIjQyOTU5IiwiMjY1OTgiLCIzMjcwMSIsIjI5NTE3IiwiNjUwMDkiLCIzNTY0NCIsIjQ1MTkzIiwiNDA4MyIsIjQzNjc3IiwiNTE3NDEiLCI1NjU1IiwiMTIyMzciLCI2NDY2NyIsIjQ0MzYwIiwiNTg5MTUiLCI0MDQ2MiIsIjQxMDE3IiwiMTQyNjIiLCIxNTY3MSIsIjE0MjY3IiwiMjg5NzYiLCIyMzM3NCIsIjI1MDAiLCI2MDMwIiwiMTU5ODYiLCI2MDUwNSIsIjI4MDUwIiwiMjEyODAiLCIzMDA0NyIsIjE4ODgyIiwiMjY3ODYiLCI0MjI1MCIsIjE2NDg0IiwiMTg5MjMiLCI2MTk3NiIsIjM2Mjk4IiwiODUxMCIsIjEzMDMwIiwiNTUiLCIyNDkyMiIsIjM0MjAxIiwiMjA5NTIiLCIxNzcwMiIsIjI3MjYyIiwiNDkxMTAiLCI1NDc0NiIsIjE0MzQzIiwiMTY3MDUiLCI0MjM3OSIsIjM0NjMiLCI0MzI4IiwiMzkxMDUiLCIzMjk4NCIsIjMzMzg3IiwiMzM3NTUiLCI1NTk4MiIsIjQ4NzczIiwiMjc3MDUiLCIyNTgyIiwiNTY4NDciLCIyODgzNSIsIjQzMDg4IiwiMTk4MDgiLCIzMDY5NSIsIjQwOTE4IiwiMTc3MyIsIjUxMjEzIiwiNDI3NTAiLCIzNzY5MSIsIjU2NDUzIiwiNTA2MzUiLCIyNTk3MSIsIjU3ODIxIiwiMzE3NjUiLCI1OTUzOCIsIjQ3OTc2IiwiMTQ0NDYiLCI1ODAyMiIsIjUxODYiLCI2ODAwIiwiMzI0MzgiLCI1NTE0OSIsIjQxODg2IiwiOTY2MyIsIjE5MzU5IiwiNTIyNDUiXSwiczEiOltdLCJzMiI6W10sImFzIjpbIjUxNjIiLCI0MjU5NiIsIjIyMDUwIiwiNDkxNTkiLCIxMjc5OSIsIjM2NDYwIiwiMjkzMDciLCIzMzIxNSIsIjIwMTU5Il0sImFjIjp7IjI1ODIiOiIxNDkyNyIsIjM0NjMiOiIxNDkyNyIsIjQzMjgiOiI1NzAyMiIsIjExNjA0IjoiNTcwMjIiLCIxMjI1MyI6IjU3MDIyIiwiMTQyNjIiOiI1NzAyMiIsIjE0MjY3IjoiMjYyOTciLCIxNDQ0NiI6IjU3MDIyIiwiMTQ2NTgiOiIxNDkyNyIsIjE1NjcxIjoiMTQ5MjciLCIxNjM4NyI6IjI2Mjk3IiwiMTY0ODQiOiIyNjI5NyIsIjE2NzA1IjoiMTQ5MjciLCIxNzA4OCI6IjE0OTI3IiwiMTc3MDIiOiI1NzAyMiIsIjE4ODgyIjoiMTQ5MjciLCIxODkyMyI6IjE0OTI3IiwiMjA5NTIiOiIxNDkyNyIsIjIxMjgwIjoiMTQ5MjciLCIyNDkyMiI6IjE0OTI3IiwiMjQ5NTgiOiIxNDkyNyIsIjI2NTk4IjoiMjYyOTciLCIyNjc4NiI6IjU3MDIyIiwiMjc3MDUiOiIyNjI5NyIsIjI4MDUwIjoiNTcwMjIiLCIyOTUxNyI6IjU3MDIyIiwiMzAwNDciOiIyNjI5NyIsIjMxNzY1IjoiMTQ5MjciLCIzMjE4MyI6IjE0OTI3IiwiMzI3MDEiOiIxNDkyNyIsIjMzNDYzIjoiMTQ5MjciLCIzNDIwMSI6IjI2Mjk3IiwiNDEwMTciOiIxNDkyNyIsIjQxODc3IjoiNTcwMjIiLCI0MjI1MCI6IjE0OTI3IiwiNDIzNzkiOiIyNjI5NyIsIjQ3OTc2IjoiMTQ5MjciLCI0ODc3MyI6IjE0OTI3IiwiNDk5OTYiOiIyNjI5NyIsIjUxNzQxIjoiMjYyOTciLCI1NjA0NSI6IjE0OTI3IiwiNTc4MjEiOiI1NzAyMiIsIjU5NTM4IjoiMjYyOTciLCI2MDUwNSI6IjE0OTI3IiwiNjExOTYiOiIxNDkyNyIsIjYxOTc2IjoiNTcwMjIiLCI2NTAwOSI6IjE0OTI3In0sInZjIjp7fSwiYW4iOiIzNDQ3MyIsIm1ldGEiOnsibiI6IlNvbWJyYSBBc3Nhc3NpbiBMZXRoYWwgVmVub20gKzkyJSBGYXN0ZXIgKEZ1bGwgRFBTIE5lY3LDs3RpY28pIiwic2siOiJHb2xwZSBkZSBWw61ib3JhIChWZW5lbm8gTW9ydGFsICsgQWZsaWNjacOzbiBWZWxveiArIENvcnJvc2nDs24gKyBBdGFxdWVzIFLDoXBpZG9zKSArIFNhbHZhIFBlc3RpbGVudGUgKyBIZXJhbGRvIGRlIGxhIFBsYWdhIiwiZyI6ImZ1bGxfYnVpbGQiLCJudCI6IiJ9fQ
```
