# Validation — FrameGuard 3D release candidate

## 20 December 2026 — Showcase update

- 33 automated checks passed from the final source on Windows with Node 20.20.2, 22.24.0 and 24.11.0. No install step or runtime dependency.
- Chrome 159 on real WebGL with **SwiftShader**: two 100-draw espresso reports (365 and 377 intervals, 18,952 submitted triangles/frame) compared as equivalent. A 500-draw espresso report (339 intervals) was blocked for changed settings. Switching to the 500-draw triangle field (367 intervals, 500 submitted triangles/frame) was blocked for differing scenario and settings. These are behavioral tests, not FPS comparisons between builds or hardware claims.
- The [GIF](docs/media/espresso-webgl.gif) contains 31 recorded frames over 6.6 seconds with the actual blocked view at the end. [Still image](docs/media/benchmark-lab.webp) captured from the actual lab. No generated image or game-engine footage is represented as a benchmark.
- The portfolio and lab loaded under a simulated GitHub Pages project subpath. On a Chrome touchscreen emulation at 390 CSS pixels the image loaded, the pages did not overflow horizontally, and tap capture/stop enabled export. No off-origin requests or page errors in that check. No real phone or hosted GitHub Pages validation is claimed.
- The 3D model is procedural source inside the demo. No proprietary game asset or Unreal file is included. This update did not remeasure a physical GPU or repeat the external Three.js adapter validation from 15 December below.



**20 December 2026 — Regression gate update.** All 33 automated tests passed on Windows with Node 20.20.2, 22.24.0 and 24.11.0 (26 prior checks and 7 new CLI tests). The suite exercises budget thresholds, oversized and invalid JSON, changed settings, mixed renderers, interrupted runs and explicit software opt-in. The CLI adds no npm dependencies.

Three actual exports from Chrome WebGL on SwiftShader returned 417, 441 and 381 measured intervals in this QA session. The command blocked matching software reports by default (2), accepted the equivalent pair with explicit software opt-in and widened QA budgets (0, marked software-relative), and blocked changed workload even with the opt-in (2, with no numerical delta). These are acceptance scenarios, not performance or optimization results. Hardware versus software is exercised in the new CLI suite with fixtures and was previously verified on the live demo, below. No new dedicated GPU benchmark, hosted run, or Pages deployment was performed.

## 15 December 2026 — Initial candidate
**15 December 2026 · Local Windows verification.** The original 11 tests passed before changes. This candidate passed 26 automated tests on each of Node v20.20.2, v22.24.0 and v24.11.0.

## What changed

| Finding | Fix and verification |
|---|---|
| A resized canvas could revert before the end and appear unchanged. | Observe backing dimensions and DPR during capture. Persist the flag; test resize-and-return. Freeze end data at stop. |
| A lost context could look like a short but otherwise intact run. | Record invalidation in the report. Observed a real WebGL context-loss event; the capture stopped and was invalidated. |
| Import accepted structurally incomplete or inconsistent values. | Validate schema, metadata, renderer, counters, intervals and consistency. Refuse to compare legacy files missing capture-integrity flags. Reject non-finite or inconsistent metrics. |
| The demo repeatedly sorted the entire capture and rebuilt its summary while timing. | Update status only as warm-up ends, then compute metrics on stop. Test both plain and deliberately stalled runs. |
| The server could serve project files outside the demo's needs. | Bind loopback, explicit file allowlist, only GET/HEAD, no MIME sniffing. There are no runtime npm dependencies. Browser data is not uploaded; exports must be reviewed before sharing. |
| Raw JSON made decisions harder to interpret. | Surface reasons and suppress percentages if blocked. Improve focus visibility, responsive metrics and touch controls. Added standalone Pages landing page, English/Spanish instructions and pinned test workflow actions. |

## Browser and integration checks

- Chrome 159.0.8154.58, Windows, isolated Playwright context, desktop 1280 × 900. The actual WebGL demo captured, exported JSON and Markdown, imported a valid baseline, rejected a malformed report, accepted equivalent software runs (377 and 386 intervals in separate eight-second captures) and rejected the comparison after changing workload and enabling stalls (3 observed ≥50 ms, max 83.3 ms). These are QA observations, not optimization claims.
- Forced software renderer: ANGLE Vulkan SwiftShader (Subzero), correctly classified `software`. Separate run exposed AMD Radeon via ANGLE D3D11 and was classified `likely-hardware`; its actual 482-interval report was rejected when compared with the SwiftShader baseline. No dedicated RTX validation is claimed.
- Three.js r187, real WebGL2 renderer on SwiftShader: two passes over one cube with `autoReset=false` and an explicit reset per frame produced exactly 2 draw calls and 24 triangles across 30 measured intervals after warm-up. Input timestamps for this check were synthetic; its FPS is not a hardware result. Three.js was downloaded for QA only and not added to the project dependencies.
- WebGL disabled: friendly message, capture disabled. Emulated phone (390 CSS px) navigated from the Pages-style subpath landing, accepted touch capture/stop and showed no horizontal overflow. Inspected both desktop and touch captures. No physical phone, Safari or hosted Pages test is claimed.
- Browser harness intercepted off-origin requests: none were attempted. JavaScript syntax checked; npm reported an empty dependency tree. Unit suite includes HTTP routes, timing formulas and boundaries, renderer classification, failed imports, capture flags and comparison gates.

- From the final project folder, `START_DEMO.bat` started the loopback server and the demo returned HTTP 200. No test listener remained afterward.

## Reproduce

Run `npm test` and `npm run demo` (or `START_DEMO.bat` on Windows). Optional browser harness: `node scripts/browser-qa.mjs` with Playwright available (`FG_PLAYWRIGHT` can point to an existing installation). Optionally set `FG_CHROME` to an installed Chromium executable and `FG_THREE` to a matching Three.js build directory to run the real adapter check. The harness writes local evidence to `.qa/evidence/` or `FG_OUTPUT`. This is opt-in QA; package runtime and unit tests need no downloads. Slow or restricted environments may fail the browser harness and should not be reported as passed.

## Limits before publishing

No GitHub repository, remote CI run or deployment was created. GitHub Pages linking was exercised using a local project-subpath simulation. Confirm the repository name/owner and MIT copyright attribution before publishing. See [the first-release checklist](docs/RELEASE.md). A successful comparison still reflects only the supplied conditions; it cannot attest that workloads, thermals, power modes, refresh rate, drivers or hardware match beyond the evidence recorded.
