# Conversión, prueba y guardrails comerciales

Diseña cada sección para reducir fricción y demostrar valor verificable.

## Metáfora y apertura

Reemplaza la portada genérica de 2 columnas por una escena u objeto manipulable que explique el servicio en segundos (triaje visual, selector de unidad/permiso, comparador, demo o vale).

- **Profundidad Z:** `[data-depth-stage]` (`[data-depth-back]`, `[data-depth-mid]` `pointer-events: none`, `[data-depth-front]`) sin tapar titulares ni CTAs.
- **Estado cuantitativo:** ata scroll/interacción a cifras concretas (días, altitud, puntos, ahorro/cuota) y microcopy verificable (`30 min · sin compromiso`, `desde X €`, entrega real).

## Prueba interactiva y precios

Usa [assets/ui/conversion.mjs](../assets/ui/conversion.mjs) ([ui-kit.mjs](../assets/ui-kit.mjs)) + [motion.css](../assets/motion.css):

- **Antes / Después (`beforeAfter`, `[data-before-after]`):** `<input type="range">` + arrastre `pan-y` + pestañas; en clínicas incluye metadatos y descargo (*fotos reales, sin retoque y con consentimiento*).
- **Precios y ROI (`billingSwitch`, `roiCalculator`):** `Mensual | Anual/Trimestral` tabular con `aria-live`; calculadora presets + slider que recalcula y filtra por cuota/presupuesto (`--case furrow|twokeys`).
- **Comparativa, abanico y FAQ:** columna `[data-compare-col="best"]`, abanico `[data-fanned-deck]`/`[data-fanned-card]` (apilado `<640 px`) y FAQ `<details data-faq-item>` sin JS.
- **Agenda y triaje (`slotPicker`):** días/turnos y franjas (`Libre → Reservar` / `Ocupado → Avisarme`); el síntoma, unidad o paquete sincroniza CTA y formulario (`--case malva|aura|nonna`).

## Guardrails de conversión

- **Header y contraste:** barra fija sobre foto/nubes con `scrollHeader` + `[data-scroll-header]` (respaldo al bajar e inversión de tema) + scrim `≥4,5:1`; texto/filtros `≥12 px`, botones `≥44 px`.
- **Dock flotante:** WhatsApp/reserva con `stickyDock` + `[data-sticky-dock]` (`safe-area` + `hideNear` en footer y formulario).
- **Credenciales y paridad:** en rubros regulados muestra `Nº col.`, registro, garantía y reseñas reales; clic + teclado en todo gesto 3D/arrastre, estado plano en `prefers-reduced-motion: reduce` y pausa `[data-marquee]` en hover/foco.
