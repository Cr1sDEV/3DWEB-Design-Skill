# 3DWEB

Skill en español para **Codex y Antigravity**. Crea páginas profesionales con una dirección visual adaptada a cada marca. Elige composición, tipografía, fondos y transiciones según lo que el visitante quiere hacer. El 3D es opcional. Funciona con el stack del proyecto, incluido HTML sin framework.

## Dos formas de usar 3DWEB

[![Sonda con ondas de tinta sobre papel y un sol naranja](examples/sonda/sonda.png)](examples/sonda/index.html)

**Sonda · dirección visual y movimiento.** Abre [examples/sonda/index.html](examples/sonda/index.html) en la copia local del repositorio. Cambia de pieza, pulsa «Escuchar» y pausa el fondo mientras suena el audio. Los trazos de Canvas, la tipografía y el color forman un cartel interactivo. La demo usa los [efectos CSS de la skill](skills/3dweb/assets/motion.css) y respeta la preferencia de movimiento reducido.

[![Demo Rama con la lámpara encendida en acabado musgo, control de giro y selector de color](examples/rama/rama.png)](examples/rama/index.html)

**Rama · producto en 3D.** Abre [examples/rama/index.html](examples/rama/index.html) desde la copia local del repositorio. Arrastra la lámpara, cambia el acabado y enciéndela. «Vista inicial» recupera el ángulo sin perder tu selección. También puedes usar el teclado. La geometría de revolución se proyecta en Canvas y la iluminación es simulada. Ambas demos funcionan sin servidor ni red.

## Cómo se adapta al proyecto

La [guía de estilo](skills/3dweb/references/estilo.md) ofrece siete direcciones que se adaptan al contenido. Una revista puede priorizar la lectura y una apertura fotográfica. Una herramienta de uso diario necesita datos alineados y controles estables. Una web cultural admite una composición de cartel y fondos generativos.

La [guía de movimiento](skills/3dweb/references/movimiento.md) vincula cada transición a una acción. Incluye fondos por capas, cambios de ambiente, patrones generativos, diálogo, selección, espera y confirmación. El recurso opcional [motion.css](skills/3dweb/assets/motion.css) ofrece un barrido para la acción principal, subrayado de enlaces, flechas direccionales y respuesta al pulsar.

## Instalar

Necesitas Python 3.10 o posterior. Desde una terminal con Git ejecuta

```sh
git clone https://github.com/Cr1sDEV/3DWEB-Design-Skill.git
cd 3DWEB-Design-Skill
python install.py
python install.py --check
```

Si tu sistema usa `python3` o `py -3`, sustituye `python` en los comandos. El instalador usa la biblioteca estándar. Para instalar solo en un destino añade `--target codex` o `--target antigravity` tanto al instalar como al comprobar.

| Agente | Carpeta de instalación | Invocación |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/3dweb` | `$3dweb` |
| [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/3dweb` | `/3dweb` |

Abre una conversación nueva si el agente aún no muestra la skill. En Antigravity CLI también puedes usar `/skills reload`. Para instalar manualmente copia la carpeta completa [skills/3dweb](skills/3dweb) a uno de esos destinos. El agente completará las dependencias al primer uso.

Para actualizar desde una copia anterior, ejecuta `git pull --ff-only` y después `python install.py --update`. Si hay diferencias, el instalador mueve cada carpeta anterior de 3DWEB a `~/.3dweb/backups/` e imprime su ubicación. Si personalizaste la skill, recupera tus cambios desde esa copia. Las cinco dependencias existentes se conservan.

## Qué pedirle

> $3dweb Diseña una web para un festival de música. Usa una composición de cartel, un fondo que cambie con el artista y transiciones distintas para comprar, explorar y volver. Debe funcionar con movimiento reducido.

> /3dweb Dale a mi estudio de arquitectura un estilo editorial. Aprovecha las imágenes existentes, ajusta tipografía y espacios y anima el paso entre proyectos. Evita el 3D.

> $3dweb Crea una ficha de producto para una lámpara. Quiero cambiar su acabado, encenderla y verla desde varios ángulos. Conserva la elección al restablecer la cámara. Debe funcionar con teclado y en móvil.

