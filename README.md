# 3DWEB

Skill en español para **Codex y Antigravity**. Diseña páginas interactivas, construye modelos 3D y comprueba que el visitante pueda completar una acción en móvil y escritorio. Funciona con el stack del proyecto, incluido HTML sin framework.

[![Demo Rama con la lámpara encendida en acabado musgo, control de giro y selector de color](examples/rama/rama.png)](examples/rama/index.html)

**Prueba la demo.** Abre [examples/rama/index.html](examples/rama/index.html) desde la copia local del repositorio. Arrastra la lámpara, cambia el acabado y enciéndela. «Vista inicial» recupera el ángulo sin perder tu selección. También puedes usar el teclado. La geometría de revolución se proyecta en Canvas y la iluminación es simulada. El ejemplo funciona sin servidor ni red.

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

## Qué pedirle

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

Los modos `web`, `ux`, `model`, `perf` y `audit` seleccionan fragmentos de las guías. `--react` añade las reglas relevantes de Vercel. El agente consulta por separado [experiencia](skills/3dweb/references/experiencia.md), [modelado](skills/3dweb/references/modelado.md) e [integración](skills/3dweb/references/integracion.md) según el trabajo.

En una prueba local con `o200k_base`, la entrada de 3DWEB y los extractos de `web --react` sumaron **1.411 tokens**. Los cinco archivos `SKILL.md` completos sumaron 18.548. Abrir las tres guías opcionales de 3DWEB añadió 2.396. La comparación mide texto de instrucciones. El consumo total varía con el agente, las versiones instaladas, el código, las imágenes y las pruebas.

## Verificación

```sh
python -m unittest discover -s tests -v
```

Para probar también la descarga y recuperación en un perfil temporal, define `TEST_3DWEB_NETWORK=1` antes de ejecutar las pruebas. La medición opcional se reproduce con `uv run --with tiktoken tests/measure_context.py`. La prueba de la demo usa Chrome y Playwright para Node.js con `node tests/rama.cjs`. Añade `--preview` para actualizar la captura.

## Licencia

[Eclipse Public License 2.0](LICENSE) para el contenido propio. Las skills externas conservan sus respectivas licencias.
