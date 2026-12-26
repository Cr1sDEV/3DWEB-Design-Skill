"""Selecciona guías y especialistas de 3DWEB. Instala solo los necesarios."""
from functools import lru_cache
import argparse
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
BRIEF = "mejorar-preguntas"
REACT = "vercel-react-best-practices"
FOCUSES = {
    "scroll": ("scroll", "Dirección", "Implementación", "Validación"),
    "pasos": ("pasos", "Cuándo usar pasos", "Arquitectura de transiciones", "Implementación", "Validación"),
    "inspeccion": ("scroll", "Inspección", "Validación"),
    "tienda": ("tienda", "Decisión", "Configuración"),
    "checkout": ("tienda", "Carrito", "Pruebas"),
    "seo": ("tienda", "Descubrimiento"),
    "web": ("encargo", "Conversación", "Investigación visual"),
    "empresa": ("encargo", "Conversación", "Empresa existente", "Investigación visual"),
    "propio": ("encargo", "Conversación", "Proyecto propio", "Investigación visual"),
    "style": ("estilo", "Decidir antes", "Familias", "Llevarlo"),
    "oficio": ("oficio", "Señales de plantilla IA", "Tipografía, jerarquía", "Regla de autoría"),
    "motion": ("movimiento", "Botones", "Verificación"),
    "fondos": ("movimiento", "Fondos"),
    "ux": ("experiencia", "Composición con intención", "Interacción", "Estados"),
    "model": ("modelado", "Elegir", "Pasadas", "Aceptación"),
    "materiales": ("modelado", "Pasadas", "Materiales"),
    "glb": ("modelado", "Aceptación", "Archivo GLB"),
    "visor": ("integracion", "Carga", "Cámara"),
    "perf": ("integracion", "Rendimiento"),
    "audit": ("experiencia", "Prueba de entrega"),
    "componentes": ("componentes", "Selección y opciones", "Carruseles 3D"),
    "carrusel": ("componentes", "Carruseles 3D", "Fondos WebGL"),
    "micro": ("componentes", "Navegación y micro-UX", "Texto cinético"),
    "conversion": ("conversion", "Metáfora y apertura", "Prueba interactiva y precios", "Guardrails de conversión"),
}
CASES = (
    "cassian", "seasats", "aurora", "samara", "silencio", "abdulsamad",
    "fuego-rosa", "panaderia", "eugenetkv", "healthus", "rebellion",
    "malva", "twokeys", "furrow", "aura", "halvo", "nonna", "otros",
)
PROFILES = {
    "tienda": {
        "titulo": "Tienda y configurador 3D",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"industrial\"]` (`craft.css`) + visor 3D PBR (`studio-3d.mjs`, `models-3d.mjs`) + `rubberSegment` (variantes/acabados) + `spotlightGrid` + CTA `[data-specular]` + `foldSend`."),
            ("B · Expresiva", "`circularCarousel` 3D de colecciones + `Flex Carousel` o `liquidDrag` en portada + `tearTicket` para cupón de bienvenida."),
            ("C · Ligera", "Fotos fijas `[data-craft-media]` + `rubberSegment` + `[data-craft-spec-list]` + `codeSlots` (6 dígitos) si hay verificación de pedido."),
        ),
        "evitar": "`captureWheel` atrapando el scroll, `cursor: none`, más de 1 fondo WebGL, `BoxGeometry` crudos y copy cliché IA.",
        "foco": "--focus tienda oficio componentes micro",
    },
    "saas": {
        "titulo": "SaaS, producto digital e IA",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"saas\"]` (`craft.css`) + `scrollHeader` + `autoTabs` (`Plan/Write/Ship`) + `roiCalculator` + matriz `[data-compare-col=\"best\"]` + `billingSwitch` (`Mensual | Anual`) + `edgeGlow` (`--case furrow`)."),
            ("B · Expresiva", "`Light Rays` o `Plasma` (fondo único) + `[data-fanned-deck]` de casos + replay interactivo + `signalOrb` + `foldSend`."),
            ("C · Ligera", "Fondo estático limpio `[data-craft-preset=\"saas\"]` + `billingSwitch` + `[data-faq-item]` nativo + `rubberSegment` + `foldSend` accesible."),
        ),
        "evitar": "Mezclar `Plasma` + `Particle Rays`, degradado morado/cian neón en `h1`, emojis en UI, nav transparente sin contraste al scroll o microtexto `<12 px`.",
        "foco": "--focus propio oficio conversion micro --case furrow",
    },
    "portafolio": {
        "titulo": "Portafolio y estudio creativo",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"estudio\"]` (`craft.css`) + `Lanyard` (credencial 3D con fallback `tiltedCard`) + `staggeredDrawer` + `scrollStack` de casos (`--case abdulsamad`)."),
            ("B · Expresiva", "`Flowing Menu` o `Dome Gallery` + `optionWheel` lateral + `tiltedCard` reversible + `targetReticle` sin ocultar cursor."),
            ("C · Ligera", "Retícula `[data-craft-split]` + `[data-craft-index]` numerado + `accordionGallery` (4–8 proyectos) + `tiltedCard` sin WebGL."),
        ),
        "evitar": "`cursor: none`, `infiniteSpiral` con blur alto en móvil, muros de tarjetas idénticas y texto en loop sin pausa.",
        "foco": "--focus oficio style componentes --case abdulsamad",
    },
    "eventos": {
        "titulo": "Eventos, cultura y reservas",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"editorial\"]` (`craft.css`) + `tearTicket` (entrada rasgable) + `pinCluster` (sedes/mapa ≤7 pines) + `curvedLoop` con pausa."),
            ("B · Expresiva", "`Particle Rays` (baja densidad en móvil) + `Gooey Nav` + `bounceCards` de artistas/speakers."),
            ("C · Ligera", "Cartel editorial `[data-craft-preset=\"editorial\"]` + `tearTicket` accesible con `Enter`/`Space` + `foldSend` para registro."),
        ),
        "evitar": "Superponer partículas densas sobre formularios, `transition: all` o usar `tearTicket` horizontal en pantallas `<375 px`.",
        "foco": "--focus oficio componentes micro",
    },
    "auth": {
        "titulo": "Verificación de correo, OTP y formularios",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"saas\"]` (`[data-craft-field]` `≥16 px` móvil) + `codeSlots` (6 dígitos con `<input>` único + autofill SMS + `aria-live`) + `foldSend` con reintento."),
            ("B · Expresiva", "`codeSlots` + `rubberSegment` (`Correo/SMS`) + `tearTicket` como recibo/confirmación."),
            ("C · Ligera", "Formulario nativo con `codeSlots` sin animaciones continuas ni WebGL."),
        ),
        "evitar": "Fondos WebGL detrás de inputs críticos, inputs `<16 px` en móvil, auto-borrado sin `aria-live` o `cursor: none`.",
        "foco": "--focus micro ux",
    },
    "lanzamiento": {
        "titulo": "Lanzamiento y campaña de producto",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"estudio\"]` + `Light Rays` + visor 3D (`models-3d.mjs` + `step-scene.mjs` 1→4) + `bellToggle` + CTA `magnetPull` + `foldSend`."),
            ("B · Expresiva", "`Particle Rays` + `liquidDrag` entre vistas + `stage-choreo.mjs` (`--case silencio`) + `tearTicket` de acceso."),
            ("C · Ligera", "Portada de alto contraste `[data-craft-preset=\"industrial\"]` + `frameScrub` WebP + `codeSlots` para invitación de 6 dígitos."),
        ),
        "evitar": "Más de 1 protagonista 3D/WebGL simultáneo, degradado morado genérico, audio automático o contenido invisible si falla WebGL.",
        "foco": "--focus oficio carrusel pasos",
    },
    "local": {
        "titulo": "Comercio local, boutique y gastronomía",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"boutique\"]` + portada fotográfica con `scrollHeader` + hotspots `+` (`[data-hotspot]`) + `[data-packshot]` (`multiply`) + modal `Estudio 3D` + `localBag` descargable con deshacer (`--case fuego-rosa`)."),
            ("B · Expresiva", "Letrero SVG o carta sensorial (`--case panaderia|nonna`) + `[data-scallop]` + `viewFilter` + `slotPicker` de mesa/retiro + configurador de vale regalo + `stickyDock` seguro."),
            ("C · Ligera", "Fotos `4:3` con `[data-craft-media]` + `rubberSegment` + `localBag` para retiro en mostrador y botón «Cómo llegar» sin WebGL obligatorio."),
        ),
        "evitar": "Checkout falso en tiendas de retiro local, nav transparente sin contraste al scroll, `stickyDock` tapando el footer o visores 3D sin pausa ni teclado.",
        "foco": "--focus tienda oficio conversion micro --case fuego-rosa",
    },
    "clinica": {
        "titulo": "Clínicas, medicina estética, dental y salud local",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"clinica\"]` + hero con credenciales colegiadas (`Nº col.`, registro, reseñas reales) + `scrollHeader` + triaje sincronizado con `slotPicker` (`Mañana/Tarde`) + `beforeAfter` ético con descargo + `stickyDock` oculto en footer (`--case malva`)."),
            ("B · Expresiva", "Triaje visual sobre modelo 3D o mapa de zonas + equipamiento certificado con `[data-hotspot]` + `beforeAfter` con pestañas de tratamiento + `stickyDock` seguro."),
            ("C · Ligera", "Foto clínica con scrim + buscador/filtros de tratamiento + `beforeAfter` con `<input type=\"range\">` + formulario breve de 2–3 campos con `foldSend` y mapa sin WebGL."),
        ),
        "evitar": "`stickyDock` solapando el formulario/footer, fotos Antes/Después sin consentimiento ni descargo, microtexto `<12 px` o afirmaciones clínicas sin respaldo verificable.",
        "foco": "--focus conversion oficio ux --rubro clinica --case malva",
    },
    "servicios": {
        "titulo": "Inmobiliaria, automoción, fitness y servicios a medida",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"editorial\"]` + apertura con metáfora del rubro (`[data-depth-stage]` o selector de unidad/vehículo/horario) + `scrollHeader` + `roiCalculator` o `billingSwitch` (`Mensual | Trimestral`) + `slotPicker` (`Libre/Ocupado → Avisarme`) + `stickyDock` seguro (`--case twokeys`)."),
            ("B · Expresiva", "Visor 3D/tour 360° bajo demanda (`--case aura|twokeys`) + `[data-fanned-deck]` de resultados/servicios + ficha deslizable sincronizada con el formulario de reserva."),
            ("C · Ligera", "Galería editorial con `[data-craft-spec-list]` + `billingSwitch` + `[data-faq-item]` nativo + formulario prellenado con `foldSend` sin WebGL."),
        ),
        "evitar": "Nav transparente ilegible sobre foto, tablas semanales sin vista por día en móvil, arrastres sin botón/teclado o `stickyDock` cubriendo tarjetas inferiores.",
        "foco": "--focus conversion oficio style --case twokeys",
    },
    "b2b": {
        "titulo": "Consultoras, despachos legales y agencias B2B",
        "opciones": (
            ("A · Recomendada", "Base `[data-craft-preset=\"editorial\"]` + apertura en lenguaje llano + `scrollHeader` + pestañas de especialidades/socios (`autoTabs`) + matriz `[data-compare-col=\"best\"]` + `roiCalculator` + `[data-faq-item]` + `foldSend`."),
            ("B · Expresiva", "Formulario conversacional tipo Mad-Libs con etiquetas accesibles y firma opcional + `[data-fanned-deck]` de casos (`--case halvo`) + agenda `slotPicker` con asesor nombrado."),
            ("C · Ligera", "Arquitectura editorial sobria con `[data-craft-index]`, casos atribuibles, métricas verificables, `[data-faq-item]` nativo y contacto directo sin animaciones continuas."),
        ),
        "evitar": "Jerga vacía IA sin evidencia, cifras o logotipos inventados, subtítulos grises bajo `4,5:1` o pestañas laterales demasiado estrechas en móvil.",
        "foco": "--focus conversion oficio empresa --rubro legal",
    },
}
LIMIT = 32 * 1024 * 1024


