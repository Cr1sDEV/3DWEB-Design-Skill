# 3DWEB

Skill en español para **Codex y Antigravity**. Diseña sitios web por rubro, tiendas, configuradores, scroll cinematográfico 3D, recorridos guiados por pasos (1→4) e inspección de piezas al tocarlas. El 3D es opcional. Funciona con el stack del proyecto, incluido HTML sin framework.

## Dos formas de usar 3DWEB

[![Sonda con ondas de tinta sobre papel y un sol naranja](examples/sonda/sonda.png)](examples/sonda/index.html)

**Sonda · dirección visual y movimiento.** Abre [examples/sonda/index.html](examples/sonda/index.html) en la copia local del repositorio. Cambia de pieza, pulsa «Escuchar» y pausa el fondo mientras suena el audio. Los trazos de Canvas, la tipografía y el color forman un cartel interactivo. La demo usa los [efectos CSS de la skill](skills/3dweb/assets/motion.css) y respeta la preferencia de movimiento reducido.

[![Demo Rama con la lámpara encendida en acabado musgo, control de giro y selector de color](examples/rama/rama.png)](examples/rama/index.html)

**Rama · producto en 3D.** Abre [examples/rama/index.html](examples/rama/index.html) desde la copia local del repositorio. Arrastra la lámpara, cambia el acabado y enciéndela. «Vista inicial» recupera el ángulo sin perder tu selección. También puedes usar el teclado. La geometría de revolución se proyecta en Canvas y la iluminación es simulada. Ambas demos funcionan sin servidor ni red.

## Cómo se adapta al proyecto

La [guía de estilo](skills/3dweb/references/estilo.md) y la [guía de oficio anti-IA](skills/3dweb/references/oficio.md) ofrecen siete direcciones que se adaptan al contenido junto con reglas concretas para erradicar estética de plantilla IA (paleta 60/30/10 en neutros teñidos, emparejamiento display/cuerpo/mono tabular, ritmo editorial sin muros de tarjetas ni copy cliché) y la base opcional [craft.css](skills/3dweb/assets/craft.css) con 6 presets de estudio calibrados en WCAG AA+ en modo claro y oscuro (`[data-craft-preset="editorial|estudio|clinica|industrial|boutique|saas"]`) y primitivos de oficio (`[data-craft-page]`, `[data-craft-display]`, `[data-craft-split]`, `[data-craft-media]`, `[data-craft-overlay]`, `[data-craft-field]`, `[data-craft-table]`, `[data-craft-spec-list]`, `[data-craft-index]`, `[data-craft-grain]`).

La [guía de movimiento](skills/3dweb/references/movimiento.md) vincula cada transición a una acción. Incluye fondos por capas, cambios de ambiente, patrones generativos, diálogo, selección, espera y confirmación. El recurso opcional [motion.css](skills/3dweb/assets/motion.css) ofrece barrido para la acción principal, subrayado de enlaces, flechas direccionales, respuesta al pulsar, contraste progresivo al scroll (`[data-scroll-header]`), tipografía con profundidad Z (`[data-depth-stage]`), comparador Antes/Después (`[data-before-after]`), dock flotante seguro (`[data-sticky-dock]`), FAQ nativo (`[data-faq-item]`), abanico de tarjetas (`[data-fanned-deck]`) y columna destacada (`[data-compare-col]`).

