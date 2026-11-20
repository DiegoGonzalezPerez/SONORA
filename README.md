# SONORA

Base de un reproductor web de audio y vídeo para el proyecto de prácticas de Multimedia (UCLM, curso 2026/27). Esta primera entrega se centra en el catálogo local, el núcleo de reproducción y una interfaz responsive; no necesita cuentas ni servicios de terceros.

## Requisitos

- Node.js 20 o posterior y npm.
- Un navegador moderno. La muestra de vídeo se genera en el navegador mediante `MediaRecorder` y `canvas.captureStream()`; Chrome y Edge recientes son las opciones recomendadas.

## Puesta en marcha

Desde la carpeta del proyecto:

```bash
npm install
npm run dev
```

Abre la URL que muestra Vite (normalmente `http://localhost:5173`). Para comprobar la versión de producción:

```bash
npm run build
npm run preview
```

## Estructura

```text
src/
  data/catalog.ts       Catálogo y colecciones de muestra
  media/demo-media.ts   Generación local de audio WAV y vídeo WebM de prueba
  models/media.ts       Tipos de medios, colecciones y estado
  player/player-core.ts Estado y lógica multimedia, sin dependencias de la UI
  ui/app.ts             Presentación, controles y enlace con el núcleo
  main.ts               Composición de la aplicación
  style.css             Estilos responsive
index.html              Estructura accesible de la interfaz
```

El núcleo mantiene el estado y controla un único elemento nativo `<video>` para audio y vídeo: el elemento puede reproducir ambas clases de medio, y así se conserva una sola ruta para eventos, cola, volumen, búsqueda y errores. La vista de audio muestra la carátula mientras el vídeo se presenta en el área principal. La separación entre modelos, catálogo, motor y UI permite añadir posteriormente persistencia o servicios sin acoplarlos a los controles.

Las dos muestras de audio se sintetizan como WAV PCM local. La muestra de vídeo, silenciosa, se captura como WebM a partir de un lienzo animado y se genera solo cuando se solicita; se inicia silenciada para que las políticas de reproducción automática del navegador no bloqueen la prueba. Por ello, no se descargan medios ni se contacta con APIs externas para probar la aplicación.

## Funcionalidad incluida

- Reproducción y pausa de audio y vídeo, con estados de carga, error y fin.
- Siguiente/anterior, cola por colección, aleatorio y repetición desactivada/cola/pista.
- Tiempo, duración, búsqueda, volumen y botón de silencio.
- Tres colecciones de ejemplo y catálogo adaptable a móvil y escritorio.

Las duraciones mostradas antes de reproducir son metadatos de catálogo; al cargar el medio, el núcleo las sustituye por la duración informada por el navegador. Los errores del navegador se muestran en la interfaz.

## Siguientes iteraciones

1. Añadir importación local de ficheros y extracción de metadatos/caratulas.
2. Persistir biblioteca, cola y preferencias en IndexedDB.
3. Implementar una cola editable e historial de reproducción.
4. Añadir visualizaciones con Web Audio API y subtítulos para vídeo.
5. Incorporar pruebas unitarias del núcleo y pruebas de integración en navegador.