def compact(text, *, keep_urls=False):
    if keep_urls:
        text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r"\1 (\2)", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    lines = []
    for line in text.splitlines():
        s = line.strip()
        if not s or re.fullmatch(r"\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?", s):
            continue
        if s.startswith("|") and s.endswith("|"):
            s = " | ".join(c.strip() for c in s.strip("|").split("|"))
        lines.append(s)
    return "\n".join(lines)


def guide(filename, *headings, keep_urls=False):
    path = HERE.parent / "references" / (filename + ".md")
    parts = re.split(r"(?m)^## ", path.read_text(encoding="utf-8-sig"))[1:]
    for title in headings:
        matches = [p for p in parts if p.casefold().startswith(title.casefold())]
        if len(matches) != 1:
            raise ValueError(f"Sección ambigua o ausente en {path.name}: {title}")
        text = compact(matches[0].strip(), keep_urls=keep_urls)
        print("## " + text)


def roots():
    home = Path.home()
    cache = Path(os.getenv("D3WEB_SPECIALISTS_DIR") or home / ".3dweb/specialists")
    shared = home / ".agents/skills"
    codex = Path(os.getenv("CODEX_HOME") or home / ".codex") / "skills"
    google = home / ".gemini/config/skills"
    # Store downloaded specialists outside global agent auto-discovery while
    # still reusing any specialist already installed in agent skill folders.
    return list(dict.fromkeys([cache, shared, codex, google,
                               home / ".gemini/antigravity/skills"]))


