# Contributing / Cómo contribuir

## English

Start with `npm test` (Node.js 20+), then `npm run demo`. If reporting a performance issue, describe the scene/route, fixed render settings, OS, browser and expected result. Run both builds on the same setup, repeat the measurements, and check that FrameGuard considers them comparable. A screenshot or average FPS alone is not enough. Review report labels and renderer/browser information before making reports public; never attach private game assets or credentials. Prefer a small synthetic fixture when it reproduces the issue. For code changes, include a regression test and keep runtime dependencies at zero unless agreed first.

## Español

Empieza con `npm test` (Node.js 20+) y `npm run demo`. En una incidencia de rendimiento, incluye recorrido, ajustes fijos, sistema, navegador y resultado esperado. Prueba las dos versiones en el mismo equipo, repite las mediciones y comprueba que FrameGuard las considera comparables. Una captura o la media de FPS no bastan. Revisa etiquetas, navegador y renderer antes de publicar informes; no adjuntes recursos privados ni credenciales. Si el fallo se reproduce con datos sintéticos, usa un ejemplo pequeño. Si cambias código, añade una prueba y no incorpores dependencias de ejecución sin discutirlo antes.
