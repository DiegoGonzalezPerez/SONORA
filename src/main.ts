import "./block-a/style.css";
import { AuthService } from "./block-a/auth/auth-service";
import { SupabaseAuthAdapter } from "./block-a/auth/supabase-auth";
import { WebCryptoAuthAdapter } from "./block-a/auth/web-crypto-auth";
import { isSupabaseConfigured } from "./block-a/auth/supabase-client";
import { createCatalog } from "./block-b/catalog/catalog";
import { createDemoVideoSource, createToneSample } from "./block-b/media/demo-media";
import { FileImportController } from "./block-b/media/file-importer";
import { EqualizerControls } from "./block-b/player/equalizer-controls";
import { FrequencyVisualizer } from "./block-b/player/frequency-visualizer";
import { PlayerCore } from "./block-b/player/player-core";
import { QueueControls } from "./block-b/player/queue-controls";
import { PlayerApp } from "./block-a/ui/app";
import { AuthView } from "./block-a/ui/auth-view";
import { KaraokeView } from "./block-a/ui/karaoke-view";
import { PlaylistView } from "./block-a/ui/playlist-view";
import { setupMobileMenu } from "./block-a/ui/mobile-menu";
import { setupNavigation } from "./block-a/ui/navigation";
import { setupJamendoSearch } from "./block-a/jamendo/jamendo-search";
import { JamendoRegistry } from "./block-a/jamendo/jamendo-registry";
import { setupLocalMusic } from "./block-a/ui/local-music";

import { PlaylistService } from "./block-a/playlists/playlist-service";
import { getJamendoTracksByIds } from "./block-a/jamendo/jamendo-service";


import "./block-b/player/equalizer-controls.css";
import "./block-b/player/frequency-visualizer.css";
import "./block-b/player/queue-controls.css";

const catalog = createCatalog(
  [createToneSample(220, 8), createToneSample(329.63, 8)],
  createDemoVideoSource(),
);

const video = document.querySelector<HTMLVideoElement>("#video-stage");
if (!video) throw new Error("No se encontró el elemento de vídeo del reproductor.");

const player = new PlayerCore(video, catalog.items);
const jamendoRegistry = new JamendoRegistry(catalog.items, player);
const auth = new AuthService(
  isSupabaseConfigured ? new SupabaseAuthAdapter() : new WebCryptoAuthAdapter(),
);
const authView = new AuthView(auth);
const app = new PlayerApp(catalog.items, catalog.playlists, player, auth);
const karaokeView = new KaraokeView(player);
const fileImporter = new FileImportController(player, (tracks) => app.addImportedItems(tracks));
setupLocalMusic(player, auth);
const frequencyVisualizer = new FrequencyVisualizer(player);
const equalizerControls = new EqualizerControls(player);
const queueControls = new QueueControls(player);

const playlistContainer = document.getElementById(
  "user-playlists-container"
);

if (!playlistContainer) {
  throw new Error("No se encontró el contenedor de playlists.");
}

const playlistView = new PlaylistView(
  playlistContainer,
  catalog.items,
  player
);

const playlistService = new PlaylistService();

let playlistLoadVersion = 0;

auth.subscribe((state) => {
  const version = ++playlistLoadVersion;

  if (
    state.status === "authenticated" &&
    state.user &&
    isSupabaseConfigured
  ) {
    const userId = state.user.id;

    void (async () => {
      try {
        // 1. Recuperar las playlists de Supabase.
        const playlists = await playlistService.getPlaylists();

        if (version !== playlistLoadVersion) return;
        if (auth.getSnapshot().user?.id !== userId) return;

        // 2. Localizar los IDs de las canciones de Jamendo.
        const jamendoIds = [
          ...new Set(
            playlists.flatMap((playlist) =>
              playlist.item_ids.filter((id) =>
                /^jamendo:\d+$/.test(id)
              )
            )
          ),
        ];


        // 3. Recuperar los datos de las canciones online.
        if (jamendoIds.length > 0) {
          const tracks = await getJamendoTracksByIds(
            jamendoIds
          );

          if (version !== playlistLoadVersion) return;
          if (auth.getSnapshot().user?.id !== userId) return;

          // 4. Registrarlas en SONORA.
          jamendoRegistry.registerMany(tracks);
        }
      } catch (error) {
        console.error(
          "Error al recuperar canciones de Jamendo:",
          error
        );
      }

      // 5. Mostrar las playlists personales.
      if (
        version === playlistLoadVersion &&
        auth.getSnapshot().user?.id === userId
      ) {
        await playlistView.load();
      }
    })();

  } else if (
    state.status === "authenticated" &&
    !isSupabaseConfigured
  ) {
    playlistContainer.querySelector("#playlist-list")!.textContent =
      "Configura Supabase para usar playlists personales.";

  } else if (state.status === "guest") {
    playlistContainer.querySelector("#playlist-list")!.textContent =
      "Inicia sesión para ver tus playlists.";
  }
});



void auth.restore();

window.addEventListener("pagehide", () => {
  app.dispose();
  karaokeView.dispose();
  authView.dispose();
  fileImporter.dispose();
  frequencyVisualizer.dispose();
  equalizerControls.dispose();
  queueControls.dispose();
  void player.dispose();
  catalog.items.forEach((item) => {
    if (typeof item.source === "string" && item.source.startsWith("blob:")) URL.revokeObjectURL(item.source);
  });
});

setupMobileMenu();

setupNavigation();

setupJamendoSearch(jamendoRegistry, player);