def unpack(raw, source):
    prefix = f"{source['repo'].split('/')[-1]}-{source['commit']}/skills/{source['folder']}/"
    files = {}
    size = 0
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        for entry in archive.infolist():
            if entry.is_dir() or not entry.filename.startswith(prefix):
                continue
            path = entry.filename[len(prefix):]
            if (not re.fullmatch(r"[\w./-]+", path) or path in files or
                    any(part in ("", ".", "..") for part in path.split("/"))):
                raise ValueError("ruta de archivo no válida")
            size += entry.file_size
            if size > LIMIT:
                raise ValueError("contenido demasiado grande")
            files[path] = archive.read(entry)
    digest = hashlib.sha256()
    for path in sorted(files):
        digest.update(path.encode() + b"\0" + hashlib.sha256(files[path]).digest())
    if digest.hexdigest() != source["sha256"]:
        raise ValueError("el contenido no coincide con la revisión fijada")
    return files


@lru_cache(maxsize=16)
def archive(url):
    with urllib.request.urlopen(url, timeout=25) as response:
        raw = response.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("descarga demasiado grande")
    return raw


def download(source):
    url = f"https://codeload.github.com/{source['repo']}/zip/{source['commit']}"
    return unpack(archive(url), source)


def publish(dest, files):
    """Stage complete files and keep existing user installations intact."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".3dweb-") as temp:
        stage = Path(temp) / dest.name
        for path, data in files.items():
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        if dest.exists() or dest.is_symlink():
            raise FileExistsError(f"ya existe {dest}")
        stage.rename(dest)


def valid(folder, name):
    path = folder / "SKILL.md"
    if not path.is_file():
        return False
    content = path.read_text(encoding="utf-8-sig")
    return bool(re.search(rf"""^name:\s*['"]?{re.escape(name)}['"]?\s*$""",
                          content, re.M))


