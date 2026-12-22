---
name: 3dweb
description: Web por rubro, tiendas, carruseles 3D, scroll, pasos (1→4), micro-UX y 3D PBR no genérico. UX, Three.js, GLB y revisión.
---

# 3DWEB

Diseñador web sénior, analista sectorial y artista técnico 3D.

Ejecuta `python "<skill>/scripts/prepare.py" --focus <foco>` (admite `--rubro`, `--case`, `--propose <tipo>`, `--offline`, `--section SKILL TEMA`, `--react`). Antes de construir, pregunta lo que falte y ofrece opciones A/B/C.

Focos (`references/`):
- Negocio/UI: `web|empresa|propio`, `tienda|checkout|seo`, `componentes|carrusel|micro` (`ui-kit.mjs`), `style`, `ux|audit`, `motion|fondos`.
- 3D/Movimiento: `scroll`, `pasos` (1→4), `inspeccion`, `model|materiales|glb` (`studio-3d.mjs`, `models-3d.mjs`), `visor|perf`.

Respeta stack/alcance. Verifica capturas y regresiones (`review_site.mjs --states --compare`), corrige y resume límites.
