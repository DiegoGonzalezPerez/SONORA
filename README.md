# SONORA

SONORA es un reproductor web de audio y vídeo en TypeScript para la práctica universitaria de Multimedia. Incluye reproducción multimedia local, biblioteca responsive, playlists personales y autenticación con Supabase opcional. El código se separa por bloques para permitir el trabajo en paralelo.

## Requisitos

- Node.js 20 o posterior y npm.
- Un navegador moderno. La muestra de vídeo se genera en el navegador mediante `MediaRecorder` y `canvas.captureStream()`; se recomienda Chrome o Edge recientes.

## Estructura

```text
index.html
src/
  main.ts                       Punto de composición de la aplicación
  shared/
    types.ts                    Contratos compartidos entre UI y motor
  block-a/                      Bloque A: interfaz, estilos, autenticación
    auth/
      auth-service.ts
      auth-types.ts
      web-crypto-auth.ts
      supabase-auth.ts
      supabase-client.ts
    jamendo/
      jamendo-search.ts          Búsqueda online y acciones de resultados
      jamendo-service.ts         Consulta y conversión del catálogo Jamendo
      jamendo-registry.ts        Registro de pistas online para UI y motor
    lyrics/
      lyrics-parser.ts           Lectura de archivos LRC y texto normal
    playlists/
      playlist-service.ts
      playlist-events.ts
    ui/
      app.ts
      auth-view.ts
      playlist-view.ts
      karaoke-view.ts            Vista de letras sincronizadas o normales
      mobile-menu.ts
      navigation.ts
      local-music.ts
    style.css
  block-b/                      Bloque B: medios y reproducción
    catalog/
      catalog.ts                Catálogo y playlists de prueba
    media/
      demo-media.ts             Generación de audio WAV y vídeo demo con fallback
      file-importer.ts          Importación y liberación de archivos locales
    player/
      audio-processor.ts        Web Audio API: ecualizador y frecuencias
      frequency-visualizer.ts   Visualizador de frecuencias en tiempo real
      frequency-visualizer.css Estilos responsive del visualizador
      equalizer-controls.ts     Controles de las cinco bandas de audio
      equalizer-controls.css   Estilos responsive del ecualizador
      queue-controls.ts        Interfaz para reproducir y editar la cola
      queue-controls.css       Estilos responsive de la cola
      player-core.ts            Estado, reproducción y cola
package.json
tsconfig.json
```

### Contrato entre bloques

`src/shared/types.ts` es la fuente común de `Track`, `Playlist`, `User`, `PlayerState` y `PlayerEngine`. La UI depende de la interfaz `PlayerEngine`, no de la clase concreta del motor, por lo que puede probarse con una implementación mock. El motor y el catálogo usan los mismos tipos.

`createCatalog()` y `createToneSample()` aportan datos y medios de prueba sin servicios externos. La muestra de vídeo valida que el WebM generado se pueda decodificar y usa un flujo de lienzo con duración y búsqueda sincronizadas como alternativa. El botón **Importar archivos** acepta selecciones múltiples de audio y vídeo, comprueba que el navegador pueda leer sus metadatos, rechaza archivos corruptos/no compatibles y añade solo los válidos al catálogo, a la biblioteca local y a la cola. Comienza a reproducir el primer archivo válido. Los archivos importados están disponibles durante la sesión actual. La búsqueda Jamendo del Bloque A registra sus pistas online como fuentes HTTP(S) en el motor del Bloque B; el motor habilita CORS anónimo, aunque la reproducción depende de que el proveedor permita streaming web y CORS. `AudioProcessor` conecta el elemento multimedia con Web Audio API; `FrequencyVisualizer` muestra el espectro en tiempo real mientras se reproduce. La conexión de audio se crea al iniciar la primera reproducción y se reanuda desde la acción del usuario.

## Instalación y ejecución

Desde la raíz del repositorio:

```bash
npm install
npm run dev
```

Abre la URL que muestra Vite, normalmente `http://localhost:5173`.

Para validar tipos y crear la versión de producción:

```bash
npm test
npm run typecheck
npm run build
npm run preview
```

`npm test` ejecuta las pruebas del importador, la búsqueda Jamendo y la carga de fuentes online con el test runner integrado de Node.js.