Para encargos comerciales e interactivos, la skill añade [encargo](skills/3dweb/references/encargo.md) (`empresa` o `propio`), [tienda](skills/3dweb/references/tienda.md) (`tienda`, `checkout`, `seo`), [conversion](skills/3dweb/references/conversion.md) (metáfora de apertura, prueba interactiva, precios/ROI y guardrails), [componentes](skills/3dweb/references/componentes.md) (43 patrones evaluados: `Magnet`, `Staggered/Flowing/Infinite Menu`, `Lanyard`, `Tilted/Reflective Card`, `Orbit Images`, `Accordion Gallery`, `Peek Rating`, `Bell Toggle`, `Masked Heading`, `Swarm Cursor`, carruseles 3D, `Dome Gallery`, `Model Viewer`, `Option Wheel`, `Border Glow`, `Specular`, `autoTabs`, `Feedback Widget`, `Snow Cap`, `codeSlots`, `tearTicket`, `foldSend`, `signalOrb`, `rubberSegment`, `spotlightGrid`, `scrollStack`, loops SVG y fondos WebGL), 25 [rubros](skills/3dweb/references/rubros.md) (incluye `electronica`, `cosmetica`, `gastronomia`, `salud`, `musica`, `inmobiliaria`, `clinica`, `restaurante`, `fitness`, `automocion`, `bodas`, `legal` y `saas`), 18 [casos](skills/3dweb/references/casos.md) de referencia (incluye `silencio`, `abdulsamad`, `fuego-rosa`, `panaderia`, `eugenetkv`, `healthus`, `rebellion`, `malva`, `twokeys`, `furrow`, `aura`, `halvo` y `nonna`), [scroll](skills/3dweb/references/scroll.md) cinematográfico 3D y [pasos](skills/3dweb/references/pasos.md) (`Paso 1 → 2 → 3 → 4`) con transiciones interrumpibles e inspección reversible de piezas. Incluye utilidades ES module opcionales: [scroll-scene.mjs](skills/3dweb/assets/scroll-scene.mjs), [step-scene.mjs](skills/3dweb/assets/step-scene.mjs), [inspect-parts.mjs](skills/3dweb/assets/inspect-parts.mjs) (`partPicker`, `onTap`, `findPartId`, `findPartNode`, `partHighlighter`, `framePart`, `projectAnchors`, `explodeParts`, `partInspector`), [studio-3d.mjs](skills/3dweb/assets/studio-3d.mjs) (`createStudio`, `createStudioEnvironment`, `createOrbitViewer`, `roundedSlab`, `recessedFrame`, `bevelBox`, `latheProfile`, `extrudeProfile`, `tubeArc`, `instanceTransforms`, `pbrMaterial`, `surfaceTextures`, `canvasTexture`, `contactShadow`, `measureBounds`, `groundObject`, `fitDistance`, `auditScene`, `disposeObject`, `renderStats`), [models-3d.mjs](skills/3dweb/assets/models-3d.mjs) (`MODEL_PRESETS`, `createArchetype`, `craftElectronics`, `craftVessel`, `craftLeatherBag`, `craftKeydeck`), [stage-choreo.mjs](skills/3dweb/assets/stage-choreo.mjs) (`revealChars`, `milestoneTrack`, `steppedDrawer`, `sheetObserver`, `frameScrub`, `columnParallax`, `scrollSpine`) y [ui-kit.mjs](skills/3dweb/assets/ui-kit.mjs) (28 primitivos, incluido `assets/ui/conversion.mjs`: `circularCarousel`, `codeSlots`, `rubberSegment`, `spotlightGrid`, `scrollStack`, `foldSend`, `tearTicket`, `signalOrb`, `targetReticle`, `localBag`, `viewFilter`, `optionWheel`, `edgeGlow`, `autoTabs`, `accordionGallery`, `peekRating`, `bellToggle`, `staggeredDrawer`, `tiltedCard`, `magnetPull`, `dialogLightDismiss`, `inViewPause`, `beforeAfter`, `billingSwitch`, `roiCalculator`, `stickyDock`, `slotPicker`, `scrollHeader`).

## Instalar

Necesitas Python 3.10 o posterior. Desde una terminal con Git ejecuta

```sh
git clone https://github.com/Cr1sDEV/3DWEB-Design-Skill.git
cd 3DWEB-Design-Skill
python install.py
python install.py --check
```

Si tu sistema usa `python3` o `py -3`, sustituye `python` en los comandos. El instalador usa la biblioteca estándar. Para instalar solo en un destino añade `--target codex`, `--target antigravity` o `--target workspace` (con `--workspace RUTA` opcional para instalar en `.agents/skills/3dweb` de un proyecto concreto).

| Agente | Carpeta de instalación | Invocación |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/3dweb` | `$3dweb` |
| [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/3dweb` | `/3dweb` |
| Proyecto local | `<proyecto>/.agents/skills/3dweb` | `$3dweb` / `/3dweb` |

Abre una conversación nueva si el agente aún no muestra la skill. En Antigravity CLI también puedes usar `/skills reload`. Para instalar manualmente copia la carpeta completa [skills/3dweb](skills/3dweb) a uno de esos destinos. El agente completará las dependencias al primer uso.

Para actualizar desde una copia anterior, ejecuta `git pull --ff-only` y después `python install.py --update`. Si hay diferencias o archivos obsoletos, el instalador mueve cada carpeta anterior de 3DWEB a `~/.3dweb/backups/` e imprime su ubicación. Si personalizaste la skill, recupera tus cambios desde esa copia. Las dependencias existentes se conservan.

## Qué pedirle

> $3dweb Diseña una web para un festival de música. Usa una composición de cartel, un fondo que cambie con el artista y transiciones distintas para comprar, explorar y volver. Debe funcionar con movimiento reducido.

> /3dweb Dale a mi estudio de arquitectura un estilo editorial. Aprovecha las imágenes existentes, ajusta tipografía y espacios y anima el paso entre proyectos. Evita el 3D.

