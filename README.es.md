# FrameGuard 3D

**Mide los tiempos de fotograma en WebGL y bloquea comparaciones engañosas.**

[English](README.md) · [Manual y ejemplo](docs/USAGE.md#español) · [Especificación](docs/SPEC.md) · [Pruebas](VALIDATION.md)

![Demostración real de WebGL: una cafetera 3D y un aviso al comparar dos cargas distintas](docs/media/espresso-webgl.gif)

Si un navegador usa SwiftShader sin avisar, los FPS no representan el rendimiento de tu GPU. FrameGuard registra las condiciones de la prueba, clasifica el renderizador y no muestra porcentajes cuando faltan datos o los informes no se pueden comparar.

## Pruébalo en local

Necesitas Node.js 20 o posterior. No hay que instalar dependencias, ni se suben datos.

```sh
npm run demo
```

Abre **http://127.0.0.1:4173/** o usa `START_DEMO.bat` en Windows. Entra al laboratorio, captura la cafetera, guarda la referencia y repite sin tocar los ajustes. Luego cambia **Workload** a 500 y repite. Verás por qué FrameGuard se niega a dar un porcentaje. También sigue disponible la escena de triángulos.

```sh
npm run check:regression -- antes.json despues.json --max-fps-drop 5 --max-low-drop 10 --max-p95-rise 8
npm test
```

Resultado de la comprobación: `0` dentro del margen, `1` regresión, `2` comparación bloqueada, `3` entrada inválida. El programa devuelve JSON y nunca muestra cambios numéricos si bloquea la comparación. Repite recorridos y condiciones antes de afirmar mejoras. Los tiempos son de fotograma, no tiempos de ejecución GPU.

MIT · [Cómo contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md).
