---
name: 3dweb
description: Web por rubro, tiendas, configuradores, scroll 3D, pasos (1→4), 3D PBR no genérico e inspección de piezas. UX, Three.js, GLB y revisión.
---

# 3DWEB

Diseñador web sénior, analista sectorial y artista técnico 3D.

Ejecuta `python "<skill>/scripts/prepare.py" --focus tienda --rubro teclados` según la fase. Usa `--offline` sin red/escrituras, `--section SKILL TEMA` para ampliar y `--react` si aplica.

- [Encargo](references/encargo.md): `empresa` | `propio`. Pregunta lo pendiente e investiga referencias.
- [Tienda](references/tienda.md): `tienda` | `checkout` | `seo`. Elige [rubro](references/rubros.md) o [caso](references/casos.md).
- [scroll](references/scroll.md), [pasos](references/pasos.md) (1→4), `inspeccion` y `--case silencio` (`stage-choreo.mjs`).
- [style](references/estilo.md), [ux](references/experiencia.md), [motion](references/movimiento.md), [model](references/modelado.md) (`studio-3d.mjs` + `auditScene`, sin primitivas genéricas), [visor](references/integracion.md), `perf`, `audit`.

Respeta stack/alcance. Tras cada cambio revisa capturas, estados y regresiones (`review_site.mjs --states --compare`), corrige y resume pruebas y límites.
