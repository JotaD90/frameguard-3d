# FrameGuard 3D

**Measure WebGL frame pacing. Refuse misleading benchmark comparisons.**

[Español](README.es.md) · [Usage manual](docs/USAGE.md) · [Specification](docs/SPEC.md) · [Validation](VALIDATION.md)

![Real WebGL demo: orbital espresso machine rotates, then the lab shows a blocked comparison after a workload change](docs/media/espresso-webgl.gif)

FrameGuard records frame intervals and the conditions behind them. If a browser silently uses SwiftShader, an agent or a CI job should not treat those FPS as a measurement of your GPU. FrameGuard records that evidence and withholds percentage changes when known comparison checks fail.

## Try it locally

Requires Node.js 20+ (22 or 24 recommended). No package installation, backend or telemetry.

```sh
npm run demo
```

Open **http://127.0.0.1:4173/** and choose **Open the benchmark demo**. Capture the espresso scene, save the baseline, and repeat without changing settings. Now change **Workload** to 500 draws and repeat: the comparison panel explains why it cannot show a delta. The original triangle field is also available.

- **Capture:** average FPS, 1% lows, frame time percentiles, stutters and WebGL counters.
- **Qualify:** software, likely hardware, or unknown renderer; warnings for interrupted or resized runs.
- **Compare:** matching scenarios, settings, canvas, renderer, thresholds, runtime, and warm-up.
- **Automate:** run the zero-dependency CLI against exported JSON in CI. It distinguishes a regression from an unusable comparison.

```sh
npm run check:regression -- before.json after.json --max-fps-drop 5 --max-low-drop 10 --max-p95-rise 8
npm test
```

| Exit | Meaning |
| --- | --- |
| 0 | Within budget |
| 1 | Regression beyond a budget |
| 2 | Not comparable; no numerical delta |
| 3 | Invalid input |

Use the same machine and deterministic scene or camera path. A passing pair is not proof of an optimization. Do not extrapolate SwiftShader FPS to a hardware GPU. Use repeated controlled runs.

## Integrate

Import `src/index.js` in a browser ES module, or use the [Three.js adapter](examples/three-integration.js). Call the capture **after the last draw pass** each frame using the animation-loop timestamp. For options and a complete example, see the [usage manual](docs/USAGE.md).

MIT · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md). The repo is designed to work as static GitHub Pages from its root; the local loopback server and Node regression CLI are separate tools.
