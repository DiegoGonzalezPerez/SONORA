import "./block-a/style.css";
import { AuthService } from "./block-a/auth/auth-service";
import { WebCryptoAuthAdapter } from "./block-a/auth/web-crypto-auth";
import { createCatalog } from "./block-b/catalog/catalog";
import { createDemoVideoSource, createToneSample } from "./block-b/media/demo-media";
import { FileImportController } from "./block-b/media/file-importer";
import { PlayerCore } from "./block-b/player/player-core";
import { PlayerApp } from "./block-a/ui/app";
import { AuthView } from "./block-a/ui/auth-view";

const catalog = createCatalog(
  [createToneSample(220, 8), createToneSample(329.63, 8)],
  createDemoVideoSource(),
);

const video = document.querySelector<HTMLVideoElement>("#video-stage");
if (!video) throw new Error("No se encontró el elemento de vídeo del reproductor.");

const player = new PlayerCore(video, catalog.items);
const auth = new AuthService(new WebCryptoAuthAdapter());
const authView = new AuthView(auth);
const app = new PlayerApp(catalog.items, catalog.playlists, player, auth);
const fileImporter = new FileImportController(player);

void auth.restore();

window.addEventListener("pagehide", () => {
  app.dispose();
  authView.dispose();
  fileImporter.dispose();
  catalog.items.forEach((item) => {
    if (typeof item.source === "string" && item.source.startsWith("blob:")) URL.revokeObjectURL(item.source);
  });
});
