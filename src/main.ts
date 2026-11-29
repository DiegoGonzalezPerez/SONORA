import "./block-a/style.css";
import { AuthService } from "./block-a/auth/auth-service";
import { SupabaseAuthAdapter } from "./block-a/auth/supabase-auth";
import { createCatalog } from "./block-b/catalog/catalog";
import { createDemoVideoSource, createToneSample } from "./block-b/media/demo-media";
import { PlayerCore } from "./block-b/player/player-core";
import { PlayerApp } from "./block-a/ui/app";
import { AuthView } from "./block-a/ui/auth-view";
import { PlaylistView } from "./block-a/ui/playlist-view";
import { setupMobileMenu } from "./block-a/ui/mobile-menu";

const catalog = createCatalog(
  [createToneSample(220, 8), createToneSample(329.63, 8)],
  createDemoVideoSource(),
);

const video = document.querySelector<HTMLVideoElement>("#video-stage");
if (!video) throw new Error("No se encontró el elemento de vídeo del reproductor.");

const player = new PlayerCore(video, catalog.items);
const auth = new AuthService(new SupabaseAuthAdapter());
const authView = new AuthView(auth);
const app = new PlayerApp(catalog.items, catalog.playlists, player, auth);

const playlistContainer = document.getElementById(
  "user-playlists-container"
);

if (!playlistContainer) {
  throw new Error("No se encontró el contenedor de playlists.");
}

const playlistView = new PlaylistView(playlistContainer);

auth.subscribe((state) => {
  if (state.status === "authenticated" && state.user) {
    void playlistView.load();
  } else if (state.status === "guest") {
    playlistContainer.querySelector("#playlist-list")!.textContent =
      "Inicia sesión para ver tus playlists.";
  }
});


void auth.restore();

window.addEventListener("pagehide", () => {
  app.dispose();
  authView.dispose();
  catalog.items.forEach((item) => {
    if (typeof item.source === "string" && item.source.startsWith("blob:")) URL.revokeObjectURL(item.source);
  });
});

setupMobileMenu();
