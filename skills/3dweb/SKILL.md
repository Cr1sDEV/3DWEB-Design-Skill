---
name: 3dweb
description: Diseña, implementa y audita sitios profesionales con o sin 3D. Úsala para crear o rediseñar páginas, definir estilos visuales, mejorar tipografía y UX, animar fondos, botones y transiciones, o integrar modelos GLB/glTF, Three.js y React Three Fiber.
---

# 3DWEB

## Enfocar

Identifica el stack y el recorrido. Una vez por encargo ejecuta `python "<ruta de esta skill>/scripts/prepare.py" --focus web`. Usa `python3` o `py -3` según el sistema. Elige un solo enfoque según el trabajo principal.

| Trabajo | Enfoque | Guía pertinente |
| --- | --- | --- |
| Página nueva o rediseño | `web` | [Dirección visual](references/estilo.md) y [experiencia](references/experiencia.md) |
| Marca, composición y tipografía | `style` | [Dirección visual](references/estilo.md) |
| Fondos, transiciones y microinteracciones | `motion` | [Movimiento](references/movimiento.md) |
| Flujos, estados y controles | `ux` | [Experiencia](references/experiencia.md) |
| Geometría y materiales | `model` | [Modelado](references/modelado.md) |
| Rendimiento o revisión | `perf` o `audit` | Solo la guía del problema observado |

El preparador completa cinco dependencias y extrae los criterios pertinentes. Usa `--react` para aplicar **vercel-react-best-practices** en React o Next.js, `--offline` sin red, `--read-only` sin escrituras o `--check` para listar rutas. Si falla, continúa con lo disponible e indica la limitación.

## Crear y comprobar

1. Aplica **mejorar-preguntas** internamente. Define público, acción, obstáculo y prueba de éxito. Respeta el alcance de una auditoría o un pedido de prompt.
2. Antes de diseñar, contrasta marca y referencias del proyecto con **refero-design**. Si hay MCP, consulta estilos y después pantallas o flujos relevantes. Sin conexión usa los extractos y guías locales. Decide qué adaptar, fija una dirección propia y conserva el sistema existente donde funcione.
3. Diseña primero una composición legible en reposo. Usa **unslop** para afinar jerarquía, lenguaje y carácter. Con **unslop-anything**, elimina fricción y completa los estados reales del recorrido.
4. Al crear una interfaz, asigna respuestas distintas según la función de los controles. Consulta [movimiento](references/movimiento.md) para elegir el ritmo, la transición y el fondo. Reserva el 3D para pedidos explícitos o cuando explorar el volumen ayude al usuario. En ese caso consulta [integración](references/integracion.md).
5. Renderiza en escritorio y móvil. Completa el flujo con teclado y tacto cuando sea posible. Comprueba movimiento reducido, interrupción de transiciones y una regresión. Corrige fallos y comunica evidencia, supuestos y límites.

Lee solo las secciones que cambien decisiones. Reutiliza componentes, estilos, pruebas y recursos. Inspecciona diferencias y errores concretos. Evita encadenar manuales completos o repetir planes.
