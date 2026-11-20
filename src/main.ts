import "./style.css";
import { createCatalog } from "./data/catalog";
import { createDemoVideoSource, createToneSample } from "./media/demo-media";
import { PlayerCore } from "./player/player-core";
import { PlayerApp } from "./ui/app";

const catalog = createCatalog(
  [createToneSample(220, 8), createToneSample(329.63, 8)],
  createDemoVideoSource(),
);

const video = document.querySelector<HTMLVideoElement>("#video-stage");
if (!video) throw new Error("No se encontró el elemento de vídeo del reproductor.");

const player = new PlayerCore(video, catalog.items);
const app = new PlayerApp(catalog.items, catalog.playlists, player);

window.addEventListener("pagehide", () => {
  app.dispose();
  catalog.items.forEach((item) => {
    if (typeof item.source === "string" && item.source.startsWith("blob:")) URL.revokeObjectURL(item.source);
  });
});