> $3dweb Crea una ficha de producto para una lámpara. Quiero cambiar su acabado, encenderla y verla desde varios ángulos. Conserva la elección al restablecer la cámara. Debe funcionar con teclado y en móvil.

> /3dweb Mejora mi portafolio. El visitante debe poder explorar proyectos por categoría, abrir un caso y volver sin perder la posición. Respeta la tipografía de la marca.

> $3dweb Revisa el GLB del configurador y el tiempo de carga en móvil. Reduce el peso conservando los detalles visibles, compara las dos versiones y comprueba qué sucede si falla el visor.

## Especialistas bajo demanda (24)

En lugar de cargar manuales completos, [prepare.py](skills/3dweb/scripts/prepare.py) instala y consulta solo los especialistas pertinentes para cada fase (`mejorar-preguntas` portátil más 23 especialistas externos fijados por commit y SHA-256 en [sources.json](skills/3dweb/scripts/sources.json)):

| Categoría | Especialistas |
| --- | --- |
| **Encargo, diseño y oficio** | [mejorar-preguntas](skills/3dweb/scripts/mejorar-preguntas.md) (incluida), [refero-design](https://github.com/referodesign/refero_skill), [unslop](https://github.com/heydamir/unslop), [unslop-anything](https://github.com/erkamyaman/unslop-anything), [frontend-design](https://github.com/anthropics/skills), [emil-design-eng](https://github.com/emilkowalski/skills), [better-ui](https://github.com/jakubkrehel/skills), [better-layout](https://github.com/jakubkrehel/skills), [better-typography](https://github.com/jakubkrehel/skills) |
| **Conversión y calidad web** | [cro](https://github.com/coreyhaines31/marketingskills), [copywriting](https://github.com/coreyhaines31/marketingskills), [competitor-profiling](https://github.com/coreyhaines31/marketingskills), [seo](https://github.com/addyosmani/web-quality-skills), [accessibility](https://github.com/addyosmani/web-quality-skills), [core-web-vitals](https://github.com/addyosmani/web-quality-skills) |
| **Three.js y React** | [threejs-geometry](https://github.com/CloudAI-X/threejs-skills), [threejs-materials](https://github.com/CloudAI-X/threejs-skills), [threejs-lighting](https://github.com/CloudAI-X/threejs-skills), [threejs-animation](https://github.com/CloudAI-X/threejs-skills), [threejs-interaction](https://github.com/CloudAI-X/threejs-skills), [threejs-performance](https://github.com/CloudAI-X/threejs-skills), [threejs-asset-pipeline](https://github.com/CloudAI-X/threejs-skills), [threejs-react-three-fiber](https://github.com/CloudAI-X/threejs-skills), [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) |

Al empezar el encargo el agente ejecuta [prepare.py](skills/3dweb/scripts/prepare.py) con uno o varios enfoques (por ejemplo, `--focus tienda --rubro teclados`). Busca primero en su caché aislada `~/.3dweb/specialists` y después, en modo lectura, en las carpetas compartidas de Codex y Antigravity para reutilizar copias existentes sin duplicarlas. Las dependencias que falten se descargan solo en `~/.3dweb/specialists` (configurable con `D3WEB_SPECIALISTS_DIR`) para no contaminar el autodescubrimiento global de skills del agente.

Cada descarga pública requiere acceso a GitHub y se verifica con su commit y suma SHA-256. El preparador solo lee Markdown y conserva las instalaciones anteriores, incluidas las personalizadas. Con `--install` o `--check` devuelve código 1 si falta alguna dependencia; durante una consulta normal muestra las guías locales disponibles y avisa por `stderr` si algún especialista se omitió.

- `python install.py --offline` instala los archivos incluidos y reutiliza dependencias locales (sin descargas externas).
- `python install.py --check` comprueba la instalación (incluidos archivos huérfanos) y los 24 especialistas sin escribir ni conectarse.
- `python skills/3dweb/scripts/prepare.py --list` lista todos los valores válidos de `--focus`, `--propose`, `--rubro`, `--case` y especialistas.
- `python skills/3dweb/scripts/prepare.py --plan --react` muestra el enrutamiento de tareas a especialistas sin ejecutar descargas.
- `python skills/3dweb/scripts/prepare.py --offline --focus tienda --rubro teclados` muestra las secciones locales y los extractos disponibles sin escribir.
- `python skills/3dweb/scripts/prepare.py --offline --focus pasos` muestra la guía para recorridos discretos Paso 1→4 con transiciones interrumpibles.
- `python skills/3dweb/scripts/prepare.py --offline --propose tienda` propone 3 combinaciones (A · Recomendada, B · Expresiva, C · Ligera) para que el usuario elija antes de maquetar (`tienda`, `saas`, `portafolio`, `eventos`, `auth`, `lanzamiento`, `local`, `clinica`, `servicios`, `b2b`).
- `python skills/3dweb/scripts/prepare.py --section SKILL TEMA` lee una sección concreta de un especialista (`?` lista los títulos disponibles).
- `python skills/3dweb/scripts/model_stats.py ruta/modelo.glb --strict` resume mallas, triángulos, bounds/apoyo `y = 0`, geometría, dimensiones/VRAM de texturas, riesgos PBR y advertencias de GLB o glTF 2.0 (`--strict` falla ante defectos críticos).
- `node skills/3dweb/scripts/review_glb.mjs modelo.glb vistas.png --grid --json reporte.json` genera una lámina de 6 vistas + arcilla con rejilla `y = 0`, auditoría Three.js en runtime y cobertura de píxeles (admite `chrome` o `msedge`, y resuelve `playwright`/`three` en proyecto o `NODE_PATH`).
- `node skills/3dweb/scripts/review_site.mjs index.html carpeta-nueva --states --craft --compare anterior/report.json` revisa 4 vistas (`escritorio`, `movil`, `reducido`, `sin-webgl`), draw calls WebGL / `webglcontextlost` y telemetría de canvas, controles sin nombre accesible, fallos de red, cambio de estados, regresiones y alertas de oficio visual anti-IA (`--craft`: copy cliché, emojis decorativos en UI, degradado en `h1`, `h1` bajo el pliegue, escala tipográfica, medida de párrafos, microtexto `<12 px`, inputs móvil `<16 px`, tarjeta-en-tarjeta, doble barra `sticky`/`fixed`, `transition: all` en controles, imágenes sin dimensiones y exceso de pastillas).
- En proyectos sin bundler puedes importar módulos individuales desde `skills/3dweb/assets/ui/{galleries,inputs,navigation,pointer,commerce,conversion}.mjs` o usar el barrel [ui-kit.mjs](skills/3dweb/assets/ui-kit.mjs).

## Consumo de contexto

Los 24 enfoques combinables (`scroll`, `pasos`, `inspeccion`, `tienda`, `checkout`, `seo`, `conversion`, `web`, `empresa`, `propio`, `style`, `oficio`, `motion`, `fondos`, `ux`, `model`, `materiales`, `glb`, `visor`, `perf`, `audit`, `componentes`, `carrusel`, `micro`) seleccionan solo las secciones locales y fragmentos relevantes de cada especialista. Puedes añadir un ejemplo comercial con `--rubro` (25 sectores, incluidos `electronica`, `cosmetica`, `gastronomia`, `salud`, `musica`, `inmobiliaria`, `clinica`, `restaurante`, `fitness`, `automocion`, `bodas`, `legal` y `saas`), un patrón observado con `--case` (`cassian`, `seasats`, `aurora`, `samara`, `silencio`, `abdulsamad`, `fuego-rosa`, `panaderia`, `eugenetkv`, `healthus`, `rebellion`, `malva`, `twokeys`, `furrow`, `aura`, `halvo`, `nonna`, `otros`), una propuesta guiada con `--propose` (`tienda`, `saas`, `portafolio`, `eventos`, `auth`, `lanzamiento`, `local`, `clinica`, `servicios`, `b2b`) y reglas de React/R3F con `--react`.

El consumo total varía según los enfoques combinados, el agente, las versiones instaladas, el código, las imágenes y las pruebas. Puedes auditar los presupuestos locales sin conexión con `python tests/measure_context.py --budgets` o medir la comparación completa en tokens con `uv run --with tiktoken tests/measure_context.py` una vez instaladas las 24 dependencias.

## Verificación

```sh
python -m unittest discover -s tests -v
node --test tests/js/*.test.mjs
python tests/measure_context.py --budgets
```

Para probar también la descarga y recuperación en un perfil temporal, define `TEST_3DWEB_NETWORK=1` antes de ejecutar las pruebas. La medición opcional en tokens se reproduce con `uv run --with tiktoken tests/measure_context.py`. Las demos se prueban con Chrome y Playwright para Node.js mediante `node tests/sonda.cjs` y `node tests/rama.cjs`. Añade `--preview` para actualizar cada captura. GitHub Actions (`.github/workflows/ci.yml`) ejecuta automáticamente las pruebas unitarias, la verificación con Three.js real y las comprobaciones con Playwright.

## Licencia

[Eclipse Public License 2.0](LICENSE) para el contenido propio. Las skills externas conservan sus respectivas licencias.
