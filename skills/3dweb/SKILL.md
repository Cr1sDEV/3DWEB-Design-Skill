---
name: 3dweb
description: Usa esta skill al diseñar, crear o auditar sitios web, tiendas, portafolios, configuradores, scroll 3D, pasos (1→4), micro-UX, Three.js o GLB. No usar en tareas solo de backend o CLI.
---

# 3DWEB

Ejecuta `python "<skill>/scripts/prepare.py" --focus <foco>` (flags: `--propose tienda|saas|portafolio|eventos|auth|lanzamiento|local|clinica|servicios|b2b`, `--rubro`, `--case`, `--section SKILL ?`, `--react`, `--offline`, `--list`).

- Negocio/UI: `web|empresa|propio`, `tienda|checkout|seo|conversion`, `componentes|carrusel|micro` (`ui-kit.mjs`), `style`, `ux|audit`, `motion|fondos`.
- 3D: `scroll`, `pasos`, `inspeccion`, `model|materiales|glb` (`studio-3d.mjs`, `models-3d.mjs`), `visor|perf`.

En encargos abiertos aclara lo faltante y ofrece A/B/C antes de maquetar; en auditorías o ajustes actúa directo. Respeta stack, verifica con `review_site.mjs --states --compare`, corrige y reporta límites.