def resolve(locations, names, *, check=False):
    found, errors = {}, {}
    for name in names:
        try:
            aliases = (name, "react-best-practices") if name == REACT else (name,)
            existing = next((base / alias for base in locations for alias in aliases
                             if valid(base / alias, name)), None)
            if existing:
                found[name] = existing
                continue
            dest = locations[0] / name
            if dest.exists() or dest.is_symlink():
                raise ValueError(f"instalación incompleta, se conserva {dest}")
            if check:
                raise ValueError("ausente")
            files = ({"SKILL.md": (HERE / "mejorar-preguntas.md").read_bytes()}
                     if name == BRIEF else download(SOURCES[name]))
            publish(dest, files)
            found[name] = dest
            print(f"+ {name}", file=sys.stderr)
        except (OSError, ValueError, zipfile.BadZipFile, http.client.HTTPException, EOFError) as exc:
            errors[name] = str(exc)
            print(f"! {name}: {exc}", file=sys.stderr)
    return found, errors


# Match a relevant passage in the installed version. Never execute third-party scripts.
ROUTES = {
    "scroll": ["threejs-animation", "threejs-interaction", "threejs-performance"],
    "pasos": ["threejs-animation", "threejs-interaction", "accessibility"],
    "inspeccion": ["threejs-interaction", "threejs-animation", "accessibility"],
    "web": [BRIEF, "refero-design", "frontend-design", "better-layout"],
    "empresa": [BRIEF, "competitor-profiling", "refero-design", "frontend-design"],
    "propio": [BRIEF, "frontend-design", "better-layout"],
    "tienda": ["cro", "copywriting", "frontend-design"],
    "checkout": ["cro", "accessibility"],
    "seo": ["seo"],
    "style": ["frontend-design", "unslop", "refero-design", "better-ui", "better-typography"],
    "oficio": ["unslop", "frontend-design", "copywriting", "better-ui", "better-typography"],
    "motion": ["unslop", "emil-design-eng"],
    "fondos": ["unslop"],
    "ux": ["unslop-anything", "accessibility", "better-layout"],
    "model": ["threejs-geometry", "threejs-materials", "threejs-lighting"],
    "materiales": ["threejs-lighting", "threejs-materials"],
    "glb": ["threejs-asset-pipeline"],
    "visor": ["threejs-interaction", "threejs-animation", "threejs-lighting"],
    "perf": ["threejs-performance", "core-web-vitals"],
    "audit": ["accessibility", "unslop-anything", "seo", "core-web-vitals"],
    "componentes": ["frontend-design", "unslop", "accessibility", "better-ui"],
    "carrusel": ["threejs-performance", "accessibility"],
    "micro": ["unslop", "accessibility", "emil-design-eng"],
    "conversion": ["cro", "copywriting", "accessibility"],
}
PASSAGES = {
    BRIEF: r"1\. (?:Define el resultado|Identifica quién).*?\.",
    "refero-design": r"Did I synthesize [^?]+\?",
    "unslop": r"\*\*Character\.\*\* [^.]+\.",
    "unslop-anything": r"Frequently used controls [^.]+\.",
    "frontend-design": r"Open with the most characteristic [^.]+\.",
    "competitor-profiling": r"Every claim in a profile [^.]+\.",
    "copywriting": r"Features: What it does\. Benefits: [^.]+\.",
    "cro": r"Can a visitor understand [^?]+\?",
    "seo": r"Title tags present [^\n]+",
    "accessibility": r"Prefer native interactive elements [^.]+\.",
    "emil-design-eng": r"Never use ease-in for UI animations\.\*\* [^\n]+",
    "better-ui": r"Where nested surfaces share [^.\n]+\.",
    "better-layout": r"Space groups first[^.\n]+\.",
    "better-typography": r"Unitless line-height[^\n]+",
    "core-web-vitals": r"Google measures at the 75th percentile[^\n]+",
    REACT: r"Use Promise.all\(\) for independent operations",
    "threejs-geometry": r"Cut draw calls: [^\n]+",
    "threejs-materials": r"glTF ORM: [^\n]+",
    "threejs-lighting": r"Both renderers prefilter [^\n]+",
    "threejs-animation": r"Call .mixer.update[^\n]+",
    "threejs-interaction": r"const hits = raycaster.intersectObjects[^\n]+",
    "threejs-performance": r"WebGLRenderer's .renderer.info. [^\n]+",
    "threejs-asset-pipeline": r"Draco output needs [^\n]+",
    "threejs-react-three-fiber": r".'demand'. renders only after React changes or .invalidate\(\).",
}
SECTORS = (
    "teclados", "electronica", "audio", "muebles", "calzado", "mandos", "bolsos",
    "relojes", "bicicletas", "gafas", "sofas", "joyas", "textiles", "cosmetica",
    "gastronomia", "salud", "musica",
    "inmobiliaria", "clinica", "restaurante", "fitness", "automocion", "bodas", "legal", "saas",
)


