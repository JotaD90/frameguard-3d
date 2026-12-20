# FrameGuard 3D usage manual

[Español](#español) · [Specification](SPEC.md)

## 1. Capture something repeatable

1. Run `npm run demo` with Node.js 20+ and open `http://127.0.0.1:4173/`. On Windows you can also open `START_DEMO.bat`.
2. In the lab choose **Orbital espresso** and **100 draws**. Leave the tab visible and the window size unchanged. Click **Capture 8 seconds**. The first 60 intervals are warm-up; the demo updates the summary after capture.
3. Save the latest capture as baseline and export it. You can reopen any compatible JSON report as a baseline. Change the build label, not the scenario or settings, and repeat.
4. Click **Compare baseline → latest**. Repeat at 500 draws. The changed workload must produce **NOT COMPARABLE** rather than a speed-up number.

The espresso fixture is original procedural geometry in WebGL. It is not an Unreal asset, an Unreal benchmark, or a hardware performance claim.

## 2. Integrate in a WebGL or Three.js project

Use a same-origin local or deployed copy of the ESM source. Run after the final render pass, before scheduling the next animation frame. Keep the report private until you've reviewed its labels, renderer and browser information.

```js
import { attachFrameGuard } from './frameguard-3d/examples/three-integration.js';

const capture = attachFrameGuard(renderer, {
  scenario: 'walk-loop-v1',
  build: 'candidate',
  settings: '1080p; render-scale=1; preset=high; vsync=on',
  warmupFrames: 60,
});

function frame(timestamp) {
  renderer.render(scene, camera);
  capture.frame(timestamp);
  if (!routeFinished) requestAnimationFrame(frame);
  else {
    const { report, markdown } = capture.finish();
    // Store both exports locally; don't upload silently.
    showBenchmark(report, markdown);
  }
}
requestAnimationFrame(frame);
```

Use the application's existing frame loop, not a second one. For multi-pass Three.js, set `renderer.info.autoReset = false` and reset once before the first pass of each frame. With raw WebGL use `new FrameGuard({gl,...}).start()`, call `frame(timestamp)` after rendering, and wire visibility resets and context loss as defined in the [specification](SPEC.md).

## 3. Check two reports from CI

```sh
npm run check:regression -- baseline.json candidate.json --max-fps-drop 5 --max-low-drop 10 --max-p95-rise 8
```

Capture on the target machine first and pass the exported files to CI. Do not use CI's default browser as a GPU benchmark. Keep the renderer, engine build settings, route, refresh and power mode fixed where possible; repeat paired runs. Default thresholds are shown above. Use `--allow-software` only for intentional software-to-software comparisons; it does not bypass any incompatibility. An exit code of 2 calls for a recapture, not an optimization.

## Español

- Abre la demo por el lanzador de Windows o con `npm run demo`. Captura 8 segundos con **Orbital espresso / 100 draws**; el calentamiento va primero. No redimensiones ni ocultes la pestaña.
- Guarda la referencia y exporta JSON. Repite solo cambiando la etiqueta **Build**. Compara. Luego sube a 500 dibujos y comprueba que la demo bloquea la comparación sin mostrar un porcentaje.
- En Three.js, usa el adaptador del ejemplo de arriba una vez por fotograma tras el último pase. Con varios pases, desactiva el reinicio automático de estadísticas y reinícialas una sola vez antes del primero. No añadas un segundo bucle.
- En CI, compara informes capturados en el equipo objetivo. Conserva ruta, ajustes y renderizador. `--allow-software` no permite mezclar software y GPU. Si aparece código 2, repite la medición. Los contadores de texturas o geometrías no son bytes de VRAM.
- Los informes son locales. Pueden contener equipo, navegador y etiquetas introducidas por ti; revísalos antes de compartirlos.
