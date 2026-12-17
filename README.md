# Path of Exile 2 — Full Build Planner

Planificador completo de builds para **Path of Exile 2** en aplicación de escritorio (Electron), con cálculo de DPS/defensas estilo PoB, constructor de gemas y equipamiento con validación no bloqueante, memoria persistente multi-build y sincronización automática con servidores oficiales de Grinding Gear Games (GGG).

---

## Descarga Directa (Windows `.exe` compilado en GitHub)

No necesitas instalar Node.js ni compilar nada en tu PC. Descarga la última versión compilada directamente desde **Releases**:

👉 **[Descargar última versión (.exe) en GitHub Releases](https://github.com/El-Ronin/poe2-build-planner/releases/latest)**

Tienes dos formatos disponibles en cada Release:
- **`PoE2-Build-Planner-Portable-*.exe`**: Ejecutable portátil (abre directo sin instalar).
- **`PoE2-Build-Planner-Setup-*.exe`**: Instalador clásico de Windows (crea acceso directo en el Escritorio y Menú Inicio).

> **Memoria persistente:** Tus builds, etapas, sesión activa y caché de parches se guardan automáticamente en `AppData\Roaming` fuera del ejecutable, por lo que actualizar a un `.exe` más reciente conserva todas tus builds.

---

## Características Principales

- **🌳 Árbol Pasivo Oficial de PoE 2**: Soporte completo de Set de Armas I y II, Ascendencias, Instilar Amuleto, nodos de atributos elegibles y variantes.
- **💎 Constructor de Gemas de Habilidad, Espíritu y Asistencia**: Hasta 9 ranuras + habilidades otorgadas automáticamente por árbol/ascendencia/equipo, 2–5 huecos de asistencia, grados (`I / II / III`), requisitos acumulados de atributos y reserva exacta de Espíritu por Set I / Set II.
- **⚔️ Ítems en Modo Dual (`Prioridades #1..#N` + `Ítem Específico`)**: Armas Set I/II, Armaduras, Joyería (incluyendo 3.er anillo de *Ritualist*), Frascos, Talismanes (Charms), Runas/Núcleos de Alma y Joyas del Árbol.
- **🔴 Validación No Bloqueante (Puntos Rojos `●`)**: Puedes equipar o asignar cualquier elemento en cualquier orden; si falta Fuerza/Destreza/Inteligencia, Nivel, Espíritu, Arma o se excede un límite de afijos, aparece un punto rojo (`●`) con el diagnóstico exacto al pasar el mouse.
- **📈 Simulador PoB & Vista Completa Integrada**: Calcula Atributos, Defensas, Resistencias vs `75%`, EHP, DPS de Golpe, **Veneno** y **Veneno Necrótico de 16s fijos (`Lethal Venom`)**, con comparativa Set I vs Set II y múltiples etapas por build (`Acto 1–2 → Endgame`).
- **🗂️ Memoria Persistente & Cambio Rápido entre Builds**: Selector rápido superior (`🗂️`), interruptor **`✏️ Edición` / `👁️ Solo Vista`** y gestor `🗂️ Mis Builds`.
- **🔄 Actualizador de Parches Oficiales (Solo Dominios GGG)**: Consulta únicamente `pathofexile.com`, `es.pathofexile.com` y `github.com/grindinggear/poe2-skilltree-export`, detectando automáticamente qué elementos de tu build cambiaron en el parche.
- **🤖 Códigos `v:2` Generables por Código (Retrocompatible `v:1`)**: Formato Base64URL JSON abierto e importable junto con guía Markdown `.md` y `.json`.

---

## Flujo de Desarrollo y Auditoría Local (Sin Compilar `.exe`)

Para probar o auditar cambios de código localmente sin compilar:

1. Instala dependencias una sola vez:
   ```powershell
   npm install
   ```
2. Ejecuta en modo **Dev / Debug** (con `F12` para DevTools, `F5` para recargar código al instante y botón `🛠️ DEV` de auto-auditoría):
   ```powershell
   npm run dev
   ```
   *(O usando `Iniciar_Dev_Debug.bat` / el acceso directo de escritorio `PoE2 Planner (Dev - Debug).lnk`).*
3. Ejecuta la suite de pruebas automatizadas:
   ```powershell
   npm test
   ```
4. Al hacer `git push` a la rama `main` (o subir un tag `v*`), el workflow `.github/workflows/build-windows-exe.yml` ejecuta las pruebas en GitHub Actions, compila automáticamente ambos `.exe` en Windows y los publica en **GitHub Releases**.