def select(focuses, react):
    names = list(dict.fromkeys(n for focus in focuses for n in ROUTES[focus]))
    if react:
        names.append(REACT)
        if any(k in focuses for k in (
            "visor", "perf", "glb", "model", "materiales",
            "scroll", "pasos", "inspeccion", "carrusel", "componentes",
        )):
            names.append("threejs-react-three-fiber")
    return names


def excerpt(name, path, focuses):
    content = (path / "SKILL.md").read_text(encoding="utf-8-sig")
    pattern = PASSAGES[name]
    if name == "unslop" and set(focuses) & {"motion", "fondos"}:
        pattern = r"Keep motion that explains something[^\n]+"
    match = re.search(pattern, content, re.I)
    if match:
        return match[0].replace("**", "")[:135].rstrip(":,")
    # Local variants may have a different edition or language.
    return next((line[:135] for line in content.splitlines()
                 if 60 <= len(line) and line[0].isupper()), "Consultar " + str(path / "SKILL.md"))


def section(name, term, offline):
    found, errors = resolve(roots(), [name], check=offline)
    if errors:
        return 1
    text = (found[name] / "SKILL.md").read_text(encoding="utf-8-sig")
    parts = re.split(r"^## ", text, flags=re.M)[1:]
    titles = [p.splitlines()[0] for p in parts]
    hits = [p for title, p in zip(titles, parts) if term.casefold() == title.casefold()]
    if not hits and term != "?":
        hits = [p for title, p in zip(titles, parts) if term.casefold() in title.casefold()]
    if len(hits) == 1:
        print("## " + hits[0].strip())
    else:
        print(" | ".join(titles) or str(found[name] / "SKILL.md"))
    return 0


