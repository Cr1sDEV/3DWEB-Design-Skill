---
name: 3dweb
description: Diseña, implementa y audita páginas profesionales e interactivas, desde landings y portafolios hasta configuradores y visores 3D. Úsala para mejorar frontend, UX, modelos GLB/glTF, Three.js, React Three Fiber y rendimiento móvil.
---

# 3DWEB

## Al comenzar

Identifica el stack y el recorrido afectado. Una vez por encargo, ejecuta `python "<ruta de esta skill>/scripts/prepare.py" --focus web`. Usa `python3` o `py -3` según el sistema. Sustituye `web` por `model` para geometría, `ux` para interacción, `perf` para rendimiento o `audit` para revisión. Añade `--react` solo con React o Next.js.

El script completa las cinco dependencias y devuelve extractos para ese trabajo. Respeta las restricciones del entorno. Si se prohíben cambios usa `--read-only`, sin red usa `--offline`. Ante un bloqueo, continúa con los recursos disponibles e indica la limitación. Para listar las rutas sin leer las guías usa `--check`.

## Una página que responde

1. Aplica **mejorar-preguntas** internamente. Define visitante, objetivo, duda que frena la decisión y prueba de éxito. Si piden solo auditoría o prompt respeta ese alcance.
2. Para diseño visual, investiga con **refero-design** antes de implementar. Contrasta referencias del usuario y del producto con estilos, pantallas o flujos de Refero si está conectado. Sin conexión usa sus guías locales en `references/`. Fija una dirección dominante, qué adaptar de cada fuente y un detalle propio. Respeta la identidad existente.
3. Construye el recorrido completo. Haz legibles la propuesta, evidencia y siguiente acción incluso antes del primer fotograma. Aplica **unslop** a composición, jerarquía y lenguaje, y **unslop-anything** a fricción, controles, estados y accesibilidad. Consulta [experiencia](references/experiencia.md) al crear o cambiar una pantalla.
4. Cuando se pida 3D o ayude a entender el producto, integra el objeto con la página. Para crearlo o refinarlo usa [modelado](references/modelado.md). Para el visor, carga y rendimiento usa [integración](references/integracion.md). Aplica **vercel-react-best-practices** en React y Next.js. Conserva el stack en otros proyectos.
5. Revisa la página renderizada en móvil y escritorio. Completa el flujo principal, prueba una regresión y corrige lo observado. Informa cambios, pruebas reales, supuestos y límites. Distingue mediciones de estimaciones.

## Economía de contexto

Usa los extractos como criterios dentro del encargo. Evita concatenar manuales o ejecutar cinco procesos de diseño. Busca solo la sección o regla que resuelva una duda. Reutiliza decisiones, componentes, recursos y pruebas. Inspecciona diffs, resúmenes y errores concretos. Repite capturas solo para verificar cambios. Prioriza comprobar el resultado frente a narrar el plan.