> /3dweb Mejora mi portafolio. El visitante debe poder explorar proyectos por categoría, abrir un caso y volver sin perder la posición. Respeta la tipografía de la marca.

> $3dweb Revisa el GLB del configurador y el tiempo de carga en móvil. Reduce el peso conservando los detalles visibles, compara las dos versiones y comprueba qué sucede si falla el visor.

## Cómo usa las cinco skills

| Recurso | Aporte |
| --- | --- |
| [mejorar-preguntas](skills/3dweb/scripts/mejorar-preguntas.md) | Convierte el pedido en un objetivo verificable. Respeta la copia existente e incluye una edición portátil propia para equipos que carecen de ella. |
| [refero-design](https://github.com/referodesign/refero_skill) | Investiga referencias y fija la dirección visual. Las [guías locales de Refero](https://doc.refero.design/skill/overview) permiten trabajar sin configurar MCP. |
| [unslop](https://github.com/heydamir/unslop) | Aplica criterios de composición e identidad de Damir Sokolovsky, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [unslop-anything](https://github.com/erkamyaman/unslop-anything) | Detecta fricción, controles inaccesibles y estados incompletos. |
| [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) | Ajusta la carga de código y las actualizaciones frecuentes en React y Next.js. |

Al empezar el encargo el agente ejecuta [prepare.py](skills/3dweb/scripts/prepare.py). Busca instalaciones en las carpetas de skills compartidas, de Codex y de Antigravity. Reutiliza las que encuentra por ruta, aunque estén en la carpeta del otro agente. En una instalación doble, las que falten se guardan por defecto en `~/.agents/skills`.

Las cuatro descargas públicas requieren acceso a GitHub. Cada carpeta se comprueba con la revisión y la suma SHA-256 de [sources.json](skills/3dweb/scripts/sources.json). El preparador lee Markdown y conserva las instalaciones anteriores, incluidas las personalizadas. Si encuentra un conflicto o una descarga falla, informa del problema, devuelve código 1 y permite usar los recursos disponibles. Un nuevo uso reintenta las dependencias ausentes.

- `python install.py --offline` instala los archivos incluidos y reutiliza dependencias locales.
- `python install.py --check` comprueba la instalación sin escribir ni conectarse.
- `python skills/3dweb/scripts/prepare.py --read-only --focus ux` muestra los extractos locales para interacción sin instalar nada.
- `python skills/3dweb/scripts/model_stats.py ruta/modelo.glb` resume mallas, triángulos, imágenes y extensiones de GLB o glTF 2.0. Excluye el peso de archivos externos y cuenta cada malla una vez.

## Consumo de contexto

Los modos `web`, `style`, `motion`, `ux`, `model`, `perf` y `audit` seleccionan fragmentos de las guías. `--react` añade las reglas relevantes de Vercel. El agente consulta por separado las referencias de estilo, movimiento, [experiencia](skills/3dweb/references/experiencia.md), [modelado](skills/3dweb/references/modelado.md) e [integración](skills/3dweb/references/integracion.md) según el trabajo.

En una prueba local con `o200k_base`, la entrada de 3DWEB y los extractos de `web --react` sumaron **1.447 tokens**. Con `motion --react` sumaron 1.449. Los cinco archivos `SKILL.md` completos sumaron 18.548. Abrir las cinco guías opcionales de 3DWEB añadiría 4.166. La comparación mide texto de instrucciones. El consumo total varía con el agente, las versiones instaladas, el código, las imágenes y las pruebas.

## Verificación

```sh
python -m unittest discover -s tests -v
```

Para probar también la descarga y recuperación en un perfil temporal, define `TEST_3DWEB_NETWORK=1` antes de ejecutar las pruebas. La medición opcional se reproduce con `uv run --with tiktoken tests/measure_context.py`. Las demos se prueban con Chrome y Playwright para Node.js mediante `node tests/sonda.cjs` y `node tests/rama.cjs`. Añade `--preview` para actualizar cada captura.

## Licencia

[Eclipse Public License 2.0](LICENSE) para el contenido propio. Las skills externas conservan sus respectivas licencias.