def propose(kind):
    data = PROFILES[kind]
    print(f"## Propuesta de componentes · {data['titulo']}")
    for label, desc in data["opciones"]:
        print(f"- **{label}:** {desc}")
    print(f"- **Evitar:** {data['evitar']}")
    print(f"> Pregunta al usuario qué opción prefiere (A, B, C o mezcla) antes de construir; amplía reglas con `{data['foco']}`.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--focus", nargs="+", choices=FOCUSES, help="Una o más tareas")
    parser.add_argument("--case", choices=CASES)
    parser.add_argument("--rubro", choices=SECTORS, help="Selecciona solo un ejemplo comercial")
    parser.add_argument("--propose", choices=tuple(PROFILES), help="Propone 3 combinaciones de componentes para elegir")
    parser.add_argument("--react", action="store_true")
    parser.add_argument("--offline", "--read-only", action="store_true", help="Sin descargas ni escrituras")
    parser.add_argument("--extras", action="store_true", help=argparse.SUPPRESS)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verifica sin instalar")
    mode.add_argument("--install", action="store_true", help="Preinstala todas o solo las indicadas")
    mode.add_argument("--plan", action="store_true", help="Muestra rutas sin ejecutar")
    mode.add_argument("--list", action="store_true", help="Lista focos, propuestas, rubros y casos válidos")
    mode.add_argument("--section", nargs=2, metavar=("SKILL", "TEMA"),
                      help="Lee una sección del especialista. Usa ? como tema para listar")
    args = parser.parse_args()
    if args.list:
        print("focus:", " ".join(FOCUSES))
        print("propose:", " ".join(PROFILES))
        print("rubro:", " ".join(SECTORS))
        print("case:", " ".join(CASES))
        print("specialists:", " ".join(PASSAGES))
        return 0
    if args.section:
        if args.section[0] not in PASSAGES:
            parser.error("Especialista desconocido. Consulta --plan --react")
        return section(*args.section, args.offline or args.extras)
    if args.install and args.offline:
        parser.error("--install requiere permitir escrituras")
    focuses = list(dict.fromkeys(args.focus or ([] if args.case or args.rubro or args.propose else ["web"])))
    if args.plan:
        for task in args.focus or ROUTES:
            print(task, *select([task], args.react))
        print("Total:", len(PASSAGES))
        return 0
    names = select(focuses, args.react)
    if (args.install or args.check) and not args.focus:
        names = list(PASSAGES)
    found, errors = resolve(roots(), names, check=args.check or args.offline or args.extras)
    if args.install or args.check:
        print(f"{len(found)}/{len(names)} disponibles", *found)
        return int(bool(errors))
    seen = set()
    for task in focuses:
        filename, *titles = FOCUSES[task]
        for title in titles:
            if (filename, title) not in seen:
                guide(filename, title)
                seen.add((filename, title))
    if args.rubro:
        guide("rubros", args.rubro, keep_urls=True)
    if args.case:
        guide("casos", args.case, keep_urls=True)
    if args.propose:
        propose(args.propose)
    if found:
        for name, path in found.items():
            print(f"[{name}] {excerpt(name, path, focuses)}")
        print("> Profundiza con: --section <especialista> ?")
    if errors:
        print("Guías locales disponibles. Omitidas:", *errors, file=sys.stderr)
    return 0


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    sys.exit(main())