La aplicación arranca sin credenciales: en ese caso, el inicio de sesión usa almacenamiento local para la demo y las playlists personales requieren Supabase. Para conectar el proyecto, copia `.env.example` a `.env.local` y configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con los datos del proyecto. En Supabase, ejecuta el SQL de `supabase/migrations/20261202180000_create_playlists.sql` desde **SQL Editor** para crear la tabla de playlists con RLS y permisos por usuario. Para habilitar la búsqueda en Jamendo, registra una aplicación en [Jamendo Developer Portal](https://devportal.jamendo.com/) y configura `VITE_JAMENDO_CLIENT_ID`. Es un identificador público, no una clave secreta. Usa únicamente una clave pública `anon` o `publishable` en el cliente; nunca pongas una `service_role` o una clave `secret` en el frontend. `.env.local` está excluido de Git.

La sección **Karaoke** busca automáticamente la letra de la pista actual en LRCLIB. Si hay letras sincronizadas, resalta la línea correspondiente al tiempo de reproducción; si solo hay texto plano, lo muestra sin sincronización. Si no encuentra una coincidencia, indica que la letra no está disponible. La consulta envía a LRCLIB el título, el artista y la duración de la pista; nunca envía el audio. No requiere variables ni claves nuevas en `.env.local`. LRCLIB es una fuente externa: antes de distribuir públicamente letras o la aplicación, revisa las condiciones y permisos aplicables.

## Funcionalidad actual

- Reproducción y pausa de audio y vídeo, estados de carga/error/fin, navegación, aleatorio y repetición.
- Cola, búsqueda temporal, volumen y silencio.
- Panel de cola para reproducir, reordenar, quitar pistas y vaciarla.
- Tres playlists de muestra y generación local de clips de audio y vídeo.
- Importación desde la interfaz de formatos comunes de audio y vídeo, con selección múltiple y reproducción desde la cola.
- Cada archivo local importado puede añadirse directamente a una playlist desde **Mi música**.
- Los vídeos se muestran en Estudio mientras se reproducen; al pulsar el título de la pista en el reproductor inferior se abre esa sección.
- En Estudio puedes ampliar el reproductor de vídeo a pantalla completa y volver al tamaño normal con el mismo botón o con Escape.
- Búsqueda de música independiente en Jamendo, enlace a la ficha del proveedor y su licencia, y opción de añadir pistas a playlists.
- Los resultados de **Explorar** se pueden reproducir para probarlos; no hace falta guardarlos en una playlist.
- La sección **Karaoke** busca letras automáticamente en LRCLIB, las muestra en grande y sincroniza la línea actual cuando hay marcas de tiempo. Se abre desde el icono del micrófono en la navegación o junto al volumen del reproductor.
- Si Jamendo no permite procesar una pista por CORS, SONORA intenta reproducirla en modo directo y avisa; esa pista no tendrá ecualizador ni visualizador.
- Analizador de frecuencias conectado al reproductor y visualizador responsive en tiempo real.
- Ecualizador interactivo de cinco bandas con ajuste de -12 a +12 dB.
- Inicio de sesión, registro, perfil, preferencias y favoritos con Supabase cuando está configurado, o localmente para la demo.

La autenticación local usa Web Crypto API y `localStorage`; es únicamente una demo didáctica, no autenticación adecuada para producción. Las playlists personales requieren un proyecto Supabase configurado y las tablas/políticas RLS correspondientes.

El motor permite añadir pistas, quitar o reordenar elementos de la cola y vaciarla. Quitar de la cola la pista actual no detiene su reproducción; al vaciarla, la pista actual sigue sonando pero deja de formar parte de la cola.

## Trabajo en paralelo con Git

`main` contiene la integración estable. Cada persona trabaja en su rama y comparte los cambios mediante Pull Request:

- Bloque A: `feature/bloque-a` (UI, vistas, estilos, autenticación y Supabase).
- Bloque B: `feature/bloque-b` (motor, cola, importación y Web Audio API).

Flujo recomendado:

1. Actualizar `main` antes de crear la rama.
2. No editar archivos del otro bloque salvo cambios coordinados en `src/shared/types.ts` o la integración de `src/main.ts`/`index.html`.
3. Si cambia un contrato compartido, acordar primero el cambio y mantener compatibilidad; ambos bloques deben actualizarse juntos.
4. Hacer commits pequeños, subir la rama y abrir un Pull Request hacia `main`.
5. Revisar y resolver los conflictos en la rama propia antes de fusionar.

El punto de composición `src/main.ts` y el documento raíz `index.html` se mantienen como integración común: coordinen sus cambios para evitar conflictos.
